<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import UiButton from '@/components/Ui/UiButton.vue'
import UiToggle from '@/components/Ui/UiToggle.vue'
import { Upload, Trash2 } from 'lucide-vue-next'
import { getCompanySettings, updateCompanySettings, getBranding, uploadBrandingLogo, removeBrandingLogo, DEFAULT_INVOICE_LAYOUT, type InvoiceLayoutSettings } from '@/api/company.api'
import { usePermissions } from '@/composables/usePermissions'
import { ToastService } from '@/services/toast.service'

/**
 * Settings → Billing → "Invoice layout" (Sprint 32).
 * What the invoice PDF shows: vehicle details, VAT column, customer contact, an extra
 * header note under the company details, and the Terms and Conditions at the foot.
 */
const { hasPermission: canUpdate } = usePermissions('menus.administration.settings.billing.update')

const loading = ref(true)
const saving = ref(false)
const layout = reactive<InvoiceLayoutSettings>({ ...DEFAULT_INVOICE_LAYOUT })
const text = reactive({ headerNote: '', terms: '', defaultNotes: '' })
/** Invoice letterhead image — stored with the branding logos, replaces the logo + company block on the PDF */
const headerImage = ref<string | null>(null)
const headerBusy = ref(false)

async function load() {
  loading.value = true
  try {
    const [settings, branding] = await Promise.all([getCompanySettings(), getBranding().catch(() => null)])
    headerImage.value = branding?.logos?.invoiceHeader ?? null
    Object.assign(layout, DEFAULT_INVOICE_LAYOUT, settings.invoiceLayout ?? {})
    text.headerNote = settings.invoiceHeaderNote ?? ''
    text.terms = settings.invoiceTerms ?? ''
    text.defaultNotes = settings.invoiceDefaultNotes ?? ''
  } catch {
    ToastService.error('Failed to load invoice layout settings')
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    await updateCompanySettings({ invoiceLayout: { ...layout }, invoiceHeaderNote: text.headerNote, invoiceTerms: text.terms, invoiceDefaultNotes: text.defaultNotes })
    ToastService.success('Invoice layout saved')
  } catch (e: any) {
    const message = e.response?.data?.message
    ToastService.error(Array.isArray(message) ? message.join('; ') : (message ?? 'Failed to save'))
  } finally {
    saving.value = false
  }
}

async function onPickHeader(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (file.size > 1024 * 1024) { ToastService.error('The header image must be 1 MB or smaller'); return }
  headerBusy.value = true
  try {
    headerImage.value = (await uploadBrandingLogo('invoiceHeader', file)).logos.invoiceHeader
    ToastService.success('Invoice header image updated')
  } catch (e: any) {
    const message = e?.response?.data?.message
    ToastService.error(Array.isArray(message) ? message.join('; ') : (message ?? 'Upload failed'))
  } finally {
    headerBusy.value = false
  }
}

async function onRemoveHeader() {
  headerBusy.value = true
  try {
    headerImage.value = (await removeBrandingLogo('invoiceHeader')).logos.invoiceHeader
    ToastService.success('Invoice header image removed — the invoice uses your report logo again')
  } catch (e: any) {
    ToastService.error(e?.response?.data?.message ?? 'Could not remove the image')
  } finally {
    headerBusy.value = false
  }
}

onMounted(load)

const textareaClass = 'w-full text-sm border border-slate-200 dark:border-dark-border rounded-lg px-3 py-2 bg-white dark:bg-dark-surface text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50'
</script>

<template>
  <div class="space-y-4">
    <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Invoice layout</p>
    <p class="text-sm text-slate-500">What appears on the invoice your customer receives.</p>

    <div v-if="loading" class="h-32 animate-pulse bg-slate-100 dark:bg-white/5 rounded-lg" />

    <div v-else class="space-y-3">
      <div class="rounded-lg border border-slate-200 dark:border-dark-border p-3" data-help="settings-invoice-header">
        <p class="text-sm font-medium text-slate-700 dark:text-slate-200">Invoice header image</p>
        <p class="text-[11px] text-slate-400 mt-0.5">Optional letterhead printed full width at the top of the invoice instead of the report logo and your company details. Leave empty to use the report logo from Settings → Business.</p>
        <div class="mt-3 min-h-[5rem] rounded-md flex items-center justify-center overflow-hidden bg-slate-50 dark:bg-white/5 border border-dashed border-slate-200 dark:border-dark-border">
          <img v-if="headerImage" :src="headerImage" alt="Invoice header" class="max-h-40 w-full object-contain" />
          <span v-else class="text-xs text-slate-400 py-6">No header image — the report logo is used</span>
        </div>
        <div v-if="canUpdate" class="mt-2 flex items-center gap-2">
          <label class="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline cursor-pointer">
            <Upload class="w-3.5 h-3.5" /> {{ headerImage ? 'Replace' : 'Upload' }}
            <input type="file" class="hidden" accept="image/png,image/jpeg,image/webp,image/svg+xml" :disabled="headerBusy" @change="onPickHeader" />
          </label>
          <button v-if="headerImage" :disabled="headerBusy" class="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-500" @click="onRemoveHeader">
            <Trash2 class="w-3.5 h-3.5" /> Remove
          </button>
          <span v-if="headerBusy" class="text-xs text-slate-400">Working…</span>
        </div>
        <p class="text-[11px] text-slate-400 mt-2">PNG, JPEG, WebP or SVG up to 1 MB, landscape, about 2400 × 400 px works best.</p>
      </div>

      <UiToggle v-model="layout.showVehicleDetails" :disabled="!canUpdate" label="Vehicle details"
        description="Mileage, chassis number and technician beside the registration." />
      <UiToggle v-model="layout.showVatColumn" :disabled="!canUpdate" label="VAT column" description="The VAT rate on every line." />
      <UiToggle v-model="layout.showCustomerContact" :disabled="!canUpdate" label="Customer email and phone" description="Under the customer name and address." />

      <div class="pt-1">
        <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Header note</label>
        <textarea v-model="text.headerNote" rows="3" maxlength="1000" :disabled="!canUpdate" :class="textareaClass"
          placeholder="Shown under your company details, one line each — for example where to send remittance advice." />
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Default notes</label>
        <textarea v-model="text.defaultNotes" rows="2" maxlength="1000" :disabled="!canUpdate" :class="textareaClass"
          placeholder="Pre-filled in the Notes box of every new invoice, for example “Certificate of Conformity”. Still editable per invoice." />
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Terms and Conditions</label>
        <textarea v-model="text.terms" rows="5" maxlength="5000" :disabled="!canUpdate" :class="textareaClass"
          placeholder="Printed at the foot of every invoice. Leave empty to print none." />
      </div>

      <div v-if="canUpdate" class="pt-1">
        <UiButton :loading="saving" @click="save">Save invoice layout</UiButton>
      </div>
    </div>
  </div>
</template>
