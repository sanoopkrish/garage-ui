import { ref } from 'vue'

const STORAGE_KEY = 'cruise.desktopAlerts'
const supported = typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext
const enabled = ref(readEnabled())

function readEnabled(): boolean {
  try {
    return supported && localStorage.getItem(STORAGE_KEY) === '1' && Notification.permission === 'granted'
  } catch {
    return false
  }
}

/**
 * System pop-ups for in-app notifications on this device (office app). Separate from the
 * field app's Web Push: this only fires while the app is open, when its tab is not in view.
 */
export function useDesktopAlerts() {
  async function enable(): Promise<boolean> {
    if (!supported) return false
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
    const ok = permission === 'granted'
    try { localStorage.setItem(STORAGE_KEY, ok ? '1' : '0') } catch { /* private window */ }
    enabled.value = ok
    return ok
  }
  function disable() {
    try { localStorage.setItem(STORAGE_KEY, '0') } catch { /* private window */ }
    enabled.value = false
  }
  return { supported, enabled, enable, disable }
}

/** Fire a system notification if enabled and the tab is not being looked at; click brings the app back. */
export function showDesktopAlert(title: string, body: string, onOpen: () => void, tag?: string): void {
  if (!enabled.value || document.visibilityState === 'visible') return
  try {
    const n = new Notification(title, { body, tag, icon: '/pwa-192x192.png' })
    n.onclick = () => { window.focus(); onOpen(); n.close() }
  } catch { /* blocked by the browser */ }
}
