<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import FieldLayout from '@/components/Layout/FieldLayout.vue'
import UiBadge from '@/components/Ui/UiBadge.vue'
import UiButton from '@/components/Ui/UiButton.vue'
import UiModal from '@/components/Ui/UiModal.vue'
import ReportQrScanner from '@/components/Diagnostics/ReportQrScanner.vue'
import { ToastService } from '@/services/toast.service'
import { Car, ChevronRight, Wrench, MapPin, Navigation, Route, CalendarDays, QrCode, FileText, CheckCircle2 } from 'lucide-vue-next'
import { getJobs, getVisitsForDay, getUpcomingVisits, navigateUrl, analyseReportLink, confirmDiagnosticReport, type Job, type VisitSummary, type InboxAnalysis } from '@/api/jobs.api'
import { JobStatus, VisitStatus, WorkLocation } from '@/types/generated/enums/job'
import { jobStatusLabels, jobStatusBadgeVariant } from '@/utils/jobStatus'

const router = useRouter()
const loading = ref(true)
const jobs = ref<Job[]>([])
const todayVisits = ref<VisitSummary[]>([])
const upcomingVisits = ref<VisitSummary[]>([])
const filter = ref<'active' | 'complete' | 'all'>('active')

// Scan the scanner's report QR first, then say which job it belongs to (shared tablets: nobody signs in on the Autel)
const scanOpen = ref(false)
const scanBusy = ref(false)
const scanStatus = ref<string | null>(null)
const analysis = ref<InboxAnalysis | null>(null)
const pickJobId = ref('')
const attaching = ref(false)
const pickSearch = ref('')

const pickOptions = computed(() => {
  const suggested = new Set((analysis.value?.suggestions ?? []).map((s) => s.jobId))
  const mine = jobs.value.filter((j) => !suggested.has(j.id))
  const q = pickSearch.value.trim().toLowerCase()
  return (q ? mine.filter((j) => `${j.jobNumber} ${j.vehicleRegistration} ${j.description}`.toLowerCase().includes(q)) : mine).slice(0, 20)
})

async function onReportLink(url: string) {
  scanBusy.value = true
  scanStatus.value = 'Fetching the report…'
  try {
    const result = await analyseReportLink(url)
    analysis.value = result
    const best = result.suggestions.find((s) => jobs.value.some((j) => j.id === s.jobId)) ?? result.suggestions[0]
    pickJobId.value = best?.jobId ?? ''
    scanOpen.value = false
  } catch (e: any) {
    scanStatus.value = e.response?.data?.message ?? 'Could not fetch the report from that link'
  } finally {
    scanBusy.value = false
  }
}

async function attachToPicked() {
  if (!analysis.value?.s3Key || !pickJobId.value) return
  attaching.value = true
  try {
    const r = await confirmDiagnosticReport(analysis.value.s3Key, pickJobId.value, analysis.value.faultCodes, {
      summary: analysis.value.summary,
      vin: analysis.value.vehicle?.vin,
      mileage: analysis.value.odometerMiles ?? undefined,
      faultCodeDescriptions: Object.fromEntries((analysis.value.faultCodeDetails ?? []).filter((f) => f.description).map((f) => [f.code, f.description])),
    })
    const bits = [r.duplicate ? 'already attached' : 'report attached', r.faultCodesCreated ? `${r.faultCodesCreated} fault code${r.faultCodesCreated === 1 ? '' : 's'}` : '', r.vinFilled ? 'VIN added' : '', r.mileageRecorded ? 'mileage recorded' : ''].filter(Boolean)
    ToastService.success(bits.join(' · '))
    const jobId = pickJobId.value
    analysis.value = null
    router.push(`/field/jobs/${jobId}`)
  } catch (e: any) {
    ToastService.error(e.response?.data?.message ?? 'Could not attach the report')
  } finally {
    attaching.value = false
  }
}

const ACTIVE_STATUSES: JobStatus[] = [
  JobStatus.BOOKED, JobStatus.CHECKED_IN, JobStatus.DIAGNOSIS, JobStatus.QUOTED,
  JobStatus.AWAITING_AUTHORISATION, JobStatus.APPROVED, JobStatus.PARTS_ORDERED,
  JobStatus.IN_REPAIR, JobStatus.QUALITY_CHECK,
]

const todayIso = new Date().toISOString().slice(0, 10)

/** Sprint 26 — Today = jobs with a visit planned today; Upcoming = visits after today; Open = the rest */
const todayJobIds = computed(() => new Set(todayVisits.value.map((v) => v.jobId)))
const upcomingByJob = computed(() => {
  const map = new Map<string, VisitSummary>()
  for (const v of upcomingVisits.value) if (!map.has(v.jobId)) map.set(v.jobId, v)
  return map
})

const filtered = computed(() => {
  if (filter.value === 'all') return jobs.value
  if (filter.value === 'complete') {
    return jobs.value.filter((j) => [JobStatus.COMPLETE, JobStatus.COLLECTED].includes(j.status))
  }
  return jobs.value.filter((j) => ACTIVE_STATUSES.includes(j.status))
})

const todayJobs = computed(() => filter.value === 'active' ? filtered.value.filter((j) => todayJobIds.value.has(j.id)) : [])
const upcomingJobs = computed(() => filter.value === 'active' ? filtered.value.filter((j) => !todayJobIds.value.has(j.id) && upcomingByJob.value.has(j.id)) : [])
const otherJobs = computed(() => filter.value === 'active' ? filtered.value.filter((j) => !todayJobIds.value.has(j.id) && !upcomingByJob.value.has(j.id)) : filtered.value)

const hasOnSiteToday = computed(() => todayVisits.value.some((v) => v.workLocation === WorkLocation.ON_SITE))

function visitToday(job: Job): VisitSummary | undefined {
  return todayVisits.value.find((v) => v.jobId === job.id)
}

function formatDay(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

async function load() {
  loading.value = true
  try {
    // Backend row scoping already limits this to the engineer's assigned jobs
    const [{ items }, today, upcoming] = await Promise.all([
      getJobs({ page: 1, pageSize: 100 }),
      getVisitsForDay(todayIso).catch(() => [] as VisitSummary[]),
      getUpcomingVisits(todayIso).catch(() => [] as VisitSummary[]),
    ])
    jobs.value = items
    todayVisits.value = today
    upcomingVisits.value = upcoming
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <FieldLayout title="My Jobs">
    <!-- Filter chips -->
    <div class="flex gap-2 mb-4">
      <button
        v-for="f in [
          { key: 'active', label: 'Active' },
          { key: 'complete', label: 'Completed' },
          { key: 'all', label: 'All' },
        ]"
        :key="f.key"
        @click="filter = f.key as typeof filter"
        :class="[
          'px-4 py-1.5 rounded-full text-sm font-medium transition-colors',
          filter === f.key
            ? 'bg-brand-500 text-white'
            : 'bg-white dark:bg-dark-surface text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-dark-border',
        ]"
      >
        {{ f.label }}
      </button>
    </div>

    <!-- Scan the scanner's report QR: fetch, read and attach without touching the shared tablet -->
    <button
      type="button"
      class="card !p-4 mb-4 w-full flex items-center gap-3 text-left active:scale-[0.99] transition-transform border border-brand-200 dark:border-brand-500/30"
      data-help="field-scan-report"
      @click="scanStatus = null; scanOpen = true"
    >
      <QrCode class="w-6 h-6 flex-shrink-0 text-brand-500" />
      <div class="flex-1">
        <p class="font-semibold text-slate-800 dark:text-white">Scan report QR</p>
        <p class="text-xs text-slate-500 dark:text-slate-400">Point at the QR on the scanner — the report is fetched, read and attached to the job</p>
      </div>
      <ChevronRight class="w-5 h-5 text-slate-300" />
    </button>
    <ReportQrScanner :open="scanOpen" :busy="scanBusy" :status="scanStatus" @close="scanOpen = false" @link="onReportLink" />

    <UiModal :open="!!analysis" title="Which job is this report for?" @close="analysis = null">
      <div v-if="analysis" class="space-y-3">
        <div class="rounded-lg bg-slate-50 dark:bg-white/5 p-3 text-sm">
          <p class="font-medium text-slate-800 dark:text-white flex items-center gap-2"><FileText class="w-4 h-4 text-brand-500" /> {{ analysis.fileName }}</p>
          <p class="text-xs text-slate-500 mt-1">
            <span v-if="analysis.vehicle?.vin">VIN {{ analysis.vehicle.vin }}</span>
            <span v-if="analysis.registrations.length"> · {{ analysis.registrations.join(', ') }}</span>
            <span v-if="analysis.odometerMiles"> · {{ analysis.odometerMiles.toLocaleString() }} miles</span>
            <span v-if="analysis.faultCodes.length"> · {{ analysis.faultCodes.length }} fault code(s)</span>
            <span v-else> · no fault codes</span>
          </p>
        </div>
        <div v-if="analysis.suggestions.length">
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">Matches this vehicle</p>
          <button v-for="s in analysis.suggestions" :key="s.jobId" type="button" class="w-full text-left rounded-lg border px-3 py-2 mb-1.5 flex items-center gap-2" :class="pickJobId === s.jobId ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 dark:border-dark-border'" @click="pickJobId = s.jobId">
            <CheckCircle2 class="w-4 h-4 flex-shrink-0" :class="pickJobId === s.jobId ? 'text-brand-500' : 'text-slate-300'" />
            <span class="flex-1 min-w-0"><span class="font-medium text-slate-800 dark:text-white">{{ s.jobNumber }}</span> <span class="text-slate-500">{{ s.registration }} · {{ s.description }}</span></span>
            <span class="text-[10px] uppercase text-slate-400">{{ s.matchedBy === 'vin' ? 'VIN' : 'plate' }}</span>
          </button>
        </div>
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">{{ analysis.suggestions.length ? 'Or another of my jobs' : 'Pick one of my jobs' }}</p>
          <input v-model="pickSearch" type="text" placeholder="Job number, registration or description" class="w-full text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 mb-1.5" />
          <div class="max-h-48 overflow-y-auto space-y-1.5">
            <button v-for="j in pickOptions" :key="j.id" type="button" class="w-full text-left rounded-lg border px-3 py-2 flex items-center gap-2" :class="pickJobId === j.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 dark:border-dark-border'" @click="pickJobId = j.id">
              <CheckCircle2 class="w-4 h-4 flex-shrink-0" :class="pickJobId === j.id ? 'text-brand-500' : 'text-slate-300'" />
              <span class="flex-1 min-w-0 truncate"><span class="font-medium text-slate-800 dark:text-white">{{ j.jobNumber }}</span> <span class="text-slate-500">{{ j.vehicleRegistration }} · {{ j.description }}</span></span>
            </button>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-1">
          <UiButton variant="secondary" :disabled="attaching" @click="analysis = null">Cancel</UiButton>
          <UiButton :loading="attaching" :disabled="!pickJobId" @click="attachToPicked"><FileText class="w-4 h-4" /> Attach to job</UiButton>
        </div>
      </div>
    </UiModal>

    <!-- Loading skeleton -->
    <div v-if="loading" class="space-y-3">
      <div v-for="i in 3" :key="i" class="card !p-4 animate-pulse">
        <div class="h-4 bg-slate-200 dark:bg-white/10 rounded w-1/3 mb-3"></div>
        <div class="h-3 bg-slate-200 dark:bg-white/10 rounded w-2/3"></div>
      </div>
    </div>

    <template v-else-if="filtered.length">
      <!-- Sprint 26 — Today's route shortcut -->
      <button
        v-if="filter === 'active' && hasOnSiteToday"
        @click="router.push('/field/route')"
        class="card !p-4 mb-4 w-full flex items-center gap-3 bg-brand-500 text-white active:scale-[0.99] transition-transform"
      >
        <Route class="w-6 h-6 flex-shrink-0" />
        <div class="flex-1 text-left">
          <p class="font-semibold">Today's route</p>
          <p class="text-xs text-white/80">{{ todayVisits.filter((v) => v.workLocation === WorkLocation.ON_SITE).length }} on-site stop(s), in order, with directions</p>
        </div>
        <ChevronRight class="w-5 h-5" />
      </button>

      <template v-for="section in [
        { key: 'today', label: 'Today', items: todayJobs },
        { key: 'upcoming', label: 'Upcoming', items: upcomingJobs },
        { key: 'other', label: filter === 'active' ? 'Open' : '', items: otherJobs },
      ]" :key="section.key">
        <div v-if="section.items.length" class="mb-5">
          <p v-if="section.label" class="text-xs uppercase tracking-wide text-slate-400 mb-2 px-1 flex items-center gap-1.5">
            <CalendarDays v-if="section.key !== 'other'" class="w-3.5 h-3.5" /> {{ section.label }}
          </p>
          <div class="space-y-3">
            <button
              v-for="job in section.items"
              :key="job.id"
              @click="router.push(`/field/jobs/${job.id}`)"
              class="card !p-4 w-full text-left active:scale-[0.99] transition-transform"
            >
              <div class="flex items-center justify-between mb-2">
                <span class="font-semibold text-slate-800 dark:text-white flex items-center gap-2">
                  {{ job.jobNumber }}
                  <span
                    v-if="job.workLocation === WorkLocation.ON_SITE"
                    class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300"
                  ><MapPin class="w-3 h-3" /> On-site</span>
                </span>
                <UiBadge :variant="(jobStatusBadgeVariant[job.status] as any)">{{ jobStatusLabels[job.status] }}</UiBadge>
              </div>
              <div class="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 mb-1">
                <Car class="w-4 h-4 flex-shrink-0 text-slate-400" />
                <span class="font-medium">{{ job.vehicleRegistration }}</span>
                <span class="text-slate-400 truncate">{{ job.vehicleLabel }}</span>
              </div>
              <div class="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Wrench class="w-4 h-4 flex-shrink-0 text-slate-400" />
                <span class="truncate">{{ job.description }}</span>
                <ChevronRight class="w-4 h-4 ml-auto flex-shrink-0 text-slate-300" />
              </div>
              <!-- Sprint 26 — site line: postcode, status today / next date, Navigate -->
              <div v-if="job.workLocation === WorkLocation.ON_SITE || section.key !== 'other'" class="flex items-center gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-dark-border text-xs text-slate-500 dark:text-slate-400">
                <span v-if="job.siteAddress?.postcode" class="font-mono font-semibold">{{ job.siteAddress.postcode }}</span>
                <span v-if="section.key === 'today' && visitToday(job)?.status === VisitStatus.DONE" class="text-emerald-600 font-medium">done today</span>
                <span v-else-if="section.key === 'today' && visitToday(job)?.status === VisitStatus.IN_PROGRESS" class="text-sky-600 font-medium">on site</span>
                <span v-else-if="section.key === 'upcoming' && upcomingByJob.get(job.id)">{{ formatDay(upcomingByJob.get(job.id)!.visitDate) }}</span>
                <a
                  v-if="job.workLocation === WorkLocation.ON_SITE && navigateUrl(job.siteAddress, { lat: job.siteLat, lng: job.siteLng })"
                  :href="navigateUrl(job.siteAddress, { lat: job.siteLat, lng: job.siteLng }) ?? '#'"
                  target="_blank"
                  rel="noopener"
                  @click.stop
                  class="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-500 text-white font-medium"
                ><Navigation class="w-3.5 h-3.5" /> Navigate</a>
              </div>
            </button>
          </div>
        </div>
      </template>
    </template>

    <!-- Empty state -->
    <div v-else class="card text-center py-12">
      <Wrench class="w-10 h-10 mx-auto text-slate-300 mb-3" />
      <p class="text-slate-500 dark:text-slate-400">No {{ filter === 'all' ? '' : filter }} jobs assigned to you</p>
    </div>
  </FieldLayout>
</template>
