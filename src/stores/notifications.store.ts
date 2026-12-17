import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { io, Socket } from 'socket.io-client'
import type { AppNotification } from '@/api/notifications.api'
import { showNotificationPopup } from '@/services/notification-popup.service'
import {
  getNotifications,
  markRead as apiMarkRead,
  markAllRead as apiMarkAllRead,
  deleteNotification as apiDeleteNotification,
} from '@/api/notifications.api'

export const useNotificationsStore = defineStore('notifications', () => {
  const notifications = ref<AppNotification[]>([])
  const total = ref(0)
  const loading = ref(false)
  const socket = ref<Socket | null>(null)
  /** Live panic alerts awaiting acknowledgement (rendered by PanicAlertOverlay) */
  const panicAlerts = ref<AppNotification[]>([])

  const unreadCount = computed(() => total.value)

  function dismissPanicAlert(id: string): void {
    panicAlerts.value = panicAlerts.value.filter((a) => a.id !== id)
  }

  async function fetchNotifications(unreadOnly?: boolean): Promise<void> {
    loading.value = true
    try {
      const result = await getNotifications({ unreadOnly })
      notifications.value = result.notifications
      total.value = result.total
    } finally {
      loading.value = false
    }
  }

  async function markRead(id: string): Promise<void> {
    await apiMarkRead(id)
    const notification = notifications.value.find((n) => n.id === id)
    if (notification && !notification.read) {
      notification.read = true
      total.value = Math.max(0, total.value - 1)
    }
  }

  async function markAllRead(): Promise<void> {
    await apiMarkAllRead()
    notifications.value.forEach((n) => { n.read = true })
    total.value = 0
  }

  async function deleteNotification(id: string): Promise<void> {
    notifications.value = notifications.value.filter((n) => n.id !== id)
    total.value = Math.max(0, total.value - 1)
    await apiDeleteNotification(id)
  }

  async function initialize(): Promise<void> {
    await fetchNotifications()
  }

  /** Real-time in-app notifications via the /notifications Socket.io namespace (cms pattern) */
  function initializeSocket(token: string): void {
    if (socket.value) {
      socket.value.disconnect()
    }

    // Dev goes through the Vite ws proxy (origin); production uses the API URL
    const base = import.meta.env.DEV
      ? `${window.location.origin}/api/v1`
      : import.meta.env.VITE_API_BASE_URL || `${window.location.origin}/api/v1`
    const wsUrl = base.replace(/^http/, 'ws').replace('/api/v1', '') + '/notifications'

    socket.value = io(wsUrl, {
      auth: { token: `Bearer ${token}` },
      transports: ['websocket'],
      extraHeaders: { Authorization: `Bearer ${token}` },
    })

    const onArrive = (notification: AppNotification) => {
      notifications.value.unshift(notification)
      // Keep only recent notifications in memory (cms cap)
      if (notifications.value.length > 50) {
        notifications.value = notifications.value.slice(0, 50)
      }
      total.value += 1

      // Panic alerts must interrupt: queued for the full-screen PanicAlertOverlay,
      // which stays up until someone acknowledges it
      if (notification.type === 'PANIC_ALERT') {
        panicAlerts.value.push(notification)
      } else {
        showNotificationPopup(notification)
      }
    }
    socket.value.on('notification', onArrive)
    // Admin → "system notification" arrives on its own event name with no title
    socket.value.on('system_notification', (n: Partial<AppNotification> & { message: string }) =>
      onArrive({ id: n.id ?? `sys-${Date.now()}`, type: n.type ?? 'SYSTEM_ALERT', title: n.title ?? 'System notification', message: n.message, read: false, priority: (n.priority as AppNotification['priority']) ?? 'medium', createdAt: n.createdAt ?? new Date().toISOString(), metadata: n.metadata }),
    )
    socket.value.on('connect_error', (err: Error) => {
      // An expired access token is refused at the handshake; the auth store pushes the new one via setSocketToken
      if (/jwt|token|auth/i.test(err.message)) console.warn('[notifications] socket refused:', err.message)
    })
  }

  /**
   * The gateway checks the access token at every (re)connect, and the token is short-lived:
   * without this, the first reconnect after a refresh is refused and the bell goes quiet
   * until the page is reloaded. Called by the auth store whenever the token changes.
   */
  function setSocketToken(token: string): void {
    if (!socket.value) { initializeSocket(token); return }
    socket.value.auth = { token: `Bearer ${token}` }
    ;(socket.value.io.opts as any).extraHeaders = { Authorization: `Bearer ${token}` }
    if (!socket.value.connected) socket.value.connect()
  }

  function disconnectSocket(): void {
    socket.value?.disconnect()
    socket.value = null
  }

  return {
    notifications,
    socket,
    panicAlerts,
    dismissPanicAlert,
    unreadCount,
    total,
    loading,
    fetchNotifications,
    initializeSocket,
    setSocketToken,
    disconnectSocket,
    markRead,
    markAllRead,
    deleteNotification,
    initialize,
  }
})
