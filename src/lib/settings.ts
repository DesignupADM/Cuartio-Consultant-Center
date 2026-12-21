export interface EmailTemplateConfig {
  subject: string
  body: string
}

export interface EmailTemplates {
  applicantAccepted: EmailTemplateConfig
  applicantDeclined: EmailTemplateConfig
  registrationWelcome: EmailTemplateConfig
  registrationTeamAlert: EmailTemplateConfig
}

export type EmailTemplateKey = keyof EmailTemplates

export const EMAIL_TEMPLATE_KEYS: EmailTemplateKey[] = [
  "registrationWelcome",
  "registrationTeamAlert",
  "applicantAccepted",
  "applicantDeclined",
]

export interface SystemSettings {
  supportEmail: string
  dbLimit: number
  aiExtraction: boolean
  publicRegistration: boolean
  maintenanceMode: boolean
  inviteOnlyRegistration: boolean
  emailNotificationsEnabled: boolean
  requireEmailVerification: boolean
  allowedEmailDomains: string[]
  teamNotificationEmails: string[]
  logRetentionDays: number
  emailTemplates: EmailTemplates
}

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplates = {
  applicantAccepted: {
    subject: "Application update: {{opportunityTitle}}",
    body: `Dear {{name}},

We are pleased to inform you that your application for "{{opportunityTitle}}" has been shortlisted. Our team will contact you with the next steps.

Kind regards,
Curatio International Foundation
{{supportEmail}}`,
  },
  applicantDeclined: {
    subject: "Application update: {{opportunityTitle}}",
    body: `Dear {{name}},

Thank you for your interest in "{{opportunityTitle}}". After careful review, we regret to inform you that your application was not selected for this project.

We appreciate the time you invested and encourage you to apply to future mandates.

Kind regards,
Curatio International Foundation
{{supportEmail}}`,
  },
  registrationWelcome: {
    subject: "Welcome to the Curatio Consultant Center",
    body: `Dear {{name}},

Thank you for registering with the Curatio International Foundation Consultant Center. Your consultant account has been created, and your profile is now pending review by our team.

You can complete your profile and explore opportunities from your dashboard:
{{dashboardUrl}}

If you have any questions, contact us at {{supportEmail}}.

Kind regards,
Curatio International Foundation`,
  },
  registrationTeamAlert: {
    subject: "New consultant registration: {{name}}",
    body: `A new consultant has registered on the Curatio Consultant Center.

Name: {{name}}
Email: {{email}}
Profession: {{profession}}
Country: {{country}}
Source: {{source}}
Registered: {{registeredAt}}

Review this registration in the admin directory:
{{directoryUrl}}`,
  },
}

export const DEFAULT_SETTINGS: SystemSettings = {
  supportEmail: "support@curatio.com",
  dbLimit: 5000,
  aiExtraction: true,
  publicRegistration: true,
  maintenanceMode: false,
  inviteOnlyRegistration: false,
  emailNotificationsEnabled: true,
  requireEmailVerification: false,
  allowedEmailDomains: [],
  teamNotificationEmails: [],
  logRetentionDays: 180,
  emailTemplates: DEFAULT_EMAIL_TEMPLATES,
}

export const EMAIL_TEMPLATE_VARIABLES = [
  { key: "name", description: "Consultant or applicant full name" },
  { key: "opportunityTitle", description: "Project title (application templates)" },
  { key: "organization", description: "Curatio International Foundation" },
  { key: "supportEmail", description: "Support email from system settings" },
  { key: "email", description: "Registrant email address (registration templates)" },
  { key: "profession", description: "Registrant profession (registration templates)" },
  { key: "country", description: "Registrant country (registration templates)" },
  { key: "source", description: "Registration source channel (registration templates)" },
  { key: "registeredAt", description: "Registration date and time (registration templates)" },
  { key: "dashboardUrl", description: "Consultant dashboard link (welcome template)" },
  { key: "directoryUrl", description: "Admin directory link (team alert template)" },
]

export function normalizeEmailDomains(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry).trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean)
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((entry) => entry.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean)
  }
  return []
}

export function normalizeEmailList(value: unknown): string[] {
  const rawEntries = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,;\n]+/)
      : []

  const seen = new Set<string>()
  for (const entry of rawEntries) {
    const email = String(entry ?? "").trim().toLowerCase()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue
    seen.add(email)
  }
  return Array.from(seen)
}

export function cloneEmailTemplates(templates: EmailTemplates = DEFAULT_EMAIL_TEMPLATES): EmailTemplates {
  const copy = {} as EmailTemplates
  for (const key of EMAIL_TEMPLATE_KEYS) {
    copy[key] = { ...templates[key] }
  }
  return copy
}

export function isEmailDomainAllowed(email: string | null | undefined, allowedDomains: string[]): boolean {
  if (!allowedDomains || allowedDomains.length === 0) return true
  const domain = String(email || "").split("@")[1]?.toLowerCase().trim()
  if (!domain) return false
  return allowedDomains.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`))
}

export function renderEmailTemplate(
  template: EmailTemplateConfig,
  vars: Record<string, string>
): EmailTemplateConfig {
  const render = (input: string) =>
    input.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) => vars[key] ?? "")
  return { subject: render(template.subject), body: render(template.body) }
}

export function resolveSettings(data?: Record<string, unknown> | null): SystemSettings {
  const raw = data || {}
  const templates = (raw.emailTemplates || {}) as Partial<Record<EmailTemplateKey, Partial<EmailTemplateConfig>>>
  const dbLimit = Number(raw.dbLimit)
  const logRetentionDays = Number(raw.logRetentionDays)

  const emailTemplates = {} as EmailTemplates
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const defaults = DEFAULT_EMAIL_TEMPLATES[key]
    const custom = templates[key] || {}
    const subject = typeof custom.subject === "string" ? custom.subject.trim() : ""
    const body = typeof custom.body === "string" ? custom.body : ""
    emailTemplates[key] = {
      subject: subject || defaults.subject,
      body: body.trim() ? body : defaults.body,
    }
  }

  return {
    supportEmail: typeof raw.supportEmail === "string" ? raw.supportEmail : DEFAULT_SETTINGS.supportEmail,
    dbLimit: Number.isFinite(dbLimit) && dbLimit > 0 ? dbLimit : DEFAULT_SETTINGS.dbLimit,
    aiExtraction: raw.aiExtraction !== false,
    publicRegistration: raw.publicRegistration !== false,
    maintenanceMode: raw.maintenanceMode === true,
    inviteOnlyRegistration: raw.inviteOnlyRegistration === true,
    emailNotificationsEnabled: raw.emailNotificationsEnabled !== false,
    requireEmailVerification: raw.requireEmailVerification === true,
    allowedEmailDomains: normalizeEmailDomains(raw.allowedEmailDomains),
    teamNotificationEmails: normalizeEmailList(raw.teamNotificationEmails),
    logRetentionDays:
      Number.isFinite(logRetentionDays) && logRetentionDays >= 0
        ? logRetentionDays
        : DEFAULT_SETTINGS.logRetentionDays,
    emailTemplates,
  }
}
