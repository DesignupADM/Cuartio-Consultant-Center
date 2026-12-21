import { FieldValue } from "firebase-admin/firestore"
import { adminDb } from "./firebase-admin"
import { isResendConfigured, sendEmail } from "./email"
import { toDate } from "./dates"
import {
  normalizeEmailList,
  renderEmailTemplate,
  type SystemSettings,
} from "./settings"

export interface RegistrationNotificationResult {
  welcomeSent: boolean
  teamAlertSent: boolean
  teamRecipients: number
  skipped?: string
  errors: string[]
}

export interface NotifyRegistrationParams {
  uid?: string
  profile: Record<string, unknown>
  settings: SystemSettings
  origin: string
  /** Webhook account creation already sends its own password setup email. */
  skipWelcome?: boolean
  skipTeamAlert?: boolean
}

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value.trim()
  if (typeof value === "number") return String(value)
  return fallback
}

function buildDisplayName(profile: Record<string, unknown>): string {
  const first = asString(profile.firstName)
  const last = asString(profile.lastName)
  const combined = `${first} ${last}`.trim()
  if (combined) return combined
  const displayName = asString(profile.displayName)
  if (displayName) return displayName
  return asString(profile.email, "Consultant")
}

function describeSource(profile: Record<string, unknown>): string {
  const source = asString(profile.source).toLowerCase()
  switch (source) {
    case "embed":
      return "Embedded website form"
    case "webhook":
      return "Integration / webhook"
    case "registration":
      return "Curatio website registration"
    case "csv_import":
      return "CSV import"
    default:
      return source ? source.replace(/[_-]+/g, " ") : "Curatio website registration"
  }
}

export function buildRegistrationTemplateVars(
  profile: Record<string, unknown>,
  settings: SystemSettings,
  origin: string
): Record<string, string> {
  const registeredDate =
    toDate(profile.createdAt) ??
    toDate(profile.registrationDate) ??
    toDate(profile.lastUpdate) ??
    new Date()

  const registeredAt = registeredDate.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  })

  const professions = profile.professions
  const profession =
    asString(profile.profession) ||
    (Array.isArray(professions)
      ? professions.filter((item): item is string => typeof item === "string").join(", ")
      : "") ||
    "Not specified"

  return {
    name: buildDisplayName(profile),
    email: asString(profile.email),
    profession,
    country: asString(profile.country, "Not specified") || "Not specified",
    source: describeSource(profile),
    registeredAt,
    dashboardUrl: `${origin}/dashboard`,
    directoryUrl: `${origin}/dashboard/directory`,
    supportEmail: settings.supportEmail,
    organization: "Curatio International Foundation",
  }
}

/**
 * Resolves the internal team recipients for registration alerts.
 * Priority: configured team emails + TEAM_NOTIFICATION_EMAILS env, then admin
 * account emails stored in adminRoles, then the support inbox as a last resort.
 */
export async function resolveTeamNotificationEmails(
  settings: SystemSettings
): Promise<string[]> {
  const configured = new Set<string>([
    ...normalizeEmailList(settings.teamNotificationEmails),
    ...normalizeEmailList(
      process.env.TEAM_NOTIFICATION_EMAILS || process.env.ADMIN_NOTIFICATION_EMAILS || ""
    ),
  ])

  if (configured.size === 0) {
    try {
      const snapshot = await adminDb.collection("adminRoles").get()
      snapshot.forEach((adminDoc) => {
        const data = adminDoc.data()
        const email = asString(data.email).toLowerCase()
        if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          configured.add(email)
        }
      })
    } catch (err) {
      console.warn("Could not load admin emails for registration alerts:", err)
    }
  }

  if (configured.size === 0 && settings.supportEmail) {
    const support = asString(settings.supportEmail).toLowerCase()
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(support)) {
      configured.add(support)
    }
  }

  return Array.from(configured)
}

/**
 * Sends the Resend welcome email to a new consultant and the internal team
 * registration alert. Delivery is idempotent per profile via notification
 * timestamp markers, so retries/duplicate calls do not spam recipients.
 */
export async function sendRegistrationNotifications({
  uid,
  profile,
  settings,
  origin,
  skipWelcome = false,
  skipTeamAlert = false,
}: NotifyRegistrationParams): Promise<RegistrationNotificationResult> {
  const baseResult: RegistrationNotificationResult = {
    welcomeSent: false,
    teamAlertSent: false,
    teamRecipients: 0,
    errors: [],
  }

  if (!settings.emailNotificationsEnabled) {
    return { ...baseResult, skipped: "notifications_disabled" }
  }

  if (!isResendConfigured()) {
    return { ...baseResult, skipped: "resend_not_configured" }
  }

  const profileRef = uid ? adminDb.collection("consultantProfiles").doc(uid) : null
  const email = asString(profile.email)
  const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

  const alreadyWelcomed = Boolean(toDate(profile.welcomeEmailSentAt))
  const alreadyAlerted = Boolean(toDate(profile.teamAlertSentAt))

  const shouldSendWelcome =
    !skipWelcome && hasValidEmail && !alreadyWelcomed
  const shouldSendTeam = !skipTeamAlert && !alreadyAlerted

  if (!shouldSendWelcome && !shouldSendTeam) {
    return { ...baseResult, skipped: "already_notified" }
  }

  const vars = buildRegistrationTemplateVars(profile, settings, origin)
  const result = { ...baseResult, errors: [...baseResult.errors] }

  if (shouldSendWelcome) {
    try {
      const rendered = renderEmailTemplate(
        settings.emailTemplates.registrationWelcome,
        vars
      )
      await sendEmail(email, rendered.subject, rendered.body, {
        heading: rendered.subject,
        replyTo: settings.supportEmail || undefined,
        supportEmail: settings.supportEmail,
      })
      result.welcomeSent = true

      if (profileRef) {
        await profileRef
          .set({ welcomeEmailSentAt: FieldValue.serverTimestamp() }, { merge: true })
          .catch((err) => console.warn("Could not mark welcome email sent:", err))

        await adminDb
          .collection("consultantNotifications")
          .doc(uid!)
          .collection("notifications")
          .add({
            subject: rendered.subject,
            message: rendered.body,
            type: "registration",
            status: "Sent",
            timestamp: FieldValue.serverTimestamp(),
          })
          .catch((err) => console.warn("Could not store welcome notification:", err))
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Welcome email failed"
      console.error("Registration welcome email failed:", err)
      result.errors.push(message)
    }
  }

  if (shouldSendTeam) {
    try {
      const recipients = await resolveTeamNotificationEmails(settings)
      result.teamRecipients = recipients.length
      if (recipients.length === 0) {
        result.errors.push("No team notification recipients configured")
      } else {
        const rendered = renderEmailTemplate(
          settings.emailTemplates.registrationTeamAlert,
          vars
        )
        await sendEmail(recipients, rendered.subject, rendered.body, {
          heading: rendered.subject,
          replyTo: settings.supportEmail || undefined,
          supportEmail: settings.supportEmail,
        })
        result.teamAlertSent = true

        if (profileRef) {
          await profileRef
            .set({ teamAlertSentAt: FieldValue.serverTimestamp() }, { merge: true })
            .catch((err) => console.warn("Could not mark team alert sent:", err))
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Team alert failed"
      console.error("Registration team alert failed:", err)
      result.errors.push(message)
    }
  }

  try {
    const sentCount =
      (result.welcomeSent ? 1 : 0) + (result.teamAlertSent ? result.teamRecipients : 0)
    const status =
      result.errors.length === 0
        ? sentCount > 0
          ? "Sent"
          : "Skipped"
        : sentCount > 0
          ? "Partial"
          : "Failed"
    await adminDb.collection("systemLogs").add({
      recipient: result.teamAlertSent ? `Team (${result.teamRecipients})` : vars.email,
      type: `New consultant registration: ${vars.name}`,
      status,
      sentCount,
      failedCount: result.errors.length,
      timestamp: FieldValue.serverTimestamp(),
    })
  } catch (err) {
    console.warn("Could not log registration notification:", err)
  }

  return result
}
