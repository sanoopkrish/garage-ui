<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Check, X, Download, Loader2, CheckCircle2, Copy, Info } from 'lucide-vue-next'
import PortalLayout from '../PortalLayout.vue'
import SignaturePad from '../components/SignaturePad.vue'
import { usePortalStore } from '../portal.store'
import { portalApi, type PortalQuote } from '../portal.api'
import { portalErrorMessage } from '../portal.client'

/**
 * Sprint 30 — the customer reads a quote, approves or declines each line, explains anything
 * declined, signs on screen and submits. Read-only when the quote is decided, expired, or the
 * contact may not approve for this account.
 */
const route = useRoute()
const portal = usePortalStore()
const quoteId = String(route.params.id)

const loading = ref(true)
const quote = ref<PortalQuote | null>(null)
const error = ref('')
const decisions = ref<Record<string, 'approved' | 'rejected'>>({})
const declineReason = ref('')
const signature = ref('')
const agree = ref(false)
const submitting = ref(false)
const submitError = ref('')
const done = ref(false)

const gbp = (v: number) => `£${Number(v).toFixed(2)}`
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

const anyDeclined = computed(() => Object.values(decisions.value).some((d) => d === 'rejected'))
const anyApproved = computed(() => Object.values(decisions.value).some((d) => d === 'approved'))
const approvedNet = computed(() => (quote.value?.lines ?? []).filter((l) => decisions.value[l.id] === 'approved').reduce((s, l) => s + l.lineTotal, 0))
const approvedGross = computed(() => Math.round(approvedNet.value * (1 + (quote.value?.vatRatePercent ?? 0) / 100) * 100) / 100)
const needsSignature = computed(() => !!quote.value?.signatureRequired && anyApproved.value)
const canSubmit = computed(() =>
  !!quote.value?.canRespond && !submitting.value && agree.value &&
  (!anyDeclined.value || declineReason.value.trim().length > 0) &&
  (!needsSignature.value || !!signature.value))

const statusLabel = computed(() => {
  const q = quote.value
  if (!q) return ''
  if (q.status === 'approved') return 'Approved'
  if (q.status === 'partially_approved') return 'Partly approved'
  if (q.status === 'rejected') return 'Declined'
  if (q.status === 'expired') return 'Expired'
  return 'Waiting for your approval'
})

function setAll(status: 'approved' | 'rejected') {
  for (const l of quote.value?.lines ?? []) decisions.value[l.id] = status
}

async function load() {
  loading.value = true
  try {
    quote.value = await portalApi.quote(quoteId)
    for (const l of quote.value.lines) decisions.value[l.id] = l.lineStatus === 'rejected' ? 'rejected' : 'approved'
  } catch (e: any) {
    error.value = e?.response?.status === 404 ? 'We could not find that quote on your account.' : portalErrorMessage(e, 'Could not load this quote right now.')
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!quote.value || !canSubmit.value) return
  submitting.value = true
  submitError.value = ''
  try {
    quote.value = await portalApi.respondQuote(quote.value.id, {
      lines: quote.value.lines.map((l) => ({ lineId: l.id, status: decisions.value[l.id] })),
      declineReason: anyDeclined.value ? declineReason.value.trim() : undefined,
      signature: needsSignature.value ? signature.value : undefined,
    })
    done.value = true
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e: any) {
    submitError.value = portalErrorMessage(e, 'Your answer could not be saved. Please try again or call the workshop.')
  } finally {
    submitting.value = false
  }
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text) } catch { /* ignore */ }
}

onMounted(load)
</script>

<template>
  <PortalLayout :title="quote ? quote.quoteNumber : 'Quote'" :back-to="quote ? `/portal/jobs/${quote.job.id}` : '/portal/home'">
    <div v-if="loading" class="space-y-3 max-w-2xl">
      <div class="h-28 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" />
      <div class="h-60 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" />
    </div>
    <p v-else-if="error" class="card text-sm text-red-600 max-w-2xl">{{ error }}</p>

    <div v-else-if="quote" class="max-w-2xl space-y-5">
      <div v-if="done" class="card border-emerald-200 bg-emerald-50/60 dark:bg-emerald-900/15 flex items-start gap-3">
        <CheckCircle2 class="w-6 h-6 text-emerald-600 flex-shrink-0 mt-0.5" />
        <div>
          <p class="font-semibold text-slate-800 dark:text-slate-100">Thank you, we have your answer.</p>
          <p class="text-sm text-slate-600 dark:text-slate-300 mt-1">
            <template v-if="quote.status === 'rejected'">You declined this quote. The workshop will be in touch.</template>
            <template v-else>The workshop has been told and will schedule the approved work. You can follow progress on the job page.</template>
          </p>
        </div>
      </div>

      <!-- Header -->
      <section class="card">
        <p class="text-xs text-slate-400">{{ quote.job.jobNumber }} · {{ quote.job.vehicle?.registration }}<template v-if="quote.job.vehicle?.make"> · {{ quote.job.vehicle.make }} {{ quote.job.vehicle.model }}</template></p>
        <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100 mt-0.5">Quote {{ quote.quoteNumber }}</h2>
        <p class="text-sm text-slate-600 dark:text-slate-300">{{ quote.job.description }}</p>
        <div class="flex items-center gap-2 mt-2 flex-wrap">
          <span :class="['px-2 py-0.5 rounded-full text-xs font-semibold', quote.canRespond ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300']">{{ statusLabel }}</span>
          <span v-if="quote.sentAt" class="text-xs text-slate-400">Sent {{ day(quote.sentAt) }}</span>
          <button type="button" class="ml-auto inline-flex items-center gap-1 text-xs text-brand-600 hover:underline" @click="portalApi.openPdf(`/portal/quotes/${quote.id}/pdf`)"><Download class="w-3.5 h-3.5" /> PDF</button>
        </div>
        <p v-if="quote.cannotRespondReason && !done" class="mt-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-300 rounded-lg px-3 py-2 inline-flex items-start gap-2"><Info class="w-4 h-4 mt-0.5 flex-shrink-0" /> {{ quote.cannotRespondReason }}</p>
      </section>

      <!-- Lines -->
      <section class="card">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-200">What's included</h3>
          <div v-if="quote.canRespond && quote.lines.length > 1" class="flex items-center gap-2 text-xs">
            <button type="button" class="text-emerald-700 hover:underline" @click="setAll('approved')">Approve all</button>
            <span class="text-slate-300">·</span>
            <button type="button" class="text-slate-500 hover:underline" @click="setAll('rejected')">Decline all</button>
          </div>
        </div>
        <ul class="divide-y divide-slate-100 dark:divide-dark-border">
          <li v-for="l in quote.lines" :key="l.id" class="py-2.5 flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <p :class="['text-sm', decisions[l.id] === 'rejected' ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100']">{{ l.description }}</p>
              <p class="text-xs text-slate-400">
                <template v-if="l.lineType === 'labour' && l.hours != null">{{ l.hours }} h<template v-if="l.rate != null"> × {{ gbp(l.rate) }}</template></template>
                <template v-else-if="l.quantity > 1 && l.unitPrice != null">{{ l.quantity }} × {{ gbp(l.unitPrice) }}</template>
                <template v-else>{{ l.lineType === 'part' ? 'Part' : 'Labour' }}</template>
                <template v-if="!quote.canRespond && l.lineStatus !== 'pending'"> · {{ l.lineStatus === 'approved' ? 'approved' : 'declined' }}</template>
              </p>
            </div>
            <span :class="['text-sm font-medium tabular-nums', decisions[l.id] === 'rejected' ? 'text-slate-400' : 'text-slate-800 dark:text-slate-100']">{{ gbp(l.lineTotal) }}</span>
            <div v-if="quote.canRespond" class="flex rounded-lg border border-slate-200 dark:border-dark-border overflow-hidden flex-shrink-0">
              <button type="button" :class="['px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1', decisions[l.id] === 'approved' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5']" @click="decisions[l.id] = 'approved'"><Check class="w-3.5 h-3.5" /> Yes</button>
              <button type="button" :class="['px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1', decisions[l.id] === 'rejected' ? 'bg-slate-700 text-white' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5']" @click="decisions[l.id] = 'rejected'"><X class="w-3.5 h-3.5" /> No</button>
            </div>
          </li>
        </ul>
        <dl class="mt-3 pt-3 border-t border-slate-100 dark:border-dark-border text-sm space-y-1">
          <div class="flex justify-between text-slate-500"><dt>Net{{ quote.canRespond && anyDeclined ? ' (approved lines)' : '' }}</dt><dd class="tabular-nums">{{ gbp(quote.canRespond ? approvedNet : quote.netTotal) }}</dd></div>
          <div class="flex justify-between text-slate-500"><dt>VAT {{ quote.vatRatePercent }}%</dt><dd class="tabular-nums">{{ gbp(quote.canRespond ? approvedGross - approvedNet : quote.vatAmount) }}</dd></div>
          <div class="flex justify-between font-semibold text-slate-800 dark:text-slate-100 text-base"><dt>Total</dt><dd class="tabular-nums">{{ gbp(quote.canRespond ? approvedGross : (quote.status === 'partially_approved' ? quote.approvedGross : quote.grossTotal)) }}</dd></div>
        </dl>
        <p v-if="quote.notes" class="mt-3 text-xs text-slate-500 whitespace-pre-wrap">{{ quote.notes }}</p>
        <p v-if="quote.declineReason && !quote.canRespond" class="mt-3 text-sm text-slate-600 dark:text-slate-300"><span class="font-medium">Your note:</span> {{ quote.declineReason }}</p>
      </section>

      <!-- Deposit -->
      <section v-if="quote.deposit && (quote.canRespond || done)" class="card">
        <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-200">Deposit</h3>
        <p class="text-sm text-slate-600 dark:text-slate-300 mt-1">A deposit of <strong>{{ gbp(quote.deposit.amount) }}</strong> ({{ quote.deposit.percent }}%) is needed before work starts on jobs of this size.</p>
        <div v-if="quote.bank" class="mt-2 text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/5 rounded-lg px-3 py-2 space-y-0.5">
          <p v-if="quote.bank.bankName">{{ quote.bank.bankName }}</p>
          <p v-if="quote.bank.sortCode">Sort code <span class="font-mono">{{ quote.bank.sortCode }}</span></p>
          <p v-if="quote.bank.accountNumber">Account <span class="font-mono">{{ quote.bank.accountNumber }}</span></p>
          <p class="inline-flex items-center gap-2">Reference <span class="font-mono font-semibold">{{ quote.bank.reference }}</span><button type="button" class="text-slate-400 hover:text-brand-500" @click="copy(quote.bank.reference)" aria-label="Copy reference"><Copy class="w-3.5 h-3.5" /></button></p>
        </div>
        <p v-else class="mt-2 text-xs text-slate-400">Call the workshop for payment details.</p>
      </section>

      <!-- Decide -->
      <section v-if="quote.canRespond && !done" class="card space-y-4">
        <div v-if="anyDeclined">
          <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Why are you declining{{ anyApproved ? ' these lines' : '' }}?</label>
          <textarea v-model="declineReason" rows="2" maxlength="500" placeholder="e.g. I'll sort the bracket myself" class="w-full text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-300" />
        </div>
        <div v-if="needsSignature">
          <label class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Your signature</label>
          <SignaturePad v-model="signature" />
        </div>
        <label class="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input v-model="agree" type="checkbox" class="mt-0.5 rounded border-slate-300 text-brand-500 focus:ring-brand-400" />
          <span v-if="anyApproved">I agree to the work I have approved above at the prices shown{{ quote.deposit ? ', and to pay the deposit before work starts' : '' }}.</span>
          <span v-else>I confirm I am declining this quote.</span>
        </label>
        <p v-if="submitError" class="text-sm text-red-600">{{ submitError }}</p>
        <button type="button" :disabled="!canSubmit" :class="['w-full py-3 rounded-xl font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50', anyApproved ? 'bg-brand-500 hover:bg-brand-600 text-brand-contrast' : 'bg-slate-700 hover:bg-slate-800 text-white']" @click="submit">
          <Loader2 v-if="submitting" class="w-4 h-4 animate-spin" />
          <template v-if="anyApproved && anyDeclined">Approve {{ gbp(approvedGross) }} and decline the rest</template>
          <template v-else-if="anyApproved">Approve {{ gbp(approvedGross) }}</template>
          <template v-else>Decline this quote</template>
        </button>
        <p class="text-xs text-slate-400 text-center">Questions first? <router-link :to="`/portal/jobs/${quote.job.id}`" class="text-brand-500">Message the workshop</router-link> on the job page.</p>
      </section>
    </div>
  </PortalLayout>
</template>
