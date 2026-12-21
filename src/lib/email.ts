import { Resend } from "resend"

export const EMAIL_FROM =
  process.env.RESEND_FROM_EMAIL || "Curatio International Foundation <notifications@curatio.com>"

const BRAND_BLUE = "#2666A6"
const BRAND_ACCENT = "#3CDDDD"
const BRAND_BACKGROUND = "#F0F2F4"

let resendClient: Resend | null = null

export function getResend(): Resend {
  if (!resendClient) {
    resendClient = new Resend(process.env.RESEND_API_KEY || "")
  }
  return resendClient
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function linkifyEscapedText(escaped: string): string {
  return escaped.replace(/(https?:\/\/[^\s<]+)/g, (match) => {
    const trailing = match.match(/[.,;:!?)]+$/)?.[0] ?? ""
    const url = trailing ? match.slice(0, -trailing.length) : match
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:${BRAND_BLUE};text-decoration:underline;word-break:break-all;">${url}</a>${trailing}`
  })
}

export interface BrandedEmailOptions {
  heading?: string
  preheader?: string
  supportEmail?: string
  footerNote?: string
}

/**
 * Converts a plain-text email body into a branded, responsive HTML email that
 * matches the Curatio Consultant Center visual identity (brand blue #2666A6,
 * accent turquoise #3CDDDD, light grey background).
 */
export function buildBrandedEmailHtml(
  message: string,
  options: BrandedEmailOptions = {}
): string {
  const normalized = message.replace(/\r\n/g, "\n").trim()
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => {
      const html = linkifyEscapedText(escapeHtml(paragraph)).replace(/\n/g, "<br />")
      return `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#1f2937;">${html}</p>`
    })
    .join("")

  const heading = options.heading
    ? `<h1 style="margin:0 0 20px 0;font-family:'Outfit','Inter',Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;color:${BRAND_BLUE};">${escapeHtml(options.heading)}</h1>`
    : ""

  const preheader = options.preheader
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(options.preheader)}</div>`
    : ""

  const footerNote = options.footerNote
    ? `<p style="margin:0 0 6px 0;font-size:12px;line-height:1.6;color:#6b7280;">${escapeHtml(options.footerNote)}</p>`
    : ""
  const supportEmail = options.supportEmail
    ? `<p style="margin:0 0 6px 0;font-size:12px;line-height:1.6;color:#6b7280;">Questions? Contact us at <a href="mailto:${escapeHtml(options.supportEmail)}" style="color:${BRAND_BLUE};text-decoration:underline;">${escapeHtml(options.supportEmail)}</a></p>`
    : ""

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(options.heading || "Curatio International Foundation")}</title>
</head>
<body style="margin:0;padding:0;background-color:${BRAND_BACKGROUND};font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1f2937;">
  ${preheader}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BRAND_BACKGROUND};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 8px 30px rgba(38,102,166,0.08);">
          <tr>
            <td style="background-color:${BRAND_BLUE};padding:22px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-family:'Outfit','Inter',Arial,sans-serif;font-size:17px;font-weight:700;letter-spacing:0.02em;color:#ffffff;">
                    Curatio International Foundation
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:6px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND_ACCENT};">
                    Consultant Center
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="height:4px;background-color:${BRAND_ACCENT};line-height:4px;font-size:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px 32px 12px 32px;">
              ${heading}
              ${paragraphs}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 28px 32px;border-top:1px solid #eef0f2;">
              ${supportEmail}
              ${footerNote}
              <p style="margin:12px 0 0 0;font-size:11px;line-height:1.6;color:#9ca3af;">
                Curatio International Foundation &middot; Consultant Center<br />
                This message was sent automatically. Please do not reply directly to this address unless a support contact is listed above.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export interface SendEmailOptions extends BrandedEmailOptions {
  html?: string
  replyTo?: string | string[]
  cc?: string | string[]
  bcc?: string | string[]
  from?: string
}

export async function sendEmail(
  to: string | string[],
  subject: string,
  message: string,
  options: SendEmailOptions = {}
) {
  const resend = getResend()
  const html =
    options.html ??
    buildBrandedEmailHtml(message, {
      heading: options.heading,
      preheader: options.preheader || subject,
      supportEmail: options.supportEmail,
      footerNote: options.footerNote,
    })

  const { data, error } = await resend.emails.send({
    from: options.from || EMAIL_FROM,
    to,
    subject,
    text: message,
    html,
    ...(options.replyTo ? { replyTo: options.replyTo } : {}),
    ...(options.cc ? { cc: options.cc } : {}),
    ...(options.bcc ? { bcc: options.bcc } : {}),
  })

  if (error) {
    throw new Error(error.message)
  }

  return data
}

export async function sendBulkEmail(
  recipients: string[],
  subject: string,
  message: string,
  options: SendEmailOptions = {}
): Promise<{ sent: number; failed: { email: string; error: string }[] }> {
  const failed: { email: string; error: string }[] = []
  let sent = 0

  const chunkSize = 50
  for (let i = 0; i < recipients.length; i += chunkSize) {
    const chunk = recipients.slice(i, i + chunkSize)
    const results = await Promise.allSettled(
      chunk.map((to) => sendEmail(to, subject, message, options))
    )

    results.forEach((result, idx) => {
      if (result.status === "fulfilled") {
        sent += 1
      } else {
        failed.push({
          email: chunk[idx],
          error: result.reason instanceof Error ? result.reason.message : "Unknown error",
        })
      }
    })
  }

  return { sent, failed }
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY)
}
