import type { User } from "firebase/auth"

export const REGISTRATION_NOTIFY_ENDPOINT = "/api/registrations/notify"

/**
 * Best-effort client call that asks the server to send the Resend welcome
 * email and team registration alert. Failures never block account creation.
 */
export async function notifyRegistration(
  user: Pick<User, "getIdToken"> | null | undefined
): Promise<boolean> {
  if (!user) return false
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null
  const timeout = controller ? setTimeout(() => controller.abort(), 5000) : null

  try {
    const idToken = await user.getIdToken()
    const response = await fetch(REGISTRATION_NOTIFY_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
      keepalive: true,
      ...(controller ? { signal: controller.signal } : {}),
    })
    if (!response.ok) {
      console.warn(`Registration notification request returned ${response.status}`)
      return false
    }
    return true
  } catch (error) {
    console.warn("Registration notification request failed:", error)
    return false
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}
