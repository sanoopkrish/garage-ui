import type { AppNotification } from '@/api/notifications.api'

/**
 * Where a notification should take you when clicked, from the related entity the API
 * stores in its metadata. Falls back to the Notifications page when there is nowhere better.
 */
export function notificationLink(n: Pick<AppNotification, 'type' | 'metadata' | 'data'>, options: { field?: boolean } = {}): string {
  const related = (n.metadata?.relatedEntity ?? n.data?.relatedEntity) as { type?: string; id?: string } | undefined
  const id = related?.id
  switch (related?.type) {
    case 'Job':
    case 'job':
      // Field engineers and technicians live in the field app, which has its own job page
      if (options.field) return id ? `/field/jobs/${id}` : '/field'
      return id ? `/jobs/${id}` : '/jobs'
    case 'Invoice':
      return id ? `/invoices/${id}` : '/invoices'
    case 'CreditNote':
      return '/invoices'
    case 'Quote':
      return '/jobs'
    case 'BookingRequest':
      return '/workshop/bookings'
    case 'Timesheet':
      return id ? `/hr/timesheets/${id}` : '/hr/timesheets'
    case 'PurchaseOrder':
      return id ? `/procurement/orders/${id}/edit` : '/procurement/orders'
    case 'SupplierInvoice':
      return '/procurement/supplier-invoices'
    case 'PartsOrder':
      return '/inventory'
    case 'Asset':
      return '/assets'
    case 'PortalContact':
      return '/customers'
    default:
      return options.field ? '/field' : '/notifications'
  }
}
