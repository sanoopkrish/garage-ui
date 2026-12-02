import { portalClient } from './portal.client'
import type { JobStatus } from '@/types/generated/enums/job'

/** Sprint 29 — what the customer portal reads and writes. All routes live under /portal. */

export interface PortalFeatures {
  jobStatus: boolean
  documents: boolean
  messages: boolean
  quotes: boolean
  invoices: boolean
  booking: boolean
}

export interface PortalSession {
  accessToken: string
  expiresIn: number
  contact: { id: string; name: string; email: string | null; phone: string | null; role: string }
  customer: { id: string; name: string; type: 'b2b' | 'b2c' }
}

export interface PortalMe {
  contact: PortalSession['contact']
  customer: PortalSession['customer']
  features: PortalFeatures
  welcomeText: string
  workshop: { name: string; phone: string | null; email: string | null }
}

export interface PortalVehicle {
  id: string
  registration: string
  make: string | null
  model: string | null
  colour: string | null
  year: number | null
  motExpiryDate: string | null
}

export interface PortalJobSummary {
  id: string
  jobNumber: string
  description: string
  status: JobStatus
  statusPhrase: string
  nextStep: string
  closed: boolean
  vehicle: { id: string; registration: string; make: string | null; model: string | null } | null
  workLocation: string
  onSite: boolean
  nextVisitDate: string | null
  bookedAt: string | null
  dueDate: string | null
  completedAt: string | null
  updatedAt: string
  messagesCount?: number
  lastMessageAt?: string | null
}

export interface PortalFile {
  id: string
  fileName: string
  fileType: string
  fileSize: number
  category: string
  caption: string | null
  createdAt: string
}

export interface PortalJob extends PortalJobSummary {
  customerNotes: string | null
  siteAddress: { street: string; city: string; postcode: string } | null
  timeline: { at: string; status: JobStatus; phrase: string }[]
  steps: { status: JobStatus; label: string; state: 'done' | 'current' | 'next' | 'skipped' }[]
  visits: { date: string; status: string; technicianFirstName: string | null }[]
  photos: PortalFile[]
  documents: PortalFile[]
  messagesCount: number
  canMessage: boolean
}

// ---- Sprint 30: quotes, invoices, documents
export interface PortalQuoteSummary {
  id: string
  quoteNumber: string
  status: string
  open: boolean
  canRespond: boolean
  sentAt: string | null
  respondedAt: string | null
  respondedOnline: boolean
  job: { id: string; jobNumber: string; description: string; vehicle: { registration: string; make: string | null; model: string | null } | null }
  lineCount: number
  netTotal: number
  vatAmount: number
  grossTotal: number
  approvedGross: number
}

export interface PortalQuoteLine {
  id: string
  lineType: string
  description: string
  hours: number | null
  rate: number | null
  quantity: number
  unitPrice: number | null
  lineTotal: number
  lineStatus: 'pending' | 'approved' | 'rejected'
}

export interface PortalQuote extends PortalQuoteSummary {
  lines: PortalQuoteLine[]
  vatRatePercent: number
  notes: string | null
  deposit: { amount: number; percent: number } | null
  bank: { bankName: string | null; sortCode: string | null; accountNumber: string | null; reference: string } | null
  signatureRequired: boolean
  signed: boolean
  declineReason: string | null
  cannotRespondReason: string | null
  viewedInPortalAt: string | null
}

export interface PortalInvoiceSummary {
  id: string
  invoiceNumber: string
  issuedAt: string | null
  dueDate: string | null
  paymentStatus: string
  netTotal: number
  vatAmount: number
  grossTotal: number
  amountPaid: number
  creditsAllocated: number
  balance: number
  job: { id: string; jobNumber: string; description: string; vehicle: { registration: string; make: string | null; model: string | null } | null } | null
  paymentClaimedAt: string | null
  canClaimPaid: boolean
}

export interface PortalInvoice extends PortalInvoiceSummary {
  lines: { id: string; lineType: string; description: string; quantity: number; unitPrice: number; lineTotal: number }[]
  vatRatePercent: number
  notes: string | null
  payments: { id: string; method: string; amount: number; reference: string | null; receivedAt: string }[]
  creditNotes: { id: string; creditNoteNumber: string; gross: number; isTradeCredit: boolean }[]
  documents: { id: string; fileName: string; category: string; createdAt: string }[]
  bank: { bankName: string | null; sortCode: string | null; accountNumber: string | null; reference: string } | null
  paymentClaimNote: string | null
}

export interface PortalDocument {
  kind: string
  id: string
  title: string
  subtitle: string | null
  date: string | null
  route: string
}

// ---- Sprint 31: booking
export interface PortalBookingOptions {
  services: string[]
  onSiteAllowed: boolean
  showAvailability: boolean
  leadDays: number
  horizonDays: number
  note: string
  poRequired: boolean
  vehicles: { id: string; registration: string; make: string | null; model: string | null; colour: string | null; bodyType: string | null; supported: boolean }[]
  /** Sprint 33 */
  vehicleTypes: string[]
  defaultVehicleType: string
  workshopName: string
}
export interface PortalAvailabilityDay { date: string; available: boolean; reason?: 'past' | 'lead' | 'non_working' | 'full' | 'beyond' }
export interface PortalDamageMark { zone: string; type: string; note?: string | null }
export interface PortalBooking {
  id: string
  bookingNumber: string
  status: 'new' | 'offered' | 'converted' | 'declined' | 'cancelled'
  open: boolean
  service: string
  description: string
  damageMarks: PortalDamageMark[]
  workLocation: string
  siteAddress: { street?: string; city?: string; postcode?: string } | null
  preferredDates: string[]
  offeredDates: string[]
  offerNote: string | null
  declineReason: string | null
  acceptedDate: string | null
  poNumber: string | null
  vehicle: { id: string | null; registration: string; make: string | null; model: string | null; bodyType?: string | null } | null
  job: { id: string; jobNumber: string; status: string } | null
  createdAt: string
  decidedAt: string | null
}
export interface CreatePortalBooking {
  vehicleId?: string
  newVehicle?: { registration: string; make?: string | null; model?: string | null; colour?: string | null; year?: number | null; bodyType?: string | null }
  service: string
  description: string
  damageMarks?: PortalDamageMark[]
  workLocation?: 'workshop' | 'on_site'
  siteAddress?: { street: string; street2?: string; city: string; postcode: string }
  preferredDates: string[]
  poNumber?: string
  photos?: { fileName: string; contentType: string; data: string }[]
}

export interface PortalMessage {
  id: string
  body: string
  createdAt: string
  fromCustomer: boolean
  mine: boolean
  authorName: string
  answeredAt: string | null
}

const unwrap = <T>(r: { data: any }): T => r.data?.data ?? r.data

// ---- auth
export const portalAuth = {
  requestLink: async (identifier: string) => unwrap<{ message: string }>(await portalClient.post('/portal/auth/request-link', { identifier })),
  exchange: async (token: string) => unwrap<PortalSession>(await portalClient.post('/portal/auth/exchange', { token })),
  setPassword: async (token: string, password: string) => unwrap<PortalSession>(await portalClient.post('/portal/auth/set-password', { token, password })),
  login: async (email: string, password: string) => unwrap<PortalSession>(await portalClient.post('/portal/auth/login', { email, password })),
  refresh: async () => unwrap<PortalSession>(await portalClient.post('/portal/auth/refresh', {})),
  /** Public: is the portal switched on for this tenant (module switch + settings)? */
  status: async () => unwrap<{ enabled: boolean; features: Record<string, boolean> }>(await portalClient.get('/portal/auth/status')),
  logout: async () => unwrap<{ message: string }>(await portalClient.post('/portal/auth/logout', {})),
}

// ---- data
export const portalApi = {
  me: async () => unwrap<PortalMe>(await portalClient.get('/portal/me')),
  vehicles: async () => unwrap<PortalVehicle[]>(await portalClient.get('/portal/vehicles')),
  jobs: async (status: 'open' | 'closed' | 'all' = 'open'): Promise<PortalJobSummary[]> => {
    const d = unwrap<{ items: PortalJobSummary[] }>(await portalClient.get('/portal/jobs', { params: { status } }))
    return d.items ?? []
  },
  job: async (id: string) => unwrap<PortalJob>(await portalClient.get(`/portal/jobs/${id}`)),
  messages: async (jobId: string) => unwrap<{ canMessage: boolean; items: PortalMessage[] }>(await portalClient.get(`/portal/jobs/${jobId}/messages`)),
  postMessage: async (jobId: string, body: string) => unwrap<PortalMessage>(await portalClient.post(`/portal/jobs/${jobId}/messages`, { body })),
  // Sprint 30
  quotes: async (status: 'open' | 'all' = 'open') => unwrap<{ items: PortalQuoteSummary[]; canApprove: boolean }>(await portalClient.get('/portal/quotes', { params: { status } })),
  quote: async (id: string) => unwrap<PortalQuote>(await portalClient.get(`/portal/quotes/${id}`)),
  respondQuote: async (id: string, body: { lines: { lineId: string; status: 'approved' | 'rejected' }[]; declineReason?: string; signature?: string }) => unwrap<PortalQuote>(await portalClient.post(`/portal/quotes/${id}/respond`, body)),
  invoices: async (status: 'outstanding' | 'all' = 'outstanding') => unwrap<{ items: PortalInvoiceSummary[]; outstandingTotal: number; outstandingCount: number }>(await portalClient.get('/portal/invoices', { params: { status } })),
  invoice: async (id: string) => unwrap<PortalInvoice>(await portalClient.get(`/portal/invoices/${id}`)),
  claimPaid: async (id: string, note?: string) => unwrap<PortalInvoice>(await portalClient.post(`/portal/invoices/${id}/paid`, note ? { note } : {})),
  documents: async () => unwrap<{ items: PortalDocument[] }>(await portalClient.get('/portal/documents')),
  // Sprint 31
  bookingOptions: async () => unwrap<PortalBookingOptions>(await portalClient.get('/portal/booking/options')),
  bookingAvailability: async (from?: string, to?: string) => unwrap<{ from: string; to: string; leadDays: number; days: PortalAvailabilityDay[] }>(await portalClient.get('/portal/booking/availability', { params: { from, to } })),
  lookupVehicle: async (registration: string) => unwrap<{ registration: string; make: string | null; model: string | null; colour: string | null; year: number | null; fuelType: string | null; motExpiryDate: string | null }>(await portalClient.get('/portal/vehicles/lookup', { params: { registration } })),
  createBooking: async (body: CreatePortalBooking) => unwrap<PortalBooking>(await portalClient.post('/portal/bookings', body)),
  bookings: async (): Promise<PortalBooking[]> => {
    const d = unwrap<{ items: PortalBooking[] }>(await portalClient.get('/portal/bookings'))
    return d.items ?? []
  },
  booking: async (id: string) => unwrap<PortalBooking>(await portalClient.get(`/portal/bookings/${id}`)),
  acceptOffer: async (id: string, date: string) => unwrap<PortalBooking>(await portalClient.post(`/portal/bookings/${id}/accept-offer`, { date })),
  cancelBooking: async (id: string) => unwrap<PortalBooking>(await portalClient.post(`/portal/bookings/${id}/cancel`, {})),
  /** Fetch a PDF through the authenticated client and open it in a new tab */
  openPdf: async (path: string) => {
    const res = await portalClient.get(path, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  },
  attachmentUrl: async (id: string) => unwrap<{ url: string; fileName: string; fileType: string; expiresIn: number }>(await portalClient.get(`/portal/attachments/${id}/url`)),
}
