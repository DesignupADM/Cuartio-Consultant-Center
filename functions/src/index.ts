import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();
const db = admin.firestore();

// Accepts Firestore Timestamps, Dates, ISO strings, epoch numbers, or plain
// { seconds } objects so legacy and new records aggregate consistently.
function parseTimestamp(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value.toDate === "function") {
    try {
      const parsed = value.toDate();
      return parsed instanceof Date && !Number.isNaN(parsed.getTime()) ? parsed : null;
    } catch {
      // Fall through to seconds handling.
    }
  }
  const seconds = value.seconds ?? value._seconds;
  if (typeof seconds === "number") {
    const parsed = new Date(seconds * 1000);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

// 1. Dashboard Summaries Trigger
// Updates the precomputed _system/dashboard_stats document when core collections change.
export const onConsultantWritten = functions.firestore.document('consultantProfiles/{uid}').onWrite(async (change, context) => {
  await updateSummaries();
});

export const onOpportunityWritten = functions.firestore.document('opportunities/{oppId}').onWrite(async (change, context) => {
  await updateSummaries();
});

export const onApplicantWritten = functions.firestore.document('opportunities/{oppId}/applicants/{uid}').onWrite(async (change, context) => {
  await updateSummaries();
});

async function updateSummaries() {
  const now = new Date()
  const currentWindowStart = new Date(now)
  currentWindowStart.setDate(now.getDate() - 30)

  const previousWindowStart = new Date(currentWindowStart)
  previousWindowStart.setDate(currentWindowStart.getDate() - 30)

  const safeCount = async (q: any) => q.count().get().catch(() => ({ data: () => ({ count: 0 }) }))

  const [
    totalConsultantsSnap,
    pendingConsultantsSnap,
    openRolesSnap,
    totalApplicationsSnap,
    appliedSnap,
    shortlistedSnap,
    declinedSnap,
    recentConsultantsSnap,
    previousConsultantsSnap,
    consultantsSampleSnap,
    opportunitiesSampleSnap,
    applicantsSampleSnap
  ] = await Promise.all([
    safeCount(db.collection("consultantProfiles")),
    safeCount(db.collection("consultantProfiles").where("status", "==", "pending")),
    safeCount(db.collection("opportunities").where("status", "==", "open")),
    safeCount(db.collectionGroup("applicants")),
    safeCount(db.collectionGroup("applicants").where("status", "==", "applied")),
    safeCount(db.collectionGroup("applicants").where("status", "==", "accepted")),
    safeCount(db.collectionGroup("applicants").where("status", "==", "declined")),
    safeCount(db.collection("consultantProfiles").where("createdAt", ">=", currentWindowStart)),
    safeCount(db.collection("consultantProfiles").where("createdAt", ">=", previousWindowStart).where("createdAt", "<", currentWindowStart)),
    db.collection("consultantProfiles").orderBy("createdAt", "desc").limit(100).get().catch(() => ({ docs: [] })),
    db.collection("opportunities").orderBy("createdAt", "desc").limit(100).get().catch(() => ({ docs: [] })),
    db.collectionGroup("applicants").orderBy("appliedDate", "desc").limit(200).get().catch(() => ({ docs: [] }))
  ])

  // Aggregate region and sector data for charts
  const regionCounts: Record<string, number> = {}
  const sectorCounts: Record<string, number> = {}
  const supplyCounts: Record<string, number> = {}

  consultantsSampleSnap.docs.forEach((doc: any) => {
    const data = doc.data()
    // Region
    const region = data.region || data.country || "Other"
    regionCounts[region] = (regionCounts[region] || 0) + 1

    // Sector (admin-overview)
    const sector = data.sector || "General"
    sectorCounts[sector] = (sectorCounts[sector] || 0) + 1

    // Supply (analytics)
    const skill = data.sector || data.profession || "General"
    supplyCounts[skill] = (supplyCounts[skill] || 0) + 1
  })

  // 6-month trend (admin-overview)
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const trendCounts: Record<string, number> = {};

  const currentMonth = new Date().getMonth();
  for (let i = 5; i >= 0; i--) {
    const m = months[(currentMonth - i + 12) % 12];
    trendCounts[m] = 0;
  }

  consultantsSampleSnap.docs.forEach((doc: any) => {
    const data = doc.data()
    const date =
      parseTimestamp(data.createdAt) ||
      parseTimestamp(data.registrationDate) ||
      parseTimestamp(data.lastUpdate) ||
      parseTimestamp(data.updatedAt) ||
      new Date()
    if (Date.now() - date.getTime() > 1000 * 60 * 60 * 24 * 180) return; // ignore older than 6mo
    const monthName = months[date.getMonth()];
    if (trendCounts[monthName] !== undefined) {
      trendCounts[monthName]++;
    }
  });

  const monthlyTrend = Object.entries(trendCounts).map(([month, apps]) => ({ month, apps }));

  // Format arrays for Recharts
  const regionData = Object.entries(regionCounts)
    .map(([region, count]) => ({ region, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const sectorData = Object.entries(sectorCounts)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)

  const supplyData = Object.entries(supplyCounts)
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const demandCounts: Record<string, number> = {}
  opportunitiesSampleSnap.docs.forEach((doc: any) => {
    const opp = doc.data()
    const tokens = [...(opp.tags || []), ...(opp.requirements || [])]
    tokens.forEach((token) => {
      const normalized = token.trim()
      if (!normalized) return
      demandCounts[normalized] = (demandCounts[normalized] || 0) + 1
    })
  })

  const skillSubjects = Array.from(new Set([...Object.keys(supplyCounts), ...Object.keys(demandCounts)]))
    .sort((a, b) => (demandCounts[b] || 0) + (supplyCounts[b] || 0) - ((demandCounts[a] || 0) + (supplyCounts[a] || 0)))
    .slice(0, 6)

  const skillsData = skillSubjects.map((subject) => ({
    subject,
    A: demandCounts[subject] || 0,
    B: supplyCounts[subject] || 0,
    fullMark: Math.max(demandCounts[subject] || 0, supplyCounts[subject] || 0, 1),
  }))

  const applicantsDocs: any[] = applicantsSampleSnap.docs || [];
  const applicantsByOpportunity = applicantsDocs.reduce((acc: any, doc: any) => {
    const applicant = doc.data()
    const opportunityId = doc.ref.parent.parent?.id
    if (!opportunityId) return acc
    acc[opportunityId] = acc[opportunityId] || []
    acc[opportunityId].push(applicant)
    return acc
  }, {})

  const mandateMetrics = opportunitiesSampleSnap.docs
    .map((doc: any) => {
      const opportunity = doc.data()
      opportunity.id = doc.id
      const opportunityApplicants = applicantsByOpportunity[opportunity.id] || []
      const applications = opportunityApplicants.length
      const shortlisted = opportunityApplicants.filter((a: any) => a.status === "accepted").length
      const shortlistRate = applications ? (shortlisted / applications) * 100 : 0

      return {
        id: opportunity.id,
        title: opportunity.title || "Untitled",
        applications,
        shortlistRate,
        createdAt: opportunity.createdAt || new Date()
      }
    })
    .sort((a: any, b: any) => {
      const dateA = parseTimestamp(a.createdAt)?.getTime() || 0
      const dateB = parseTimestamp(b.createdAt)?.getTime() || 0
      return dateB - dateA
    })
    .slice(0, 5)

  await db.doc('_system/dashboard_stats').set({
    totalConsultants: totalConsultantsSnap.data().count,
    pendingConsultants: pendingConsultantsSnap.data().count,
    openOpportunities: openRolesSnap.data().count,
    totalApplications: totalApplicationsSnap.data().count,
    applied: appliedSnap.data().count,
    shortlisted: shortlistedSnap.data().count,
    declined: declinedSnap.data().count,
    recentConsultants: recentConsultantsSnap.data().count,
    previousConsultants: previousConsultantsSnap.data().count,
    regionData,
    sectorData,
    supplyData,
    skillsData,
    mandateMetrics,
    monthlyTrend,
    lastUpdated: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
}

// 2. Export Worker
// Generates a complete CSV on the backend instead of the browser
export const exportConsultants = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User is not logged in.');
  }

  const adminCheck = await isAdmin(context.auth.uid);
  if (!adminCheck) {
    throw new functions.https.HttpsError('permission-denied', 'Administrator access required.');
  }

  const querySnapshot = await db.collection('consultantProfiles').get();
  const profiles = querySnapshot.docs.map(doc => doc.data());
  
  const csvContent = ["Name,Last Name,Email,Country,Profession,Years Experience,Sector,Status"].join(",") + "\n"
    + profiles.map(c => `${c.firstName || ''},${c.lastName || ''},${c.email || ''},${c.country || ''},${c.profession || ''},${c.years || ''},${c.sector || ''},${c.status || ''}`).join("\n");
  
  return { csv: csvContent };
});

// 3. Admin Invite & Registration Activation

async function isAdmin(uid: string): Promise<boolean> {
  try {
    const user = await admin.auth().getUser(uid);
    if (user.customClaims?.admin === true) {
      return true;
    }
    const snap = await db.collection('adminRoles').doc(uid).get();
    return snap.exists;
  } catch {
    return false;
  }
}

// Creates a pending admin invite document at adminRoles/email:{email}.
// Only existing administrators may invite new administrators.
export const inviteAdmin = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User is not logged in.');
  }

  const adminCheck = await isAdmin(context.auth.uid);
  if (!adminCheck) {
    throw new functions.https.HttpsError('permission-denied', 'Only administrators can invite new administrators.');
  }

  const email = typeof data?.email === 'string' ? data.email.toLowerCase().trim() : '';
  const firstName = typeof data?.firstName === 'string' ? data.firstName.trim() : '';
  const lastName = typeof data?.lastName === 'string' ? data.lastName.trim() : '';

  if (!email) {
    throw new functions.https.HttpsError('invalid-argument', 'An email address is required.');
  }

  await db.collection('adminRoles').doc(`email:${email}`).set({
    firstName,
    lastName,
    email,
    role: 'admin',
    enabled: false,
    invitedAt: admin.firestore.FieldValue.serverTimestamp(),
    invitedBy: context.auth.uid,
  });

  return { ok: true, email };
});

// Called by a freshly registered user. If a pending invite exists for the
// user's email, mints the adminRole document and the admin custom claim.
export const completeAdminRegistration = functions.https.onCall(async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User is not logged in.');
  }

  const uid = context.auth.uid;
  const email = (context.auth.token.email || '').toLowerCase().trim();
  if (!email) {
    throw new functions.https.HttpsError('invalid-argument', 'Email address is not available on this account.');
  }

  const inviteRef = db.collection('adminRoles').doc(`email:${email}`);
  const inviteSnap = await inviteRef.get();
  if (!inviteSnap.exists) {
    return { role: 'consultant' };
  }

  const invite = inviteSnap.data();

  await db.collection('adminRoles').doc(uid).set({
    firstName: invite?.firstName || '',
    lastName: invite?.lastName || '',
    email,
    role: 'admin',
    enabled: true,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await admin.auth().setCustomUserClaims(uid, { admin: true });
  await inviteRef.delete();

  return { role: 'admin' };
});

// 4. Admin Revocation Safety Net
// Deleting an adminRoles document revokes the Firebase Auth custom claim and
// invalidates existing refresh tokens so a removed admin loses access instead
// of keeping the `admin: true` claim until the token expires.
export const onAdminRoleDeleted = functions.firestore
  .document('adminRoles/{userId}')
  .onDelete(async (_snapshot, context) => {
    const userId = String(context.params.userId || '');

    // Pending invites live at adminRoles/email:{email} and never map to an
    // Auth account, so there is nothing to revoke for them.
    if (!userId || userId.startsWith('email:')) return;

    try {
      await admin.auth().getUser(userId);
    } catch {
      // The Auth account no longer exists — nothing to revoke.
      return;
    }

    await admin.auth().setCustomUserClaims(userId, { admin: null });
    await admin.auth().revokeRefreshTokens(userId);
  });

// 5. Auth Account Cleanup
// When an Auth account is deleted, remove its role marker documents so no
// orphaned authorization records remain behind.
export const onAuthUserDeleted = functions.auth.user().onDelete(async (user) => {
  await Promise.all([
    db.collection('adminRoles').doc(user.uid).delete(),
    db.collection('consultantRoles').doc(user.uid).delete(),
  ]);
});

// 6. Retention Cleanup
// Purges audit logs and consultant notifications older than the configured
// retention window (settings/global.logRetentionDays; 0 disables cleanup).
export const retentionCleanup = functions.pubsub
  .schedule('every 24 hours')
  .timeZone('UTC')
  .onRun(async () => {
    const settingsSnap = await db.doc('settings/global').get();
    const retentionDays = Number(settingsSnap.data()?.logRetentionDays);

    if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
      return null;
    }

    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const maxDeletesPerCollection = 2000;

    const deleteInBatches = async (baseQuery: admin.firestore.Query) => {
      let deleted = 0;
      while (deleted < maxDeletesPerCollection) {
        const snap = await baseQuery.limit(400).get();
        if (snap.empty) break;
        const batch = db.batch();
        snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
        await batch.commit();
        deleted += snap.docs.length;
      }
      return deleted;
    };

    const logsDeleted = await deleteInBatches(
      db.collection('systemLogs').where('timestamp', '<', cutoff)
    );
    const notificationsDeleted = await deleteInBatches(
      db.collectionGroup('notifications').where('timestamp', '<', cutoff)
    );

    console.log(
      `Retention cleanup removed ${logsDeleted} log(s) and ${notificationsDeleted} notification(s).`
    );
    return null;
  });
