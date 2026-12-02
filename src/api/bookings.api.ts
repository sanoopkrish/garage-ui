import api from '@/api/client'
import type { BookingStatus } from '@/types/generated/enums/booking'

export interface DamageMark { zone: string; type: string; note?: string | null }
import type { WorkLocation } from '@/types/generated/enums/job'

/** Sprint 31 — office side of online bookings. */

export interface BookingVehicle { id: string | null; registration: string; make: string | null; model: string | null; bodyType?: string | null }

export interface Booking {
  id: string
  bookingNumber: string
  status: BookingStatus
  open: boolean
  service: string
  description: string
  damageMarks: DamageMark[]
  workLocation: WorkLocation
  siteAddress: { street?: string; city?: string; postcode?: string } | null
  preferredDates: string[]
  offeredDates: string[]
  offerNote: string | null
  declineReason: string | null
  acceptedDate: string | null
  poNumber: string | null
  vehicle: BookingVehicle | null
  job: { id: string; jobNumber: string; status: string } | null
  createdAt: string
  decidedAt: string | null
  customer: { id: string; name: string; type: string; phone: string | null; email: string | null; poRequired: boolean } | null
  customerId: string
  contact: { id: string; name: string; email: string | null; phone: string | null } | null
  newVehicle: { registration: string; make?: string | null; model?: string | null; colour?: string | null; year?: number | null } | null
  decidedBy: string | null
}

export interface BookingDetail extends Booking {
  photos: { id: string; fileName: string; s3Key: string; contentType: string; fileSize: number }[]
  availability: { date: string; available: boolean; reason?: string }[]
}

export interface BookingForJob {
  id: string
  bookingNumber: string
  service: string
  damageMarks: DamageMark[]
  preferredDates: string[]
  acceptedDate: string | null
  contactName: string | null
  poNumber: string | null
}

const unwrap = <T>(r: { data: any }): T => r.data?.data ?? r.data

export async function getBookings(status: BookingStatus | 'open' | 'all' = 'open'): Promise<{ items: Booking[]; counts: Partial<Record<BookingStatus, number>> }> {
  return unwrap(await api.get('/bookings', { params: { status } }))
}
export async function getBooking(id: string): Promise<BookingDetail> {
  return unwrap(await api.get(`/bookings/${id}`))
}
export async function getBookingForJob(jobId: string): Promise<BookingForJob | null> {
  return unwrap<BookingForJob | null>(await api.get(`/bookings/for-job/${jobId}`)) ?? null
}
export async function getBookingAvailability(from?: string, to?: string): Promise<{ from: string; to: string; leadDays: number; days: { date: string; available: boolean; reason?: string }[] }> {
  return unwrap(await api.get('/bookings/availability', { params: { from, to } }))
}
export async function acceptBooking(id: string, body: { date: string; technicianId?: string; note?: string; force?: boolean }): Promise<BookingDetail> {
  return unwrap(await api.post(`/bookings/${id}/accept`, body))
}
export async function offerBookingDates(id: string, body: { dates: string[]; note?: string }): Promise<BookingDetail> {
  return unwrap(await api.post(`/bookings/${id}/offer`, body))
}
export async function declineBooking(id: string, reason: string): Promise<BookingDetail> {
  return unwrap(await api.post(`/bookings/${id}/decline`, { reason }))
}
