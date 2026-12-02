<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Car, Search, Loader2, ChevronRight, ChevronLeft, MapPin, Wrench, CalendarDays, CheckCircle2, Camera, X } from 'lucide-vue-next'
import PortalLayout from '../PortalLayout.vue'
import VehicleBodyMap from '@/components/Vehicle/VehicleBodyMap.vue'
import { usePortalStore } from '../portal.store'
import { VehicleBodyType, VehicleBodyTypeLabels } from '@/types/generated/enums/vehicle'
import { portalApi, type PortalBookingOptions, type PortalAvailabilityDay, type PortalDamageMark, type CreatePortalBooking } from '../portal.api'
import { portalErrorMessage } from '../portal.client'

/**
 * Sprint 31 — book a job in four steps: vehicle → what's wrong (service, description, body map,
 * photos) → where → when (up to three preferred dates) + PO → review and send.
 */
const router = useRouter()
const portal = usePortalStore()

const loading = ref(true)
const error = ref('')
const options = ref<PortalBookingOptions | null>(null)
const step = ref(1)

// step 1
const vehicleId = ref('')
const addingVehicle = ref(false)
const reg = ref('')
const lookup = ref<{ make: string | null; model: string | null; colour: string | null; year: number | null } | null>(null)
const lookingUp = ref(false)
const lookupError = ref('')
const newVehicle = ref({ make: '', model: '', colour: '', year: '' })
// Sprint 33 — body type of a vehicle being added; hidden when the garage works on one type only
const newBodyType = ref('')
const bodyTypeOptions = computed(() => (options.value?.vehicleTypes ?? []).map((t) => ({ value: t, label: VehicleBodyTypeLabels[t as VehicleBodyType] ?? t })))
const mapClass = computed(() => selectedVehicle.value?.bodyType ?? (addingVehicle.value ? newBodyType.value : '') ?? options.value?.defaultVehicleType ?? 'car')

// step 2
const service = ref('')
const description = ref('')
const marks = ref<PortalDamageMark[]>([])
const photos = ref<{ fileName: string; contentType: string; data: string; preview: string }[]>([])

// step 3
const onSite = ref(false)
const address = ref({ street: '', street2: '', city: '', postcode: '' })

// step 4
const availability = ref<PortalAvailabilityDay[]>([])
const dates = ref<string[]>([])
const poNumber = ref('')

const submitting = ref(false)
const submitError = ref('')
const done = ref<{ id: string; bookingNumber: string } | null>(null)

const selectedVehicle = computed(() => options.value?.vehicles.find((v) => v.id === vehicleId.value) ?? null)
const vehicleLabel = computed(() => selectedVehicle.value ? `${selectedVehicle.value.registration}${selectedVehicle.value.make ? ` · ${selectedVehicle.value.make} ${selectedVehicle.value.model ?? ''}` : ''}` : addingVehicle.value && reg.value ? `${reg.value.toUpperCase()}${newVehicle.value.make ? ` · ${newVehicle.value.make} ${newVehicle.value.model}` : ''}` : '')
const step1Ok = computed(() => (!!vehicleId.value && selectedVehicle.value?.supported !== false) || (addingVehicle.value && reg.value.trim().length >= 2))
const step2Ok = computed(() => !!service.value && description.value.trim().length >= 3)
const step3Ok = computed(() => !onSite.value || (address.value.street.trim() && address.value.city.trim() && address.value.postcode.trim()))
const step4Ok = computed(() => dates.value.length > 0 && (!options.value?.poRequired || poNumber.value.trim().length > 0))
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

// calendar grid from availability (month blocks)
const months = computed(() => {
  const by = new Map<string, PortalAvailabilityDay[]>()
  for (const d of availability.value) { const k = d.date.slice(0, 7); const arr = by.get(k) ?? []; arr.push(d); by.set(k, arr) }
  return [...by.entries()].map(([key, days]) => ({ key, label: new Date(`${key}-01T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), lead: (new Date(`${days[0].date}T12:00:00Z`).getUTCDay() + 6) % 7, days }))
})
function toggleDate(d: PortalAvailabilityDay) {
  if (!d.available && options.value?.showAvailability) return
  const i = dates.value.indexOf(d.date)
  if (i >= 0) dates.value.splice(i, 1)
  else if (dates.value.length < 3) dates.value.push(d.date)
  dates.value.sort()
}

async function doLookup() {
  if (!reg.value.trim()) return
  lookingUp.value = true
  lookupError.value = ''
  try {
    const r = await portalApi.lookupVehicle(reg.value.trim())
    lookup.value = r
    newVehicle.value = { make: r.make ?? '', model: r.model ?? '', colour: r.colour ?? '', year: r.year ? String(r.year) : '' }
  } catch (e: any) {
    lookup.value = null
    lookupError.value = portalErrorMessage(e, 'We could not find that registration — type the details in below.')
  } finally {
    lookingUp.value = false
  }
}

function onPhotos(e: Event) {
  const input = e.target as HTMLInputElement
  for (const file of Array.from(input.files ?? [])) {
    if (photos.value.length >= 3) break
    if (file.size > 2 * 1024 * 1024) { submitError.value = `${file.name} is over 2 MB`; continue }
    const reader = new FileReader()
    reader.onload = () => { photos.value.push({ fileName: file.name, contentType: file.type || 'image/jpeg', data: String(reader.result), preview: String(reader.result) }) }
    reader.readAsDataURL(file)
  }
  input.value = ''
}

async function submit() {
  if (!step4Ok.value || submitting.value) return
  submitting.value = true
  submitError.value = ''
  const body: CreatePortalBooking = {
    service: service.value,
    description: description.value.trim(),
    damageMarks: marks.value,
    workLocation: onSite.value ? 'on_site' : 'workshop',
    siteAddress: onSite.value ? { street: address.value.street.trim(), street2: address.value.street2.trim() || undefined, city: address.value.city.trim(), postcode: address.value.postcode.trim() } : undefined,
    preferredDates: dates.value,
    poNumber: poNumber.value.trim() || undefined,
    photos: photos.value.map((p) => ({ fileName: p.fileName, contentType: p.contentType, data: p.data })),
  }
  if (vehicleId.value) body.vehicleId = vehicleId.value
  else body.newVehicle = { registration: reg.value.trim().toUpperCase(), make: newVehicle.value.make || null, model: newVehicle.value.model || null, colour: newVehicle.value.colour || null, year: newVehicle.value.year ? Number(newVehicle.value.year) : null, bodyType: newBodyType.value || null }
  try {
    const b = await portalApi.createBooking(body)
    done.value = { id: b.id, bookingNumber: b.bookingNumber }
    window.scrollTo({ top: 0 })
  } catch (e: any) {
    submitError.value = portalErrorMessage(e, 'Your booking could not be sent. Please try again or call the workshop.')
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  try {
    options.value = await portalApi.bookingOptions()
    newBodyType.value = options.value?.defaultVehicleType ?? 'car'
    if (options.value.vehicles.length === 1) vehicleId.value = options.value.vehicles[0].id
    if (!options.value.vehicles.length) addingVehicle.value = true
    availability.value = (await portalApi.bookingAvailability()).days
  } catch (e: any) {
    error.value = e?.response?.data?.code === 'PORTAL_FEATURE_OFF' ? 'Online booking is not available for this garage yet — please call them.' : portalErrorMessage(e, 'Could not start a booking right now.')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <PortalLayout title="Book a job" back-to="/portal/home">
    <div class="max-w-2xl space-y-5">
      <div v-if="loading" class="h-40 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" />
      <p v-else-if="error" class="card text-sm text-red-600">{{ error }}</p>

      <div v-else-if="done" class="card text-center py-8">
        <CheckCircle2 class="w-12 h-12 text-emerald-500 mx-auto mb-3" />
        <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">Request sent — {{ done.bookingNumber }}</h2>
        <p class="text-sm text-slate-500 mt-2">{{ options?.workshopName }} will confirm a date or offer another. You'll get an email or text, and you can follow it here.</p>
        <div class="flex justify-center gap-3 mt-5">
          <router-link :to="{ name: 'portal-booking', params: { id: done.id } }" class="px-4 py-2 rounded-lg bg-brand-500 text-brand-contrast text-sm font-semibold">View booking</router-link>
          <router-link :to="{ name: 'portal-home' }" class="px-4 py-2 rounded-lg border border-slate-200 dark:border-dark-border text-sm text-slate-700 dark:text-slate-200">Home</router-link>
        </div>
      </div>

      <template v-else-if="options">
        <!-- Stepper -->
        <ol class="flex items-center gap-1 text-xs">
          <li v-for="(label, i) in ['Vehicle', 'Problem', 'Where', 'When', 'Review']" :key="label" class="flex items-center gap-1">
            <span :class="['w-6 h-6 rounded-full flex items-center justify-center font-bold', step > i + 1 ? 'bg-emerald-500 text-white' : step === i + 1 ? 'bg-brand-500 text-brand-contrast' : 'bg-slate-200 dark:bg-white/10 text-slate-500']">{{ i + 1 }}</span>
            <span :class="step === i + 1 ? 'font-semibold text-slate-800 dark:text-slate-100' : 'text-slate-400'">{{ label }}</span>
            <ChevronRight v-if="i < 4" class="w-3 h-3 text-slate-300 mx-0.5" />
          </li>
        </ol>
        <p v-if="options.note && step === 1" class="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/5 rounded-lg px-3 py-2">{{ options.note }}</p>

        <!-- 1 vehicle -->
        <section v-if="step === 1" class="card space-y-3">
          <h2 class="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"><Car class="w-5 h-5 text-brand-500" /> Which vehicle?</h2>
          <div v-if="options.vehicles.length" class="space-y-2">
            <button v-for="v in options.vehicles" :key="v.id" type="button" :disabled="!v.supported" :class="['w-full text-left rounded-xl border px-4 py-3 flex items-center gap-3 flex-wrap', !v.supported ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-dark-border' : vehicleId === v.id && !addingVehicle ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-900/10' : 'border-slate-200 dark:border-dark-border']" @click="vehicleId = v.id; addingVehicle = false">
              <span class="font-mono font-semibold text-slate-800 dark:text-slate-100">{{ v.registration }}</span>
              <span class="text-sm text-slate-500">{{ [v.make, v.model, v.colour].filter(Boolean).join(' · ') }}</span>
              <span v-if="!v.supported" class="basis-full text-xs text-amber-700">We don't take {{ VehicleBodyTypeLabels[v.bodyType as VehicleBodyType] ?? 'this type of vehicle' }} bookings online — please call us.</span>
            </button>
          </div>
          <button type="button" :class="['w-full text-left rounded-xl border px-4 py-3 text-sm', addingVehicle ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-900/10' : 'border-dashed border-slate-300 dark:border-dark-border text-slate-500']" @click="addingVehicle = true; vehicleId = ''">+ A different vehicle</button>
          <div v-if="addingVehicle" class="space-y-3 pt-1">
            <div class="flex gap-2">
              <input v-model="reg" type="text" placeholder="Registration, e.g. AB12 CDE" class="flex-1 font-mono uppercase text-base rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-300" @keydown.enter.prevent="doLookup" />
              <button type="button" class="px-3 rounded-xl bg-slate-800 text-white inline-flex items-center gap-1.5 text-sm" :disabled="lookingUp" @click="doLookup"><Loader2 v-if="lookingUp" class="w-4 h-4 animate-spin" /><Search v-else class="w-4 h-4" /> Find</button>
            </div>
            <p v-if="lookupError" class="text-xs text-amber-700">{{ lookupError }}</p>
            <div class="grid grid-cols-2 gap-2">
              <input v-model="newVehicle.make" type="text" placeholder="Make" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
              <input v-model="newVehicle.model" type="text" placeholder="Model" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
              <input v-model="newVehicle.colour" type="text" placeholder="Colour" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
              <input v-model="newVehicle.year" type="number" placeholder="Year" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
            </div>
            <div v-if="bodyTypeOptions.length > 1" class="flex flex-wrap gap-2" data-help="portal-book-body-type">
              <button v-for="t in bodyTypeOptions" :key="t.value" type="button" :class="['px-3 py-1.5 rounded-full text-sm border', newBodyType === t.value ? 'bg-brand-500 text-brand-contrast border-brand-500' : 'border-slate-200 dark:border-dark-border text-slate-700 dark:text-slate-200']" @click="newBodyType = t.value">{{ t.label }}</button>
            </div>
          </div>
        </section>

        <!-- 2 problem -->
        <section v-else-if="step === 2" class="card space-y-4">
          <h2 class="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"><Wrench class="w-5 h-5 text-brand-500" /> What do you need?</h2>
          <div class="flex flex-wrap gap-2">
            <button v-for="s in options.services" :key="s" type="button" :class="['px-3 py-1.5 rounded-full text-sm border', service === s ? 'bg-brand-500 text-brand-contrast border-brand-500' : 'border-slate-200 dark:border-dark-border text-slate-700 dark:text-slate-200']" @click="service = s">{{ s }}</button>
          </div>
          <textarea v-model="description" rows="3" maxlength="2000" placeholder="Tell us what's happening — warning lights, noises, when it started…" class="w-full text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-300" />
          <div>
            <p class="text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Any damage? <span class="font-normal text-slate-400">Tap the panel to mark it (optional)</span></p>
            <VehicleBodyMap v-model="marks" :vehicle-class="mapClass" compact />
          </div>
          <div>
            <p class="text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Photos <span class="font-normal text-slate-400">(up to 3, optional)</span></p>
            <div class="flex flex-wrap gap-2">
              <div v-for="(p, i) in photos" :key="i" class="relative w-20 h-20 rounded-lg overflow-hidden bg-slate-100">
                <img :src="p.preview" :alt="p.fileName" class="w-full h-full object-cover" />
                <button type="button" class="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/60 text-white" @click="photos.splice(i, 1)"><X class="w-3 h-3" /></button>
              </div>
              <label v-if="photos.length < 3" class="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 dark:border-dark-border flex flex-col items-center justify-center text-slate-400 cursor-pointer text-xs">
                <Camera class="w-5 h-5 mb-0.5" /> Add
                <input type="file" accept="image/*" capture="environment" multiple class="hidden" @change="onPhotos" />
              </label>
            </div>
          </div>
        </section>

        <!-- 3 where -->
        <section v-else-if="step === 3" class="card space-y-3">
          <h2 class="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"><MapPin class="w-5 h-5 text-brand-500" /> Where?</h2>
          <button type="button" :class="['w-full text-left rounded-xl border px-4 py-3', !onSite ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-900/10' : 'border-slate-200 dark:border-dark-border']" @click="onSite = false"><span class="font-medium text-slate-800 dark:text-slate-100">At the workshop</span><span class="block text-xs text-slate-500">{{ options.workshopName }}</span></button>
          <button v-if="options.onSiteAllowed" type="button" :class="['w-full text-left rounded-xl border px-4 py-3', onSite ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-900/10' : 'border-slate-200 dark:border-dark-border']" @click="onSite = true"><span class="font-medium text-slate-800 dark:text-slate-100">At my address</span><span class="block text-xs text-slate-500">An engineer comes to you</span></button>
          <div v-if="onSite" class="grid gap-2 pt-1">
            <input v-model="address.street" type="text" placeholder="Street address" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
            <input v-model="address.street2" type="text" placeholder="Second line (optional)" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
            <div class="grid grid-cols-2 gap-2">
              <input v-model="address.city" type="text" placeholder="Town / city" class="text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
              <input v-model="address.postcode" type="text" placeholder="Postcode" class="text-sm uppercase rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
            </div>
          </div>
        </section>

        <!-- 4 when -->
        <section v-else-if="step === 4" class="card space-y-3">
          <h2 class="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"><CalendarDays class="w-5 h-5 text-brand-500" /> When suits you?</h2>
          <p class="text-xs text-slate-500">Pick up to three dates. {{ options.showAvailability ? 'Greyed days are closed or full.' : 'The workshop will confirm or offer another.' }}</p>
          <div v-for="m in months" :key="m.key">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">{{ m.label }}</p>
            <div class="grid grid-cols-7 gap-1 text-center text-xs">
              <span v-for="d in ['M', 'T', 'W', 'T', 'F', 'S', 'S']" :key="d" class="text-slate-400">{{ d }}</span>
              <span v-for="n in m.lead" :key="'lead' + n" />
              <button v-for="d in m.days" :key="d.date" type="button" :disabled="!d.available && options.showAvailability" :class="['aspect-square rounded-lg text-sm', dates.includes(d.date) ? 'bg-brand-500 text-brand-contrast font-semibold' : d.available || !options.showAvailability ? 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-brand-50' : 'text-slate-300 dark:text-slate-600']" :title="d.reason" @click="toggleDate(d)">{{ Number(d.date.slice(8, 10)) }}</button>
            </div>
          </div>
          <p v-if="dates.length" class="text-sm text-slate-700 dark:text-slate-200">Chosen: {{ dates.map(day).join(', ') }}</p>
          <div>
            <label class="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Purchase order number <span v-if="options.poRequired" class="text-red-500">*</span><span v-else class="font-normal text-slate-400">(optional)</span></label>
            <input v-model="poNumber" type="text" maxlength="60" class="w-full text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100" />
          </div>
        </section>

        <!-- 5 review -->
        <section v-else class="card space-y-3">
          <h2 class="font-semibold text-slate-800 dark:text-slate-100">Check and send</h2>
          <dl class="text-sm divide-y divide-slate-100 dark:divide-dark-border">
            <div class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Vehicle</dt><dd class="text-slate-800 dark:text-slate-100">{{ vehicleLabel }}</dd></div>
            <div class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Service</dt><dd class="text-slate-800 dark:text-slate-100">{{ service }}</dd></div>
            <div class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Details</dt><dd class="text-slate-800 dark:text-slate-100 whitespace-pre-wrap">{{ description }}</dd></div>
            <div v-if="marks.length" class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Damage</dt><dd class="text-slate-800 dark:text-slate-100">{{ marks.length }} mark{{ marks.length === 1 ? '' : 's' }}</dd></div>
            <div v-if="photos.length" class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Photos</dt><dd class="text-slate-800 dark:text-slate-100">{{ photos.length }}</dd></div>
            <div class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Where</dt><dd class="text-slate-800 dark:text-slate-100">{{ onSite ? `${address.street}, ${address.city} ${address.postcode}` : options.workshopName }}</dd></div>
            <div class="py-2 flex gap-3"><dt class="w-24 text-slate-400">Dates</dt><dd class="text-slate-800 dark:text-slate-100">{{ dates.map(day).join(', ') }}</dd></div>
            <div v-if="poNumber" class="py-2 flex gap-3"><dt class="w-24 text-slate-400">PO</dt><dd class="text-slate-800 dark:text-slate-100">{{ poNumber }}</dd></div>
          </dl>
          <p v-if="submitError" class="text-sm text-red-600">{{ submitError }}</p>
          <button type="button" :disabled="submitting" class="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-brand-contrast font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60" @click="submit"><Loader2 v-if="submitting" class="w-4 h-4 animate-spin" /> Send booking request</button>
        </section>

        <!-- nav -->
        <div v-if="step < 5" class="flex items-center justify-between">
          <button type="button" class="inline-flex items-center gap-1 text-sm text-slate-500 disabled:opacity-40" :disabled="step === 1" @click="step--"><ChevronLeft class="w-4 h-4" /> Back</button>
          <button type="button" class="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-brand-contrast font-semibold inline-flex items-center gap-1 disabled:opacity-50" :disabled="(step === 1 && !step1Ok) || (step === 2 && !step2Ok) || (step === 3 && !step3Ok) || (step === 4 && !step4Ok)" @click="step++">Next <ChevronRight class="w-4 h-4" /></button>
        </div>
        <button v-else type="button" class="inline-flex items-center gap-1 text-sm text-slate-500" @click="step = 4"><ChevronLeft class="w-4 h-4" /> Back</button>
      </template>
    </div>
  </PortalLayout>
</template>
