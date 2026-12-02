<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import UiButton from '@/components/Ui/UiButton.vue'
import UiToggle from '@/components/Ui/UiToggle.vue'
import UiSelect from '@/components/Ui/UiSelect.vue'
import { RotateCcw, Loader2 } from 'lucide-vue-next'
import { DEFAULT_PORTAL_SETTINGS, getCompanySettings, updateCompanySettings, type PortalSettings } from '@/api/company.api'
import { JobStatus } from '@/types/generated/enums/job'
import { VehicleBodyType, VehicleBodyTypeLabels } from '@/types/generated/enums/vehicle'
import { jobStatusLabels } from '@/utils/jobStatus'
import { usePermissions } from '@/composables/usePermissions'
import { ToastService } from '@/services/toast.service'

/**
 * Settings → Portal (Sprint 29): switch the customer portal on, choose what customers see,
 * how sign-in links go out, which files are shared automatically, and the words customers
 * read for each job status.
 */
const { hasPermission: canUpdate } = usePermissions('menus.administration.settings.business.update')

const loading = ref(true)
const saving = ref(false)
const s = reactive<PortalSettings>(JSON.parse(JSON.stringify(DEFAULT_PORTAL_SETTINGS)))

const FEATURES: { key: keyof PortalSettings['features']; label: string; description: string; soon?: string }[] = [
  { key: 'jobStatus', label: 'Job progress', description: 'Customers see each job\'s stage in plain words, visit dates and what happens next.' },
  { key: 'documents', label: 'Shared photos and documents', description: 'Files you tick "Share with customer" on the job, plus anything in the automatic list below.' },
  { key: 'messages', label: 'Messages', description: 'Customers can ask a question on a job; the Workshop Manager and Receptionist are notified and reply from the job page.' },
  { key: 'quotes', label: 'Quote approval online', description: 'Customers read the quote, approve or decline each line, give a reason and sign on screen. The quote email gets a button to the portal.' },
  { key: 'invoices', label: 'Invoices and statements', description: 'Download invoices, credit notes and certificates, trade statements, bank details with the reference, and "I\'ve paid this" which flags the invoice for Accounts.' },
  { key: 'booking', label: 'Online booking', description: 'Customers book a job: vehicle, service, description, damage on a body map, workshop or on-site, up to three preferred dates. Requests land in Workshop → Bookings.' },
]

// Sprint 33 — body types the garage works on
const BODY_TYPES = Object.values(VehicleBodyType).map((t) => ({ value: t as string, label: VehicleBodyTypeLabels[t] }))
function toggleType(t: string) {
  const i = s.vehicleTypes.indexOf(t)
  if (i >= 0) { if (s.vehicleTypes.length > 1) s.vehicleTypes.splice(i, 1) } else s.vehicleTypes.push(t)
  if (!s.vehicleTypes.includes(s.defaultVehicleType)) s.defaultVehicleType = s.vehicleTypes[0]
}
const defaultTypeOptions = computed(() => BODY_TYPES.filter((t) => s.vehicleTypes.includes(t.value)))

const quotePdfOptions = [
  { value: 'auto', label: 'Automatic — attach the PDF only when quotes are not handled in the portal' },
  { value: 'always', label: 'Always attach the PDF' },
  { value: 'never', label: 'Never attach the PDF' },
]

const linkChannelOptions = [
  { value: 'auto', label: 'Automatic — text for private customers with a mobile (when SMS is on), email otherwise' },
  { value: 'email', label: 'Always email' },
  { value: 'sms', label: 'Always text message (falls back to email when there is no mobile)' },
]

const SHARE_CATEGORIES = [
  { value: 'certificate', label: 'ADAS / calibration certificates' },
  { value: 'diagnostic_report', label: 'Diagnostic reports' },
  { value: 'completion_photo', label: 'Completion photos' },
  { value: 'wip_photo', label: 'Work-in-progress photos' },
  { value: 'arrival_photo', label: 'Arrival photos' },
  { value: 'checkin_photo', label: 'Check-in photos' },
  { value: 'document', label: 'Other documents' },
]

/** One row per internal status, in process order; quoted and awaiting authorisation share a phrase by default */
const STATUSES: JobStatus[] = [
  JobStatus.ENQUIRY, JobStatus.BOOKED, JobStatus.CHECKED_IN, JobStatus.DIAGNOSIS, JobStatus.QUOTED, JobStatus.AWAITING_AUTHORISATION,
  JobStatus.APPROVED, JobStatus.PARTS_ORDERED, JobStatus.IN_REPAIR, JobStatus.QUALITY_CHECK, JobStatus.COMPLETE, JobStatus.COLLECTED, JobStatus.CANCELLED,
]

const changedWording = computed(() => STATUSES.filter((st) => (s.statusWording[st] ?? '') !== DEFAULT_PORTAL_SETTINGS.statusWording[st]).length)

function toggleShare(value: string, on: boolean) {
  const set = new Set(s.autoShareCategories)
  if (on) set.add(value); else set.delete(value)
  s.autoShareCategories = [...set]
}

function resetWording() {
  s.statusWording = { ...DEFAULT_PORTAL_SETTINGS.statusWording }
}

async function load() {
  loading.value = true
  try {
    const settings = await getCompanySettings()
    const p = settings.portal as Partial<PortalSettings> | undefined
    Object.assign(s, JSON.parse(JSON.stringify(DEFAULT_PORTAL_SETTINGS)), p ?? {}, {
      features: { ...DEFAULT_PORTAL_SETTINGS.features, ...(p?.features ?? {}) },
      statusWording: { ...DEFAULT_PORTAL_SETTINGS.statusWording, ...(p?.statusWording ?? {}) },
      booking: { ...DEFAULT_PORTAL_SETTINGS.booking, ...(p?.booking ?? {}), services: [...(p?.booking?.services ?? DEFAULT_PORTAL_SETTINGS.booking.services)] },
      vehicleTypes: [...(p?.vehicleTypes?.length ? p.vehicleTypes : DEFAULT_PORTAL_SETTINGS.vehicleTypes)],
      defaultVehicleType: p?.defaultVehicleType ?? DEFAULT_PORTAL_SETTINGS.defaultVehicleType,
    })
  } catch {
    ToastService.error('Failed to load portal settings')
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    await updateCompanySettings({
      portal: {
        enabled: s.enabled,
        features: { ...s.features },
        welcomeText: s.welcomeText.trim().slice(0, 500),
        linkChannel: s.linkChannel,
        autoShareCategories: [...s.autoShareCategories],
        quoteApproverRoles: [...s.quoteApproverRoles],
        statusWording: Object.fromEntries(STATUSES.map((st) => [st, (s.statusWording[st] ?? '').trim() || DEFAULT_PORTAL_SETTINGS.statusWording[st]])),
        sessionDays: Math.max(1, Math.min(90, Number(s.sessionDays) || 30)),
        messageWindowDays: Math.max(0, Math.min(365, Number(s.messageWindowDays) || 0)),
        quoteSignature: s.quoteSignature,
        quoteEmailPdf: s.quoteEmailPdf,
        showBankDetails: s.showBankDetails,
        vehicleTypes: [...s.vehicleTypes],
        defaultVehicleType: s.vehicleTypes.includes(s.defaultVehicleType) ? s.defaultVehicleType : s.vehicleTypes[0],
        booking: { ...s.booking, leadDays: Math.max(0, Math.min(30, Number(s.booking.leadDays) || 0)), horizonDays: Math.max(7, Math.min(120, Number(s.booking.horizonDays) || 28)), services: s.booking.services.length ? s.booking.services : DEFAULT_PORTAL_SETTINGS.booking.services },
      },
    })
    ToastService.success('Portal settings saved')
  } catch (e: any) {
    const message = e.response?.data?.message
    ToastService.error(Array.isArray(message) ? message.join('; ') : (message ?? 'Failed to save'))
  } finally {
    saving.value = false
  }
}

onMounted(load)

const inputClass = 'text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-2 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-60'
</script>

<template>
  <div>
    <h2 class="text-base font-semibold text-slate-800 dark:text-slate-100 mb-1">Customer portal</h2>
    <p class="text-sm text-slate-500 mb-5">What your customers can see and do online, under your own logo and colour.</p>

    <div v-if="loading" class="h-24 animate-pulse bg-slate-100 dark:bg-white/5 rounded-lg" />

    <div v-else class="space-y-8 max-w-2xl">
      <div class="space-y-3">
        <UiToggle
          v-model="s.enabled"
          :disabled="!canUpdate"
          label="Customer portal on"
          description="Off: sign-in links stop working and the portal shows 'not available yet'. On: contacts listed on each customer record can sign in."
        />
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1">Welcome text (shown on the portal home page)</label>
          <textarea v-model="s.welcomeText" rows="2" maxlength="500" :disabled="!canUpdate" :class="[inputClass, 'w-full']" placeholder="Welcome! Here you can follow your vehicle's progress and message the workshop." />
        </div>
      </div>

      <div class="space-y-3" :class="s.enabled ? '' : 'opacity-50'">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">What customers can do</p>
        <div v-for="f in FEATURES" :key="f.key" class="flex items-start gap-2">
          <UiToggle
            :model-value="s.features[f.key]"
            :disabled="!canUpdate || !s.enabled || !!f.soon"
            :label="f.label"
            :description="f.description"
            @update:model-value="(v) => (s.features[f.key] = v)"
          />
          <span v-if="f.soon" class="mt-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400 whitespace-nowrap">Coming in {{ f.soon }}</span>
        </div>
      </div>

      <div class="space-y-3">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Sign-in</p>
        <UiSelect v-model="s.linkChannel" label="How sign-in links are sent" :options="linkChannelOptions" :disabled="!canUpdate" />
        <div class="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <span>Stay signed in on a device for</span>
          <input v-model.number="s.sessionDays" type="number" min="1" max="90" :disabled="!canUpdate" :class="[inputClass, 'w-20']" />
          <span>days</span>
        </div>
        <p class="text-xs text-slate-400">Links work once and expire after 15 minutes. Trade contacts can also be invited to set a password from the customer record.</p>
      </div>

      <div class="space-y-3">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Shared automatically</p>
        <p class="text-xs text-slate-400">Files in these categories are visible to the customer as soon as they are uploaded. Everything else stays private until someone ticks "Share with customer" on the job.</p>
        <div class="grid sm:grid-cols-2 gap-2">
          <UiToggle
            v-for="c in SHARE_CATEGORIES"
            :key="c.value"
            :model-value="s.autoShareCategories.includes(c.value)"
            :disabled="!canUpdate"
            :label="c.label"
            @update:model-value="(v) => toggleShare(c.value, v)"
          />
        </div>
      </div>

      <div class="space-y-3" :class="s.features.quotes || s.features.invoices ? '' : 'opacity-50'">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Quotes and invoices online</p>
        <UiToggle v-model="s.quoteSignature" :disabled="!canUpdate || !s.features.quotes" label="Ask for a signature when approving a quote" description="The customer draws a signature on screen; it is saved on the job with the approval." />
        <UiSelect v-model="s.quoteEmailPdf" label="Quote email attachment" :options="quotePdfOptions" :disabled="!canUpdate" />
        <p class="text-xs text-slate-400">Automatic: the PDF is attached only when the portal is not handling quotes. The PDF is always downloadable in the portal.</p>
        <UiToggle v-model="s.showBankDetails" :disabled="!canUpdate || !s.features.invoices" label="Show bank details for transfers" description="Sort code, account number and the invoice number as reference, from Settings → Billing. Off: the customer is asked to call for payment details." />
      </div>

      <div class="space-y-3" :class="s.features.booking ? '' : 'opacity-50'">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Online booking</p>
        <div class="flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <span>Earliest bookable day</span>
          <input v-model.number="s.booking.leadDays" type="number" min="0" max="30" :disabled="!canUpdate || !s.features.booking" :class="[inputClass, 'w-20']" />
          <span>days ahead, up to</span>
          <input v-model.number="s.booking.horizonDays" type="number" min="7" max="120" :disabled="!canUpdate || !s.features.booking" :class="[inputClass, 'w-20']" />
          <span>days ahead</span>
        </div>
        <UiToggle v-model="s.booking.showAvailability" :disabled="!canUpdate || !s.features.booking" label="Show which days have room" description="Days are available when at least one technician has a job's worth of hours free on the planner. Off: customers request dates and you always confirm." />
        <UiToggle v-model="s.booking.onSiteAllowed" :disabled="!canUpdate || !s.features.booking" label="Allow on-site (engineer visits) bookings" />
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1">Services offered online (one per line)</label>
          <textarea :value="s.booking.services.join('\n')" rows="4" :disabled="!canUpdate || !s.features.booking" :class="[inputClass, 'w-full']" @input="s.booking.services = ($event.target as HTMLTextAreaElement).value.split('\n').map((x) => x.trim()).filter(Boolean)" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-500 mb-1">Note shown on the booking page</label>
          <textarea v-model="s.booking.note" rows="2" maxlength="500" :disabled="!canUpdate || !s.features.booking" :class="[inputClass, 'w-full']" placeholder="e.g. Please bring your locking wheel nut key." />
        </div>
      </div>

      <!-- Sprint 33 — vehicles we work on -->
      <div class="space-y-3">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Vehicles we work on</p>
        <p class="text-xs text-slate-500">Body types offered on the vehicle form and when a customer adds a vehicle online. Customers cannot book a vehicle of another type online. The body map drawing follows the type.</p>
        <div class="flex flex-wrap gap-2" data-help="settings-vehicle-types">
          <button v-for="t in BODY_TYPES" :key="t.value" type="button" :disabled="!canUpdate" :class="['px-3 py-1.5 rounded-full text-sm border transition-colors', s.vehicleTypes.includes(t.value) ? 'bg-brand-500 text-brand-contrast border-brand-500' : 'border-slate-200 dark:border-dark-border text-slate-600 dark:text-slate-300']" @click="toggleType(t.value)">{{ t.label }}</button>
        </div>
        <div class="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <span>Default type</span>
          <UiSelect v-model="s.defaultVehicleType" :options="defaultTypeOptions" :disabled="!canUpdate" class="w-44" />
          <span class="text-xs text-slate-400">used for vehicles with no body type and preselected on forms</span>
        </div>
      </div>

      <div class="space-y-3">
        <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Messages</p>
        <div class="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <span>Customers can still message on a collected or cancelled job for</span>
          <input v-model.number="s.messageWindowDays" type="number" min="0" max="365" :disabled="!canUpdate" :class="[inputClass, 'w-20']" />
          <span>days</span>
        </div>
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Status wording <span v-if="changedWording" class="normal-case tracking-normal text-slate-400">· {{ changedWording }} changed</span></p>
          <button v-if="canUpdate && changedWording" type="button" class="text-xs text-slate-500 hover:text-brand-500 inline-flex items-center gap-1" @click="resetWording"><RotateCcw class="w-3 h-3" /> Reset to defaults</button>
        </div>
        <p class="text-xs text-slate-400">What the customer reads for each internal status. Keep it short and friendly.</p>
        <div class="rounded-lg border border-slate-200 dark:border-dark-border divide-y divide-slate-100 dark:divide-dark-border">
          <div v-for="st in STATUSES" :key="st" class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-3 px-3 py-1.5">
            <span class="text-sm text-slate-600 dark:text-slate-300 truncate">{{ jobStatusLabels[st] ?? st }}</span>
            <input v-model="s.statusWording[st]" type="text" maxlength="60" :disabled="!canUpdate" :class="[inputClass, 'w-full']" :placeholder="DEFAULT_PORTAL_SETTINGS.statusWording[st]" />
          </div>
        </div>
      </div>

      <div v-if="canUpdate" class="flex justify-end">
        <UiButton :disabled="saving" @click="save">
          <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
          Save portal settings
        </UiButton>
      </div>
    </div>
  </div>
</template>
