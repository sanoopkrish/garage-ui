import { useToast, TYPE } from 'vue-toastification'
import router from '@/router'
import NotificationToast from '@/components/Notifications/NotificationToast.vue'
import { notificationLink } from '@/utils/notificationLink'
import { showDesktopAlert } from '@/composables/useDesktopAlerts'
import type { AppNotification } from '@/api/notifications.api'

const toast = useToast()

/**
 * Every live in-app notification pops up like a push message: a toast in the app (click opens
 * the related job, invoice, booking…) and, when the person has switched on desktop alerts and
 * the tab is not in view, a system notification as well. Panic alerts have their own overlay.
 */
export function showNotificationPopup(n: AppNotification): void {
  const inField = router.currentRoute.value.path.startsWith('/field')
  const link = notificationLink(n, { field: inField })
  const open = () => { router.push(link) }
  const urgent = n.priority === 'urgent' || n.priority === 'high'
  toast(
    { component: NotificationToast, props: { title: n.title, message: n.message } },
    { timeout: urgent ? 15000 : 8000, type: urgent ? TYPE.WARNING : TYPE.INFO, closeOnClick: true, onClick: open, toastClassName: 'cruise-notification-toast' },
  )
  showDesktopAlert(n.title, n.message, open, n.id)
}
