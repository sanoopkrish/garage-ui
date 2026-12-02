<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { CalendarCheck, Loader2, CheckCircle2, Phone, ChevronRight } from 'lucide-vue-next'
import PortalLayout from '../PortalLayout.vue'
import VehicleBodyMap from '@/components/Vehicle/VehicleBodyMap.vue'
import { usePortalStore } from '../portal.store'
import { portalApi, type PortalBooking } from '../portal.api'
import { portalErrorMessage } from '../portal.client'

/** Sprint 31 — one booking request: status, offered dates to choose from, cancel while open, link to the job. */
const route = useRoute()
const portal = usePortalStore()
const id = String(route.params.id)

const loading = ref(true)
const b = ref<PortalBooking | null>(null)
const error = ref('')
const busy = ref(false)
const picking = ref('')

const day = (iso: string | null) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '')

const headline = (x: PortalBooking) => ({
  new: 'Request received — waiting for the workshop',
  offered: 'The workshop has offered other dates',
  converted: `Booked for ${day(x.acceptedDate)}`,
  declined: 'The workshop could not take this booking',
  cancelled: 'You cancelled this request',
}[x.status])

async function accept(date: string) {
  if (!b.value || busy.value) return
  busy.value = true
  picking.value = date
  error.value = ''
  try { b.value = await portalApi.acceptOffer(b.value.id, date) } catch (e: any) { error.value = portalErrorMessage(e, 'Could not confirm that date.') } finally { busy.value = false; picking.value = '' }
}
async function cancel() {
  if (!b.value || busy.value) return
  if (!confirm('Cancel this booking request?')) return
  busy.value = true
  try { b.value = await portalApi.cancelBooking(b.value.id) } catch (e: any) { error.value = portalErrorMessage(e, 'Could not cancel.') } finally { busy.value = false }
}

onMounted(async () => {
  try { b.value = await portalApi.booking(id) } catch (e: any) { error.value = e?.response?.status === 404 ? 'We could not find that booking on your account.' : portalErrorMessage(e, 'Could not load this booking.') } finally { loading.value = false }
})
</script>

<template>
  <PortalLayout :title="b ? b.bookingNumber : 'Booking'" back-to="/portal/home">
    <div class="max-w-2xl space-y-5">
      <div v-if="loading" class="h-40 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" />
      <p v-else-if="error && !b" class="card text-sm text-red-600">{{ error }}</p>
      <template v-else-if="b">
        <section :class="['card', b.status === 'offered' ? 'border-brand-200 bg-brand-50/40 dark:bg-brand-900/10' : '']">
          <div class="flex items-start gap-3">
            <CalendarCheck :class="['w-6 h-6 flex-shrink-0 mt-0.5', b.status === 'converted' ? 'text-emerald-600' : 'text-brand-500']" />
            <div class="min-w-0">
              <p class="text-xs text-slate-400">{{ b.bookingNumber }}</p>
              <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">{{ headline(b) }}</h2>
              <p class="text-sm text-slate-600 dark:text-slate-300 mt-1">{{ b.service }} · {{ b.vehicle?.registration }}<template v-if="b.vehicle?.make"> · {{ b.vehicle.make }} {{ b.vehicle.model }}</template></p>
              <p v-if="b.status === 'new'" class="text-xs text-slate-500 mt-1">You asked for {{ b.preferredDates.map(day).join(' or ') }}. We'll email or text you when it's confirmed.</p>
              <p v-if="b.declineReason" class="text-sm text-slate-600 dark:text-slate-300 mt-2">"{{ b.declineReason }}"</p>
            </div>
          </div>
          <router-link v-if="b.job" :to="{ name: 'portal-job', params: { id: b.job.id } }" class="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 class="w-4 h-4" /> Job {{ b.job.jobNumber }} — follow progress <ChevronRight class="w-4 h-4 ml-auto" />
          </router-link>
        </section>

        <section v-if="b.status === 'offered'" class="card space-y-3">
          <h3 class="font-semibold text-slate-800 dark:text-slate-100">Choose a date</h3>
          <p v-if="b.offerNote" class="text-sm text-slate-600 dark:text-slate-300">"{{ b.offerNote }}"</p>
          <button v-for="d in b.offeredDates" :key="d" type="button" :disabled="busy" class="w-full flex items-center gap-3 rounded-xl border border-slate-200 dark:border-dark-border px-4 py-3 text-left hover:border-brand-400 disabled:opacity-60" @click="accept(d)">
            <span class="flex-1 text-sm font-medium text-slate-800 dark:text-slate-100">{{ day(d) }}</span>
            <Loader2 v-if="picking === d" class="w-4 h-4 animate-spin text-brand-500" /><span v-else class="text-xs font-semibold text-brand-600">Book this</span>
          </button>
          <p class="text-xs text-slate-400">None of these work? Cancel below and book again, or call the workshop.</p>
        </section>

        <section class="card space-y-2 text-sm">
          <p class="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{{ b.description }}</p>
          <p v-if="b.workLocation === 'on_site' && b.siteAddress" class="text-slate-500">At {{ [b.siteAddress.street, b.siteAddress.city, b.siteAddress.postcode].filter(Boolean).join(', ') }}</p>
          <p v-if="b.poNumber" class="text-slate-500">PO {{ b.poNumber }}</p>
          <div v-if="b.damageMarks.length" class="pt-1">
            <p class="text-xs text-slate-400 mb-1">Damage you marked</p>
            <VehicleBodyMap :model-value="b.damageMarks" :vehicle-class="b.vehicle?.bodyType" readonly compact />
          </div>
        </section>

        <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
        <div class="flex flex-wrap gap-3">
          <button v-if="b.open" type="button" :disabled="busy" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-dark-border text-sm text-slate-600 dark:text-slate-300 hover:border-red-300 hover:text-red-600" @click="cancel">Cancel request</button>
          <a v-if="portal.me?.workshop.phone" :href="`tel:${portal.me.workshop.phone.replace(/\s+/g, '')}`" class="px-4 py-2 rounded-xl border border-slate-200 dark:border-dark-border text-sm text-slate-700 dark:text-slate-200 inline-flex items-center gap-2"><Phone class="w-4 h-4 text-brand-500" /> Call {{ portal.me.workshop.name }}</a>
        </div>
      </template>
    </div>
  </PortalLayout>
</template>
