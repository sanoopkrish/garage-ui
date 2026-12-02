<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ChevronRight, Receipt, FileText } from 'lucide-vue-next'
import PortalLayout from '../PortalLayout.vue'
import { usePortalStore } from '../portal.store'
import { portalApi, type PortalInvoiceSummary } from '../portal.api'
import { portalErrorMessage } from '../portal.client'

/** Sprint 30 — the customer's invoices: outstanding first, everything else folded away. */
const portal = usePortalStore()
const loading = ref(true)
const items = ref<PortalInvoiceSummary[]>([])
const outstandingTotal = ref(0)
const showPaid = ref(false)
const error = ref('')

const gbp = (v: number) => `£${Number(v).toFixed(2)}`
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const label = (s: string) => ({ paid: 'Paid', part_paid: 'Part paid', unpaid: 'To pay', overdue: 'Overdue' }[s] ?? s)
const tone = (s: string) => s === 'paid' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : s === 'overdue' ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'

onMounted(async () => {
  try {
    const res = await portalApi.invoices('all')
    items.value = res.items
    outstandingTotal.value = res.outstandingTotal
  } catch (e: any) {
    error.value = portalErrorMessage(e, 'Could not load your invoices right now.')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <PortalLayout title="Invoices" back-to="/portal/home">
    <div class="max-w-2xl space-y-5">
      <div v-if="loading" class="space-y-3"><div v-for="i in 2" :key="i" class="h-20 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" /></div>
      <p v-else-if="error" class="card text-sm text-red-600">{{ error }}</p>
      <template v-else>
        <section v-if="items.some((i) => i.balance > 0.005)">
          <div class="flex items-baseline justify-between mb-2">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">To pay</h2>
            <span class="text-sm font-semibold text-slate-800 dark:text-slate-100">{{ gbp(outstandingTotal) }}</span>
          </div>
          <ul class="space-y-2">
            <li v-for="i in items.filter((x) => x.balance > 0.005)" :key="i.id">
              <router-link :to="`/portal/invoices/${i.id}`" class="card block hover:border-brand-300 transition-colors !py-3">
                <div class="flex items-center gap-3">
                  <Receipt class="w-5 h-5 text-brand-500 flex-shrink-0" />
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-slate-800 dark:text-slate-100">{{ i.invoiceNumber }} <span class="font-normal text-slate-500">· {{ i.job?.vehicle?.registration ?? i.job?.jobNumber }}</span></p>
                    <p class="text-xs text-slate-400">{{ day(i.issuedAt) }}<template v-if="i.dueDate"> · due {{ day(i.dueDate) }}</template></p>
                    <div class="flex items-center gap-2 mt-1 flex-wrap">
                      <span :class="['px-2 py-0.5 rounded-full text-[11px] font-semibold', tone(i.paymentStatus)]">{{ label(i.paymentStatus) }}</span>
                      <span v-if="i.paymentClaimedAt" class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300">You said paid</span>
                    </div>
                  </div>
                  <div class="text-right flex-shrink-0">
                    <p class="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">{{ gbp(i.balance) }}</p>
                    <p v-if="i.amountPaid > 0" class="text-[11px] text-slate-400">of {{ gbp(i.grossTotal) }}</p>
                  </div>
                  <ChevronRight class="w-5 h-5 text-slate-300" />
                </div>
              </router-link>
            </li>
          </ul>
        </section>
        <div v-else class="card text-center">
          <Receipt class="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p class="text-sm text-slate-500">Nothing to pay. Thank you.</p>
        </div>

        <section v-if="items.some((i) => i.balance <= 0.005)">
          <button type="button" class="text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600 inline-flex items-center gap-1 mb-2" @click="showPaid = !showPaid">
            Paid ({{ items.filter((i) => i.balance <= 0.005).length }}) <ChevronRight :class="['w-3.5 h-3.5 transition-transform', showPaid ? 'rotate-90' : '']" />
          </button>
          <ul v-if="showPaid" class="card !p-0 divide-y divide-slate-100 dark:divide-dark-border">
            <li v-for="i in items.filter((x) => x.balance <= 0.005)" :key="i.id">
              <router-link :to="`/portal/invoices/${i.id}`" class="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5">
                <FileText class="w-4 h-4 text-slate-400" />
                <span class="text-sm text-slate-700 dark:text-slate-200 flex-1 truncate">{{ i.invoiceNumber }} · {{ i.job?.vehicle?.registration ?? '' }} · {{ day(i.issuedAt) }}</span>
                <span class="text-sm text-slate-500 tabular-nums">{{ gbp(i.grossTotal) }}</span>
                <ChevronRight class="w-4 h-4 text-slate-300" />
              </router-link>
            </li>
          </ul>
        </section>

        <p v-if="portal.isTrade" class="text-xs text-slate-400">
          Trade account: <button type="button" class="text-brand-500 hover:underline" @click="portalApi.openPdf('/portal/statement/pdf')">download your statement</button>, or see every document under <router-link to="/portal/documents" class="text-brand-500">Documents</router-link>.
        </p>
      </template>
    </div>
  </PortalLayout>
</template>
