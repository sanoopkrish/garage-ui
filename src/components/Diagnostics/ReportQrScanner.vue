<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import UiModal from '@/components/Ui/UiModal.vue'
import UiButton from '@/components/Ui/UiButton.vue'
import { QrCode, Link2, Loader2 } from 'lucide-vue-next'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

/**
 * Reads the share QR a diagnostic scanner (Autel) shows when a report is ready: the technician
 * points their own phone at the tablet. The QR holds a download link; we hand it to the parent,
 * which asks the API to fetch and attach the report. A paste box covers phones without a camera.
 */
const props = defineProps<{ open: boolean; busy?: boolean; title?: string; status?: string | null }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'link', url: string): void }>()

const manual = ref('')
const cameraError = ref(false)
let scanner: Html5Qrcode | null = null
let lastValue = ''
let lastAt = 0

function handle(text: string) {
  const value = text.trim()
  if (!value || props.busy || (value === lastValue && Date.now() - lastAt < 5000)) return
  lastValue = value
  lastAt = Date.now()
  emit('link', value)
}

async function startCamera() {
  cameraError.value = false
  try {
    scanner = new Html5Qrcode('report-qr-scanner', { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false })
    await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, (decoded) => handle(decoded), () => {})
  } catch {
    cameraError.value = true
  }
}

async function stopCamera() {
  try {
    if (scanner?.isScanning) await scanner.stop()
    scanner?.clear()
  } catch { /* already stopped */ }
  scanner = null
}

watch(() => props.open, async (open) => {
  if (open) { manual.value = ''; lastValue = ''; setTimeout(startCamera, 150) } else { await stopCamera() }
})
onBeforeUnmount(stopCamera)
</script>

<template>
  <UiModal :open="open" :title="title ?? 'Scan the report QR'" @close="emit('close')">
    <div class="space-y-4">
      <p class="text-sm text-slate-500">Point the camera at the QR code the scanner shows when the report is ready to send. The report is fetched and attached for you.</p>
      <div class="relative">
        <div id="report-qr-scanner" class="rounded-lg overflow-hidden bg-slate-900 min-h-[220px]" />
        <div v-if="busy" class="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 rounded-lg text-white text-sm gap-2">
          <Loader2 class="w-6 h-6 animate-spin" /> {{ status ?? 'Fetching the report…' }}
        </div>
      </div>
      <p v-if="cameraError" class="text-sm text-slate-400 text-center">Camera unavailable — paste the report link below instead.</p>
      <div class="flex gap-2">
        <input
          v-model="manual"
          type="url"
          placeholder="…or paste the report link"
          class="flex-1 text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
          @keyup.enter="handle(manual)"
        />
        <UiButton :disabled="busy || !manual.trim()" @click="handle(manual)"><Link2 class="w-4 h-4" /> Fetch</UiButton>
      </div>
      <p v-if="status && !busy" class="text-sm text-slate-600 dark:text-slate-300">{{ status }}</p>
    </div>
    <template #footer>
      <UiButton variant="ghost" :disabled="busy" @click="emit('close')"><QrCode class="w-4 h-4" /> Close</UiButton>
    </template>
  </UiModal>
</template>
