<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import UiButton from '@/components/Ui/UiButton.vue'
import UiBadge from '@/components/Ui/UiBadge.vue'
import { Sparkles, Loader2, ClipboardCopy, ChevronDown } from 'lucide-vue-next'
import { getJobInsights, generateJobInsight, type JobInsight } from '@/api/jobs.api'
import { ToastService } from '@/services/toast.service'

/**
 * AI insight on a job: from the newest diagnostic report, or from the job details alone.
 * Draft text for staff — nothing here changes the job. Hidden when the tenant's AI is off
 * (the API answers 403 and the card shows why).
 */
const props = defineProps<{ jobId: string; hasReport?: boolean; compact?: boolean; embedded?: boolean; refreshKey?: number }>()

const insights = ref<JobInsight[]>([])
const loading = ref(true)
const busy = ref<'report' | 'job' | null>(null)
const disabledReason = ref<string | null>(null)
const expanded = ref<Record<string, boolean>>({})

const latest = computed(() => insights.value[0] ?? null)

async function load() {
  loading.value = true
  try {
    insights.value = await getJobInsights(props.jobId)
    if (insights.value[0]) expanded.value[insights.value[0].id] = true
  } catch {
    insights.value = []
  } finally {
    loading.value = false
  }
}

async function generate(source: 'report' | 'job') {
  busy.value = source
  disabledReason.value = null
  try {
    const created = await generateJobInsight(props.jobId, source)
    insights.value = [created, ...insights.value]
    expanded.value = { [created.id]: true }
    ToastService.success(source === 'report' ? 'Insight ready from the report' : 'Insight ready from the job details')
  } catch (e: any) {
    const message = e.response?.data?.message
    if (e.response?.status === 403) disabledReason.value = message ?? 'AI insight is switched off for this workshop'
    else ToastService.error(Array.isArray(message) ? message.join('; ') : (message ?? 'Could not generate the insight'))
  } finally {
    busy.value = null
  }
}

async function copyCustomerText(i: JobInsight) {
  try { await navigator.clipboard.writeText(i.content.customerExplanation); ToastService.success('Copied — paste it into the quote or a message') } catch { ToastService.error('Copy failed') }
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const confidenceVariant: Record<string, string> = { high: 'success', medium: 'warning', low: 'pending' }

watch(() => props.refreshKey, () => load())
onMounted(load)
</script>

<template>
  <div :class="embedded ? '' : compact ? 'card !p-4 mb-4' : 'card'" data-help="job-ai-insight">
    <div :class="['mb-3 gap-2', compact ? 'flex flex-col items-start' : 'flex items-center justify-between']">
      <h3 class="font-semibold text-slate-800 dark:text-white flex items-center gap-2"><Sparkles class="w-5 h-5 text-brand-500" /> AI insight</h3>
      <div class="flex items-center gap-2 flex-wrap">
        <UiButton size="sm" variant="secondary" :disabled="!!busy || !hasReport" :title="hasReport ? 'What the newest report says and what it means for this job' : 'Attach or scan a report first'" @click="generate('report')">
          <Loader2 v-if="busy === 'report'" class="w-3.5 h-3.5 animate-spin" /><Sparkles v-else class="w-3.5 h-3.5" /> From report
        </UiButton>
        <UiButton size="sm" variant="secondary" :disabled="!!busy" title="Likely causes and checks from the complaint, vehicle and history" @click="generate('job')">
          <Loader2 v-if="busy === 'job'" class="w-3.5 h-3.5 animate-spin" /><Sparkles v-else class="w-3.5 h-3.5" /> From job details
        </UiButton>
      </div>
    </div>
    <p v-if="disabledReason" class="text-sm text-amber-700 dark:text-amber-300 mb-2">{{ disabledReason }}</p>
    <div v-if="loading" class="h-12 animate-pulse bg-slate-100 dark:bg-white/5 rounded-lg" />
    <p v-else-if="!insights.length" class="text-sm text-slate-400">No insight yet. It is a draft for you to check — it never changes the job on its own.</p>
    <ul v-else class="space-y-2">
      <li v-for="i in insights" :key="i.id" class="rounded-lg border border-slate-100 dark:border-dark-border">
        <button type="button" class="w-full flex items-center justify-between gap-2 px-3 py-2 text-left" @click="expanded[i.id] = !expanded[i.id]">
          <span class="text-xs text-slate-500">{{ i.source === 'report' ? 'From report' : 'From job details' }} · {{ when(i.createdAt) }}</span>
          <span class="flex items-center gap-2"><UiBadge :variant="(confidenceVariant[i.content.confidence] as any)">{{ i.content.confidence }} confidence</UiBadge><ChevronDown class="w-4 h-4 text-slate-400 transition-transform" :class="expanded[i.id] ? 'rotate-180' : ''" /></span>
        </button>
        <div v-if="expanded[i.id]" class="px-3 pb-3 space-y-2 text-sm">
          <ul class="list-disc pl-5 text-slate-700 dark:text-slate-200 space-y-0.5"><li v-for="(s, k) in i.content.summary" :key="k">{{ s }}</li></ul>
          <p v-if="i.content.relevanceToJob" class="text-slate-600 dark:text-slate-300"><span class="font-medium">For this job:</span> {{ i.content.relevanceToJob }}</p>
          <div v-if="i.content.recommendedChecks.length"><p class="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">Check next</p><ol class="list-decimal pl-5 text-slate-700 dark:text-slate-200 space-y-0.5"><li v-for="(c, k) in i.content.recommendedChecks" :key="k">{{ c }}</li></ol></div>
          <div v-if="i.content.suggestedWork.length"><p class="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-1">Suggested work</p><ul class="list-disc pl-5 text-slate-700 dark:text-slate-200 space-y-0.5"><li v-for="(w, k) in i.content.suggestedWork" :key="k">{{ w }}</li></ul></div>
          <div v-if="i.content.customerExplanation" class="rounded-md bg-slate-50 dark:bg-white/5 p-2.5">
            <div class="flex items-center justify-between mb-1"><p class="text-xs font-semibold uppercase tracking-wide text-slate-400">For the customer</p><button type="button" class="text-xs text-brand-600 hover:underline inline-flex items-center gap-1" @click="copyCustomerText(i)"><ClipboardCopy class="w-3.5 h-3.5" /> Copy</button></div>
            <p class="text-slate-700 dark:text-slate-200">{{ i.content.customerExplanation }}</p>
          </div>
        </div>
      </li>
    </ul>
    <p v-if="!compact && latest" class="text-[11px] text-slate-400 mt-2">Drafted by AI from the report and job records. Check it before quoting or sending anything.</p>
  </div>
</template>
