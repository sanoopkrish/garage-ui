import api from '@/api/client'

export interface Company {
  id: string
  name: string
  subdomain: string
  description?: string
  website?: string
  companyAddress?: string
  companyEmail?: string
  companyPhone?: string
  companyFax?: string
  companyTaxNumber?: string
  isActive: boolean
  settings?: CompanySettings
  moduleConfiguration?: Record<string, any>
  logos?: { headerLogo?: string; loginLogo?: string; reportLogo?: string }
}

export interface UpdateCompanyDto {
  name?: string
  description?: string
  website?: string
  companyAddress?: string
  companyEmail?: string
  companyPhone?: string
  companyFax?: string
  companyTaxNumber?: string
}

/** Clocking & timesheet rules (Sprint 18) — the API always returns these fully resolved */
export interface WorkingTimeSettings {
  workingDays: number[]
  shiftStart: string
  shiftEnd: string
  lateGraceMinutes: number
  unpaidBreakMinutes: number
  breakAfterHours: number
  overtimeMode: string
  overtimeDailyThresholdHours: number
  autoClockOutAfterHours: number
  workshopGeofence: { lat: number; lng: number; radiusMetres: number } | null
  timesheetApproverTag: string
  kioskEnabled: boolean
  /** Sprint 26 — on-site timer guards (HH:mm); reminder blank = off */
  fieldTimerCutoff?: string
  fieldTimerReminderAt?: string
}

/** Purchasing feature switches (Sprint 23) — the API always returns these fully resolved */
export interface ProcurementSettings {
  enabled: boolean
  approvalsEnabled: boolean
  poApprovalThreshold: number
  goodsReceiptsEnabled: boolean
  billsEnabled: boolean
  billPaymentsEnabled: boolean
  billVarianceTolerance: number
  billVariancePercent: number
  aiInvoiceCapture: boolean
  lowStockSuggestions: boolean
  fieldReceiptCapture: boolean
}

/** Sprint 32 — Settings → Billing → "Invoice layout" */
export interface InvoiceLayoutSettings {
  showVatColumn: boolean
  showVehicleDetails: boolean
  showCustomerContact: boolean
}

export const DEFAULT_INVOICE_LAYOUT: InvoiceLayoutSettings = {
  showVatColumn: true,
  showVehicleDetails: true,
  showCustomerContact: true,
}

/** Sprint 26 — Settings → Billing → "Attach to invoice emails" */
export interface InvoiceEmailAttachmentSettings {
  invoicePdf: boolean
  creditNotePdf: boolean
  adasCertificate: boolean
  diagnosticReports: boolean
  completionPhotos: boolean
  maxTotalMb: number
}

export const DEFAULT_INVOICE_EMAIL_ATTACHMENTS: InvoiceEmailAttachmentSettings = {
  invoicePdf: true,
  creditNotePdf: true,
  adasCertificate: true,
  diagnosticReports: false,
  completionPhotos: false,
  maxTotalMb: 10,
}

/** Sprint 27 — Settings → Workshop → "Automatic status changes" */
export interface StatusAutomationSettings {
  enabled: boolean
  partsOrdered: boolean
  inRepairOnTimer: boolean
  inRepairOnFirstTick: boolean
  inRepairOnPartsReceived: boolean
  qualityCheckOnChecklist: boolean
  completeOnQc: boolean
  completeOnFieldFinish: boolean
  collectedOnPayment: 'off' | 'b2c' | 'all'
  collectedOnSignOff: boolean
  manualHoldMinutes: number
}

export const DEFAULT_STATUS_AUTOMATION: StatusAutomationSettings = {
  enabled: true,
  partsOrdered: true,
  inRepairOnTimer: true,
  inRepairOnFirstTick: true,
  inRepairOnPartsReceived: false,
  qualityCheckOnChecklist: true,
  completeOnQc: true,
  completeOnFieldFinish: true,
  collectedOnPayment: 'b2c',
  collectedOnSignOff: true,
  manualHoldMinutes: 10,
}

/** Sprint 29 — customer portal (per tenant). Resolved by the API; defaults mirror portal-settings.util.ts */
export interface PortalFeatureFlags {
  jobStatus: boolean
  documents: boolean
  messages: boolean
  quotes: boolean
  invoices: boolean
  booking: boolean
}

export interface PortalSettings {
  enabled: boolean
  features: PortalFeatureFlags
  welcomeText: string
  linkChannel: 'auto' | 'email' | 'sms'
  autoShareCategories: string[]
  quoteApproverRoles: string[]
  statusWording: Record<string, string>
  sessionDays: number
  messageWindowDays: number
  /** Sprint 30 */
  quoteSignature: boolean
  quoteEmailPdf: 'auto' | 'always' | 'never'
  showBankDetails: boolean
  /** Sprint 31 */
  booking: { leadDays: number; horizonDays: number; showAvailability: boolean; services: string[]; onSiteAllowed: boolean; note: string }
  /** Sprint 33 — body types the garage works on + the drawing/default for vehicles with no type */
  vehicleTypes: string[]
  defaultVehicleType: string
}

export const DEFAULT_PORTAL_SETTINGS: PortalSettings = {
  enabled: false,
  features: { jobStatus: true, documents: true, messages: true, quotes: false, invoices: false, booking: false },
  welcomeText: '',
  linkChannel: 'auto',
  autoShareCategories: ['certificate', 'diagnostic_report'],
  quoteApproverRoles: ['primary', 'billing'],
  statusWording: {
    enquiry: 'Enquiry received', booked: 'Booked in', checked_in: 'Vehicle with us', diagnosis: 'Being inspected',
    quoted: 'Quote ready for your approval', awaiting_authorisation: 'Quote ready for your approval', approved: 'Work approved',
    parts_ordered: 'Waiting for parts', in_repair: 'Work in progress', quality_check: 'Final checks',
    complete: 'Ready for collection', collected: 'Collected', cancelled: 'Cancelled',
  },
  sessionDays: 30,
  messageWindowDays: 30,
  quoteSignature: true,
  quoteEmailPdf: 'auto',
  showBankDetails: true,
  booking: { leadDays: 2, horizonDays: 28, showAvailability: true, services: ['ADAS calibration', 'Diagnostics', 'Coding / programming', 'Pre-scan', 'Post-scan', 'Repair', 'Other'], onSiteAllowed: true, note: '' },
  vehicleTypes: ['car', 'suv', 'van', 'pickup', 'motorcycle', 'coach', 'truck', 'other'],
  defaultVehicleType: 'car',
}

export interface CompanySettings {
  timezone?: string
  dateFormat?: string
  currency?: string
  vatRate?: number
  paymentTermsDays?: number
  bankName?: string
  bankSortCode?: string
  bankAccountNumber?: string
  storageChargeEnabled?: boolean
  storageChargePerDay?: number
  storageChargeAfterDays?: number
  /** pre-fill for new trade (B2B) accounts; null = none */
  defaultTradeCreditAmount?: number | null
  workingTime?: WorkingTimeSettings
  procurement?: Partial<ProcurementSettings>
  /** Sprint 26 — jobs need a quote before work starts (customers / jobs can override) */
  quoteRequired?: boolean
  /** Sprint 26 — what rides along with the invoice email */
  invoiceEmailAttachments?: Partial<InvoiceEmailAttachmentSettings>
  /** Sprint 27 — automatic status rules */
  statusAutomation?: Partial<StatusAutomationSettings>
  /** Sprint 32 — invoice PDF layout, header note and terms */
  invoiceLayout?: Partial<InvoiceLayoutSettings>
  invoiceHeaderNote?: string
  invoiceTerms?: string
  /** Pre-filled Notes on every new invoice */
  invoiceDefaultNotes?: string
  /** Sprint 27 — planner hours for a job with no approved quoted labour (default 4) */
  defaultJobHours?: number
  /** Sprint 29 — customer portal switches, wording and sharing defaults (partial on save, resolved on read) */
  portal?: Partial<PortalSettings> & { features?: Partial<PortalFeatureFlags>; booking?: Partial<PortalSettings['booking']> }
  passwordMinLength?: number
  passwordRequireMixed?: boolean
  idleTimeoutMinutes?: number
  retentionPhotosMonths?: number
  retentionJobsYears?: number
}

export interface NotificationSettings {
  notificationsEnabled: boolean
  internalNotificationsEnabled: boolean
  emailNotificationsEnabled: boolean
  smsNotificationsEnabled: boolean
}

export async function getCompany(): Promise<Company> {
  const response = await api.get('/company/profile')
  return response.data?.data ?? response.data
}

export async function updateCompany(dto: UpdateCompanyDto): Promise<Company> {
  const response = await api.patch('/company/profile', dto)
  return response.data?.data ?? response.data
}

export async function getCompanySettings(): Promise<CompanySettings> {
  const response = await api.get('/company/settings')
  return response.data?.data ?? response.data
}

export async function updateCompanySettings(dto: CompanySettings): Promise<CompanySettings> {
  const response = await api.patch('/company/settings', dto)
  return response.data?.data ?? response.data
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  const response = await api.get('/company/notification-settings')
  return response.data?.data ?? response.data
}

export async function updateNotificationSettings(
  dto: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const response = await api.patch('/company/notification-settings', dto)
  return response.data?.data ?? response.data
}

// ---- Sprint 28: tenant branding ----

export type LogoType = 'header' | 'login' | 'report' | 'mark' | 'dark' | 'invoiceHeader'

export interface BrandingLogos {
  header: string | null
  login: string | null
  report: string | null
  mark: string | null
  dark: string | null
  favicon: string | null
  icon192: string | null
  icon512: string | null
  /** Full-width invoice letterhead image (Settings → Billing → Invoice layout) */
  invoiceHeader: string | null
}

export interface Branding {
  name: string
  appName: string
  /** False when the tenant has set nothing — the app keeps the Cruise look */
  branded: boolean
  primaryColor: string
  palette: Record<string, string>
  paletteRgb: Record<string, string>
  contrastOn500: 'light' | 'dark'
  logos: BrandingLogos
  poweredBy: string
}

const brandingPath = (companyId?: string) => (companyId ? `/company/${companyId}/branding` : '/company/branding')

/** Public — the login page reads this before anyone signs in */
export async function getBranding(companyId?: string): Promise<Branding> {
  const response = await api.get(brandingPath(companyId))
  return response.data?.data ?? response.data
}

export async function updateBranding(dto: { primaryColor?: string | null; appName?: string | null }, companyId?: string): Promise<Branding> {
  const response = await api.patch(brandingPath(companyId), dto)
  return response.data?.data ?? response.data
}

export async function uploadBrandingLogo(type: LogoType, file: File, companyId?: string): Promise<Branding> {
  const form = new FormData()
  form.append('file', file, file.name)
  const response = await api.post(`${brandingPath(companyId)}/logo/${type}`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  return response.data?.data ?? response.data
}

export async function removeBrandingLogo(type: LogoType, companyId?: string): Promise<Branding> {
  const response = await api.delete(`${brandingPath(companyId)}/logo/${type}`)
  return response.data?.data ?? response.data
}

