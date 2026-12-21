import { NextResponse } from "next/server"
import { adminAuth, adminDb } from "@/lib/firebase-admin"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"
import { sendRegistrationNotifications } from "@/lib/registration-notifications"
import { resolveSettings } from "@/lib/settings"

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000
const RATE_LIMIT_PER_IP = 60
const RATE_LIMIT_PER_USER = 10

function jsonResponse(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers)
  headers.set("Cache-Control", "no-store")
  return NextResponse.json(body, { ...init, headers })
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || ""
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
    if (!idToken) {
      return jsonResponse({ error: "Unauthorized" }, { status: 401 })
    }

    let decoded: { uid: string; email?: string }
    try {
      decoded = await adminAuth.verifyIdToken(idToken)
    } catch {
      return jsonResponse({ error: "Invalid authentication token" }, { status: 401 })
    }

    const ip = getClientIp(request.headers)
    const ipLimit = checkRateLimit(
      `registration-notify:ip:${ip}`,
      RATE_LIMIT_PER_IP,
      RATE_LIMIT_WINDOW_MS
    )
    if (!ipLimit.allowed) {
      return jsonResponse(
        { error: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      )
    }

    const userLimit = checkRateLimit(
      `registration-notify:uid:${decoded.uid}`,
      RATE_LIMIT_PER_USER,
      RATE_LIMIT_WINDOW_MS
    )
    if (!userLimit.allowed) {
      return jsonResponse(
        { error: "Too many notification requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSeconds) } }
      )
    }

    const profileRef = adminDb.collection("consultantProfiles").doc(decoded.uid)
    const profileSnap = await profileRef.get()
    if (!profileSnap.exists) {
      return jsonResponse({ error: "Consultant profile not found." }, { status: 404 })
    }

    const profile = profileSnap.data() || {}
    const settingsSnap = await adminDb.collection("settings").doc("global").get()
    const settings = resolveSettings(settingsSnap.data())

    const origin = new URL(request.url).origin
    const result = await sendRegistrationNotifications({
      uid: decoded.uid,
      profile: {
        ...profile,
        email:
          typeof profile.email === "string" && profile.email.trim()
            ? profile.email
            : decoded.email || "",
      },
      settings,
      origin,
    })

    return jsonResponse({ ok: true, ...result })
  } catch (err) {
    console.error("Registration notify API error:", err)
    return jsonResponse(
      { error: "Failed to send registration notifications." },
      { status: 500 }
    )
  }
}
