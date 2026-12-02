<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DefaultLayout from '@/components/Layout/DefaultLayout.vue'
import UiTable from '@/components/Ui/UiTable.vue'
import UiButton from '@/components/Ui/UiButton.vue'
import UiBadge from '@/components/Ui/UiBadge.vue'
import UiSelect from '@/components/Ui/UiSelect.vue'
import GeneralSliderPanel from '@/components/Ui/GeneralSliderPanel.vue'
import VehicleBodyMap from '@/components/Vehicle/VehicleBodyMap.vue'
import { CalendarCheck, Check, CalendarClock, Ban, Loader2, MapPin, Image as ImageIcon, FileText } from 'lucide-vue-next'
import { getBookings, getBooking, acceptBooking, offerBookingDates, declineBooking, type Booking, type BookingDetail } from '@/api/bookings.api'
import { getTechnicians } from '@/api/users.api'
type TechnicianOption = Awaited<ReturnType<typeof getTechnicians>>['items'][number]
import { getViewUrl } from '@/api/files.api'
import { BookingStatus, BookingStatusLabels } from '@/types/generated/enums/booking'
import { WorkLocation } from '@/types/generated/enums/job'
import { usePermissions } from '@/composables/usePermissions'
import { ToastService } from '@/services/toast.service'

/**
 * Sprint 31 — Workshop → Bookings: requests made in the customer portal. Accept a date (creates
 * the job), offer other dates (customer picks one online), or decline with a reason.
 */
const route = useRoute()
const router = useRouter()
const { hasPermission: canUpdate } = usePermissions('menus.workshop.bookings.update')

const loading = ref(true)
const items = ref<Booking[]>([])
const counts = ref<Partial<Record<BookingStatus, number>>>({})
const filter = ref<'open' | BookingStatus | 'all'>('open')
const filterOptions = [
  { value: 'open', label: 'Open (new + dates offered)' },
  ...Object.values(BookingStatus).map((s) => ({ value: s, label: BookingStatusLabels[s] })),
  { value: 'all', label: 'All' },
]

const selected = ref<BookingDetail | null>(null)
const detailLoading = ref(false)
const photoUrls = ref<Record<string, string>>({})
const technicians = ref<TechnicianOption[]>([])

// action forms
const mode = ref<'accept' | 'offer' | 'decline' | null>(null)
const acceptDate = ref('')
const acceptTech = ref('')
const acceptNote = ref('')
const offerDates = ref<string[]>([''])
const offerNote = ref('')
const declineReason = ref('')
const busy = ref(false)

const statusVariant: Record<BookingStatus, string> = {
  [BookingStatus.NEW]: 'open', [BookingStatus.OFFERED]: 'progress', [BookingStatus.CONVERTED]: 'done', [BookingStatus.DECLINED]: 'cancelled', [BookingStatus.CANCELLED]: 'pending',
}
const day = (iso: string | null | undefined) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '')
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const availabilityOf = (date: string) => selected.value?.availability.find((a) => a.date === date)

async function load() {
  loading.value = true
  try {
    const res = await getBookings(filter.value)
    items.value = res.items
    counts.value = res.counts
  } catch {
    ToastService.error('Failed to load bookings')
  } finally {
    loading.value = false
  }
}

async function open(id: string) {
  detailLoading.value = true
  mode.value = null
  try {
    selected.value = await getBooking(id)
    acceptDate.value = selected.value.preferredDates[0] ?? ''
    acceptTech.value = ''
    acceptNote.value = ''
    offerDates.value = ['']
    offerNote.value = ''
    declineReason.value = ''
    for (const p of selected.value.photos) {
      if (!photoUrls.value[p.id]) getViewUrl(p.s3Key, p.contentType).then((u) => { photoUrls.value[p.id] = u }).catch(() => undefined)
    }
    if (!technicians.value.length) technicians.value = (await getTechnicians({ pageSize: 100 }).catch(() => ({ items: [] as TechnicianOption[], total: 0 }))).items
  } catch {
    ToastService.error('Failed to load the booking')
  } finally {
    detailLoading.value = false
  }
}

const apiMessage = (e: any, fallback: string) => { const m = e?.response?.data?.message; return Array.isArray(m) ? m.join('; ') : m ?? fallback }

async function doAccept() {
  if (!selected.value || !acceptDate.value) return
  busy.value = true
  try {
    selected.value = await acceptBooking(selected.value.id, { date: acceptDate.value, technicianId: acceptTech.value || undefined, note: acceptNote.value.trim() || undefined })
    ToastService.success(`Booked as ${selected.value.job?.jobNumber} — the customer has been told`)
    mode.value = null
    await load()
  } catch (e: any) {
    ToastService.error(apiMessage(e, 'Could not accept the booking'))
  } finally {
    busy.value = false
  }
}
async function doOffer() {
  if (!selected.value) return
  const dates = offerDates.value.map((d) => d.trim()).filter(Boolean)
  if (!dates.length) { ToastService.warning('Add at least one date'); return }
  busy.value = true
  try {
    selected.value = await offerBookingDates(selected.value.id, { dates, note: offerNote.value.trim() || undefined })
    ToastService.success('Dates offered — the customer can pick one in the portal')
    mode.value = null
    await load()
  } catch (e: any) {
    ToastService.error(apiMessage(e, 'Could not offer dates'))
  } finally {
    busy.value = false
  }
}
async function doDecline() {
  if (!selected.value || !declineReason.value.trim()) return
  busy.value = true
  try {
    selected.value = await declineBooking(selected.value.id, declineReason.value.trim())
    ToastService.success('Booking declined — the customer has been told')
    mode.value = null
    await load()
  } catch (e: any) {
    ToastService.error(apiMessage(e, 'Could not decline the booking'))
  } finally {
    busy.value = false
  }
}

const techOptions = computed(() => [{ value: '', label: 'No technician yet' }, ...technicians.value.map((t: any) => ({ value: String(t.id), label: t.name ?? [t.firstName, t.lastName].filter(Boolean).join(' ') ?? t.email }))])

watch(filter, load)
onMounted(async () => {
  await load()
  const openId = route.query.open as string | undefined
  if (openId) { await open(openId); router.replace({ query: {} }) }
})
</script>

<template>
  <DefaultLayout>
    <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
      <div>
        <h1 class="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2"><CalendarCheck class="w-6 h-6 text-brand-500" /> Bookings</h1>
        <p class="text-sm text-slate-500 mt-0.5">Requests from the customer portal. Accept a date to create the job, offer other dates, or decline.</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="counts.new" class="px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">{{ counts.new }} new</span>
        <UiSelect v-model="filter" :options="filterOptions" />
      </div>
    </div>

    <UiTable :headers="['Booking', 'Received', 'Customer', 'Vehicle', 'Service', 'Preferred dates', 'Status', '']">
      <template v-if="loading && !items.length">
        <tr v-for="n in 4" :key="n" class="animate-pulse"><td v-for="c in 8" :key="c" class="px-4 py-3.5"><div class="h-3.5 w-24 bg-slate-200 dark:bg-white/10 rounded" /></td></tr>
      </template>
      <template v-else-if="!items.length">
        <tr><td colspan="8" class="px-4 py-10 text-center text-sm text-slate-400">No bookings here. New requests arrive when customers book in the portal.</td></tr>
      </template>
      <tr v-else v-for="b in items" :key="b.id" class="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer" @click="open(b.id)">
        <td class="px-4 py-3.5 whitespace-nowrap font-semibold text-brand-600">{{ b.bookingNumber }}</td>
        <td class="px-4 py-3.5 whitespace-nowrap text-sm text-slate-500">{{ when(b.createdAt) }}</td>
        <td class="px-4 py-3.5 text-sm text-slate-700 dark:text-slate-200">{{ b.customer?.name }}<span v-if="b.contact && b.contact.name !== b.customer?.name" class="block text-xs text-slate-400">{{ b.contact.name }}</span></td>
        <td class="px-4 py-3.5 text-sm"><span class="font-mono font-semibold text-slate-700 dark:text-slate-200">{{ b.vehicle?.registration }}</span><span v-if="b.vehicle?.make" class="block text-xs text-slate-400">{{ b.vehicle.make }} {{ b.vehicle.model }}</span></td>
        <td class="px-4 py-3.5 text-sm text-slate-700 dark:text-slate-200">{{ b.service }}<span v-if="b.workLocation === WorkLocation.ON_SITE" class="ml-1 text-xs text-slate-400 inline-flex items-center gap-0.5"><MapPin class="w-3 h-3" /> on site</span></td>
        <td class="px-4 py-3.5 text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap">{{ (b.status === BookingStatus.CONVERTED && b.acceptedDate ? [b.acceptedDate] : b.preferredDates).map(day).join(', ') }}</td>
        <td class="px-4 py-3.5 whitespace-nowrap"><UiBadge :variant="(statusVariant[b.status] as any)" dot>{{ BookingStatusLabels[b.status] }}</UiBadge><router-link v-if="b.job" :to="`/jobs/${b.job.id}`" class="ml-2 text-xs text-brand-500 hover:underline" @click.stop>{{ b.job.jobNumber }}</router-link></td>
        <td class="px-4 py-3.5 text-right text-xs text-slate-400">{{ b.damageMarks.length ? `${b.damageMarks.length} mark${b.damageMarks.length === 1 ? '' : 's'}` : '' }}</td>
      </tr>
    </UiTable>

    <GeneralSliderPanel :model-value="!!selected" :title="selected ? `Booking ${selected.bookingNumber}` : 'Booking'" size="xl" @update:model-value="(v: boolean) => { if (!v) selected = null }">
      <div v-if="detailLoading" class="h-40 animate-pulse bg-slate-100 dark:bg-white/5 rounded-lg" />
      <div v-else-if="selected" class="space-y-5">
        <div class="flex items-center gap-2 flex-wrap">
          <UiBadge :variant="(statusVariant[selected.status] as any)" dot>{{ BookingStatusLabels[selected.status] }}</UiBadge>
          <span class="text-xs text-slate-400">Received {{ when(selected.createdAt) }}</span>
          <router-link v-if="selected.job" :to="`/jobs/${selected.job.id}`" class="text-xs text-brand-500 hover:underline">Open job {{ selected.job.jobNumber }}</router-link>
        </div>

        <div class="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p class="text-xs text-slate-400">Customer</p>
            <p class="text-slate-800 dark:text-slate-100 font-medium">{{ selected.customer?.name }}</p>
            <p class="text-slate-500">{{ selected.contact?.name }}<template v-if="selected.contact?.phone"> · {{ selected.contact.phone }}</template><template v-if="selected.contact?.email"> · {{ selected.contact.email }}</template></p>
            <p v-if="selected.poNumber" class="text-slate-500">PO {{ selected.poNumber }}</p>
            <router-link :to="`/customers/${selected.customerId}`" class="text-xs text-brand-500 hover:underline">Customer record</router-link>
          </div>
          <div>
            <p class="text-xs text-slate-400">Vehicle</p>
            <p class="font-mono font-semibold text-slate-800 dark:text-slate-100">{{ selected.vehicle?.registration }}</p>
            <p class="text-slate-500">{{ [selected.vehicle?.make, selected.vehicle?.model].filter(Boolean).join(' ') }}<span v-if="selected.newVehicle" class="ml-1 text-xs text-amber-600">added at booking</span></p>
          </div>
          <div class="sm:col-span-2">
            <p class="text-xs text-slate-400">{{ selected.service }}<template v-if="selected.workLocation === WorkLocation.ON_SITE"> · on site at {{ [selected.siteAddress?.street, selected.siteAddress?.city, selected.siteAddress?.postcode].filter(Boolean).join(', ') }}</template></p>
            <p class="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{{ selected.description }}</p>
          </div>
        </div>

        <div>
          <p class="text-xs text-slate-400 mb-1">Preferred dates</p>
          <div class="flex flex-wrap gap-2">
            <span v-for="d in selected.preferredDates" :key="d" :class="['px-2.5 py-1 rounded-full text-xs font-medium border', availabilityOf(d)?.available === false ? 'border-red-200 text-red-600 bg-red-50 dark:bg-red-900/20' : 'border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-900/20']">{{ day(d) }}<span v-if="availabilityOf(d)?.available === false"> · {{ availabilityOf(d)?.reason === 'full' ? 'full' : 'closed' }}</span></span>
          </div>
          <p v-if="selected.offeredDates.length" class="text-xs text-slate-500 mt-2">Offered: {{ selected.offeredDates.map(day).join(', ') }}<template v-if="selected.offerNote"> — "{{ selected.offerNote }}"</template></p>
          <p v-if="selected.declineReason" class="text-xs text-red-600 mt-2">Declined: {{ selected.declineReason }}</p>
        </div>

        <div v-if="selected.damageMarks.length">
          <p class="text-xs text-slate-400 mb-1">Damage the customer marked</p>
          <VehicleBodyMap :model-value="selected.damageMarks" :vehicle-class="selected.vehicle?.bodyType" readonly />
        </div>

        <div v-if="selected.photos.length">
          <p class="text-xs text-slate-400 mb-1">Photos</p>
          <div class="grid grid-cols-4 gap-2">
            <a v-for="p in selected.photos" :key="p.id" :href="photoUrls[p.id]" target="_blank" rel="noopener" class="aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-white/5 flex items-center justify-center">
              <img v-if="photoUrls[p.id] && p.contentType.startsWith('image/')" :src="photoUrls[p.id]" :alt="p.fileName" class="w-full h-full object-cover" />
              <FileText v-else-if="photoUrls[p.id]" class="w-6 h-6 text-slate-400" />
              <ImageIcon v-else class="w-6 h-6 text-slate-300" />
            </a>
          </div>
        </div>

        <!-- Actions -->
        <div v-if="canUpdate && selected.open" class="border-t border-slate-100 dark:border-dark-border pt-4 space-y-3">
          <div v-if="!mode" class="flex flex-wrap gap-2">
            <UiButton @click="mode = 'accept'"><Check class="w-4 h-4" /> Accept a date</UiButton>
            <UiButton variant="secondary" @click="mode = 'offer'"><CalendarClock class="w-4 h-4" /> Offer other dates</UiButton>
            <UiButton variant="danger" @click="mode = 'decline'"><Ban class="w-4 h-4" /> Decline</UiButton>
          </div>

          <div v-else-if="mode === 'accept'" class="space-y-3">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-200">Accept and create the job</p>
            <div class="flex flex-wrap gap-2">
              <button v-for="d in selected.preferredDates" :key="d" type="button" :class="['px-3 py-1.5 rounded-lg text-sm border', acceptDate === d ? 'bg-brand-500 text-brand-contrast border-brand-500' : 'border-slate-200 dark:border-dark-border text-slate-700 dark:text-slate-200']" @click="acceptDate = d">{{ day(d) }}</button>
              <input v-model="acceptDate" type="date" class="text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-2 py-1.5 text-slate-700 dark:text-slate-200" />
            </div>
            <UiSelect v-model="acceptTech" label="Technician (plans the day on the Assignments planner)" :options="techOptions" />
            <input v-model="acceptNote" type="text" maxlength="500" placeholder="Note to the customer (optional), e.g. please arrive by 9" class="w-full text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-700 dark:text-slate-200" />
            <div class="flex gap-2">
              <UiButton :disabled="busy || !acceptDate" @click="doAccept"><Loader2 v-if="busy" class="w-4 h-4 animate-spin" /> Confirm booking</UiButton>
              <UiButton variant="secondary" @click="mode = null">Back</UiButton>
            </div>
          </div>

          <div v-else-if="mode === 'offer'" class="space-y-3">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-200">Offer other dates — the customer picks one in the portal</p>
            <div v-for="(d, i) in offerDates" :key="i" class="flex items-center gap-2">
              <input v-model="offerDates[i]" type="date" class="text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-2 py-1.5 text-slate-700 dark:text-slate-200" />
              <button v-if="offerDates.length > 1" type="button" class="text-xs text-slate-400 hover:text-red-500" @click="offerDates.splice(i, 1)">remove</button>
              <button v-if="i === offerDates.length - 1 && offerDates.length < 5" type="button" class="text-xs text-brand-500" @click="offerDates.push('')">+ another</button>
            </div>
            <input v-model="offerNote" type="text" maxlength="500" placeholder="Note to the customer (optional)" class="w-full text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-700 dark:text-slate-200" />
            <div class="flex gap-2">
              <UiButton :disabled="busy" @click="doOffer"><Loader2 v-if="busy" class="w-4 h-4 animate-spin" /> Send offer</UiButton>
              <UiButton variant="secondary" @click="mode = null">Back</UiButton>
            </div>
          </div>

          <div v-else class="space-y-3">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-200">Decline — tell the customer why</p>
            <textarea v-model="declineReason" rows="2" maxlength="500" class="w-full text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-700 dark:text-slate-200" placeholder="e.g. We do not work on this make — try …" />
            <div class="flex gap-2">
              <UiButton variant="danger" :disabled="busy || !declineReason.trim()" @click="doDecline"><Loader2 v-if="busy" class="w-4 h-4 animate-spin" /> Decline booking</UiButton>
              <UiButton variant="secondary" @click="mode = null">Back</UiButton>
            </div>
          </div>
        </div>
      </div>
    </GeneralSliderPanel>
  </DefaultLayout>
</template>
