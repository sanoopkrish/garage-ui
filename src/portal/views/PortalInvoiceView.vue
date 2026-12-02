<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Download, Copy, Loader2, CheckCircle2, FileText, Landmark, Phone } from 'lucide-vue-next'
import PortalLayout from '../PortalLayout.vue'
import { usePortalStore } from '../portal.store'
import { portalApi, type PortalInvoice } from '../portal.api'
import { portalErrorMessage } from '../portal.client'

/** Sprint 30 — one invoice: lines, what has been paid, how to pay by bank transfer, "I've paid this". */
const route = useRoute()
const portal = usePortalStore()
const invoiceId = String(route.params.id)

const loading = ref(true)
const inv = ref<PortalInvoice | null>(null)
const error = ref('')
const claimOpen = ref(false)
const claimNote = ref('')
const claiming = ref(false)
const claimError = ref('')
const copied = ref('')

const gbp = (v: number) => `£${Number(v).toFixed(2)}`
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const methodLabel = (m: string) => ({ card: 'Card', bank_transfer: 'Bank transfer', cash: 'Cash', deposit_applied: 'Deposit' }[m] ?? m)

async function copy(text: string, key: string) {
  try { await navigator.clipboard.writeText(text); copied.value = key; setTimeout(() => { copied.value = '' }, 1500) } catch { /* ignore */ }
}

async function openFile(id: string) {
  try {
    const { url } = await portalApi.attachmentUrl(id)
    window.open(url, '_blank', 'noopener')
  } catch (e: any) {
    error.value = portalErrorMessage(e, 'That file is not available right now.')
  }
}

async function claim() {
  if (!inv.value || claiming.value) return
  claiming.value = true
  claimError.value = ''
  try {
    inv.value = await portalApi.claimPaid(inv.value.id, claimNote.value.trim() || undefined)
    claimOpen.value = false
  } catch (e: any) {
    claimError.value = portalErrorMessage(e, 'Could not send that. Please try again.')
  } finally {
    claiming.value = false
  }
}

onMounted(async () => {
  try {
    inv.value = await portalApi.invoice(invoiceId)
  } catch (e: any) {
    error.value = e?.response?.status === 404 ? 'We could not find that invoice on your account.' : portalErrorMessage(e, 'Could not load this invoice right now.')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <PortalLayout :title="inv ? inv.invoiceNumber : 'Invoice'" back-to="/portal/invoices">
    <div v-if="loading" class="space-y-3 max-w-2xl"><div class="h-32 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" /><div class="h-48 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" /></div>
    <p v-else-if="error && !inv" class="card text-sm text-red-600 max-w-2xl">{{ error }}</p>

    <div v-else-if="inv" class="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 lg:items-start space-y-5 lg:space-y-0 max-w-4xl">
     <div class="space-y-5 min-w-0">
      <section class="card">
        <p class="text-xs text-slate-400"><template v-if="inv.job">{{ inv.job.jobNumber }} · {{ inv.job.vehicle?.registration }}</template></p>
        <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100 mt-0.5">Invoice {{ inv.invoiceNumber }}</h2>
        <p v-if="inv.job" class="text-sm text-slate-600 dark:text-slate-300">{{ inv.job.description }}</p>
        <div class="flex items-center gap-2 mt-2 flex-wrap text-xs text-slate-400">
          <span>Issued {{ day(inv.issuedAt) }}</span><span v-if="inv.dueDate">· Due {{ day(inv.dueDate) }}</span>
          <button type="button" class="ml-auto inline-flex items-center gap-1 text-brand-600 hover:underline" @click="portalApi.openPdf(`/portal/invoices/${inv.id}/pdf`)"><Download class="w-3.5 h-3.5" /> PDF</button>
        </div>
        <ul class="mt-4 divide-y divide-slate-100 dark:divide-dark-border">
          <li v-for="l in inv.lines" :key="l.id" class="py-2 flex items-start gap-3 text-sm">
            <div class="min-w-0 flex-1">
              <p class="text-slate-800 dark:text-slate-100">{{ l.description }}</p>
              <p v-if="l.quantity !== 1" class="text-xs text-slate-400">{{ l.quantity }} × {{ gbp(l.unitPrice) }}</p>
            </div>
            <span class="tabular-nums text-slate-700 dark:text-slate-200">{{ gbp(l.lineTotal) }}</span>
          </li>
        </ul>
        <dl class="mt-3 pt-3 border-t border-slate-100 dark:border-dark-border text-sm space-y-1">
          <div class="flex justify-between text-slate-500"><dt>Net</dt><dd class="tabular-nums">{{ gbp(inv.netTotal) }}</dd></div>
          <div class="flex justify-between text-slate-500"><dt>VAT {{ inv.vatRatePercent }}%</dt><dd class="tabular-nums">{{ gbp(inv.vatAmount) }}</dd></div>
          <div class="flex justify-between font-semibold text-slate-800 dark:text-slate-100"><dt>Total</dt><dd class="tabular-nums">{{ gbp(inv.grossTotal) }}</dd></div>
          <div v-if="inv.creditsAllocated > 0" class="flex justify-between text-emerald-700"><dt>Credit applied</dt><dd class="tabular-nums">−{{ gbp(inv.creditsAllocated) }}</dd></div>
          <div v-if="inv.amountPaid > 0" class="flex justify-between text-emerald-700"><dt>Paid</dt><dd class="tabular-nums">−{{ gbp(inv.amountPaid) }}</dd></div>
          <div class="flex justify-between font-bold text-base text-slate-800 dark:text-slate-100 pt-1"><dt>{{ inv.balance > 0.005 ? 'To pay' : 'Balance' }}</dt><dd class="tabular-nums">{{ gbp(inv.balance) }}</dd></div>
        </dl>
        <p v-if="inv.notes" class="mt-3 text-xs text-slate-500 whitespace-pre-wrap">{{ inv.notes }}</p>
      </section>

      <section v-if="inv.payments.length || inv.creditNotes.length" class="card">
        <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Payments and credits</h3>
        <ul class="text-sm divide-y divide-slate-100 dark:divide-dark-border">
          <li v-for="p in inv.payments" :key="p.id" class="py-2 flex justify-between gap-3"><span class="text-slate-600 dark:text-slate-300">{{ methodLabel(p.method) }} · {{ day(p.receivedAt) }}<template v-if="p.reference"> · {{ p.reference }}</template></span><span class="tabular-nums text-emerald-700">{{ gbp(p.amount) }}</span></li>
          <li v-for="c in inv.creditNotes" :key="c.id" class="py-2 flex justify-between gap-3"><button type="button" class="text-left text-slate-600 dark:text-slate-300 hover:text-brand-500" @click="portalApi.openPdf(`/portal/credit-notes/${c.id}/pdf`)">Credit note {{ c.creditNoteNumber }}{{ c.isTradeCredit ? ' (trade credit)' : '' }}</button><span class="tabular-nums text-emerald-700">{{ gbp(c.gross) }}</span></li>
        </ul>
      </section>

      <section v-if="inv.documents.length" class="card">
        <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Certificates and reports</h3>
        <ul class="divide-y divide-slate-100 dark:divide-dark-border">
          <li v-for="d in inv.documents" :key="d.id"><button type="button" class="w-full flex items-center gap-3 py-2 text-left" @click="openFile(d.id)"><FileText class="w-5 h-5 text-brand-500" /><span class="text-sm text-slate-700 dark:text-slate-200 truncate flex-1">{{ d.fileName }}</span><span class="text-xs text-slate-400">{{ day(d.createdAt) }}</span></button></li>
        </ul>
      </section>
     </div>

     <div class="space-y-5 min-w-0 lg:sticky lg:top-20">
      <section v-if="inv.balance > 0.005" class="card">
        <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2"><Landmark class="w-4 h-4 text-brand-500" /> Pay by bank transfer</h3>
        <div v-if="inv.bank" class="mt-2 text-sm text-slate-600 dark:text-slate-300 space-y-1.5">
          <p v-if="inv.bank.bankName" class="text-slate-500">{{ inv.bank.bankName }}</p>
          <p v-if="inv.bank.sortCode" class="flex items-center justify-between gap-2"><span>Sort code</span><span class="font-mono inline-flex items-center gap-1.5">{{ inv.bank.sortCode }} <button type="button" class="text-slate-400 hover:text-brand-500" @click="copy(inv.bank!.sortCode!, 'sc')"><CheckCircle2 v-if="copied === 'sc'" class="w-3.5 h-3.5 text-emerald-600" /><Copy v-else class="w-3.5 h-3.5" /></button></span></p>
          <p v-if="inv.bank.accountNumber" class="flex items-center justify-between gap-2"><span>Account</span><span class="font-mono inline-flex items-center gap-1.5">{{ inv.bank.accountNumber }} <button type="button" class="text-slate-400 hover:text-brand-500" @click="copy(inv.bank!.accountNumber!, 'ac')"><CheckCircle2 v-if="copied === 'ac'" class="w-3.5 h-3.5 text-emerald-600" /><Copy v-else class="w-3.5 h-3.5" /></button></span></p>
          <p class="flex items-center justify-between gap-2"><span>Reference</span><span class="font-mono font-semibold inline-flex items-center gap-1.5">{{ inv.bank.reference }} <button type="button" class="text-slate-400 hover:text-brand-500" @click="copy(inv.bank!.reference, 'ref')"><CheckCircle2 v-if="copied === 'ref'" class="w-3.5 h-3.5 text-emerald-600" /><Copy v-else class="w-3.5 h-3.5" /></button></span></p>
          <p class="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-dark-border font-semibold text-slate-800 dark:text-slate-100"><span>Amount</span><span class="tabular-nums">{{ gbp(inv.balance) }}</span></p>
        </div>
        <p v-else class="mt-2 text-sm text-slate-500">Please call {{ portal.me?.workshop.name ?? 'the workshop' }} for payment details.</p>

        <div class="mt-4 pt-3 border-t border-slate-100 dark:border-dark-border">
          <div v-if="inv.paymentClaimedAt" class="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
            <CheckCircle2 class="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div><p>You told us this was paid on {{ day(inv.paymentClaimedAt) }}. Accounts will check and update it.</p><p v-if="inv.paymentClaimNote" class="text-xs text-slate-400 mt-0.5">"{{ inv.paymentClaimNote }}"</p></div>
          </div>
          <template v-else-if="inv.canClaimPaid">
            <button v-if="!claimOpen" type="button" class="w-full py-2.5 rounded-xl border border-brand-300 text-brand-700 dark:text-brand-300 font-medium hover:bg-brand-50 dark:hover:bg-brand-900/20" @click="claimOpen = true">I've paid this</button>
            <div v-else class="space-y-2">
              <input v-model="claimNote" type="text" maxlength="255" placeholder="Optional note, e.g. paid today from Smith Ltd" class="w-full text-sm rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-300" />
              <p v-if="claimError" class="text-xs text-red-600">{{ claimError }}</p>
              <div class="flex gap-2">
                <button type="button" class="flex-1 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-brand-contrast font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60" :disabled="claiming" @click="claim"><Loader2 v-if="claiming" class="w-4 h-4 animate-spin" /> Confirm</button>
                <button type="button" class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-dark-border text-slate-600 dark:text-slate-300" @click="claimOpen = false">Cancel</button>
              </div>
            </div>
          </template>
        </div>
      </section>
      <section v-else class="card flex items-center gap-3">
        <CheckCircle2 class="w-6 h-6 text-emerald-600" />
        <p class="text-sm text-slate-700 dark:text-slate-200">This invoice is settled. Thank you.</p>
      </section>
      <a v-if="portal.me?.workshop.phone" :href="`tel:${portal.me.workshop.phone.replace(/\s+/g, '')}`" class="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-200 dark:border-dark-border text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-brand-400"><Phone class="w-4 h-4 text-brand-500" /> Call {{ portal.me.workshop.name }}</a>
     </div>
    </div>
  </PortalLayout>
</template>
