<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { FileText, Receipt, FileCheck2, FileBarChart2, FolderOpen, ChevronRight } from 'lucide-vue-next'
import PortalLayout from '../PortalLayout.vue'
import { portalApi, type PortalDocument } from '../portal.api'
import { portalErrorMessage } from '../portal.client'

/** Sprint 30 — everything the customer can download, in one list with filters. */
const loading = ref(true)
const items = ref<PortalDocument[]>([])
const error = ref('')
const filter = ref<'all' | 'invoice' | 'certificate' | 'other'>('all')

const KIND = {
  invoice: { label: 'Invoice', icon: Receipt },
  credit_note: { label: 'Credit note', icon: Receipt },
  statement: { label: 'Statement', icon: FileBarChart2 },
  certificate: { label: 'Certificate', icon: FileCheck2 },
  diagnostic_report: { label: 'Report', icon: FileText },
  document: { label: 'Document', icon: FileText },
} as Record<string, { label: string; icon: any }>

const filtered = computed(() => items.value.filter((d) => filter.value === 'all' ? true : filter.value === 'invoice' ? ['invoice', 'credit_note', 'statement'].includes(d.kind) : filter.value === 'certificate' ? d.kind === 'certificate' : ['diagnostic_report', 'document'].includes(d.kind)))
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

async function open(d: PortalDocument) {
  try {
    if (d.route.endsWith('/url')) {
      const { url } = await portalApi.attachmentUrl(d.id)
      window.open(url, '_blank', 'noopener')
    } else if (d.route.endsWith('/pdf')) {
      await portalApi.openPdf(d.route)
    }
  } catch (e: any) {
    error.value = portalErrorMessage(e, 'That document is not available right now.')
  }
}

onMounted(async () => {
  try {
    items.value = (await portalApi.documents()).items
  } catch (e: any) {
    error.value = portalErrorMessage(e, 'Could not load your documents right now.')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <PortalLayout title="Documents" back-to="/portal/home">
    <div class="max-w-2xl space-y-4">
      <div class="flex gap-2 flex-wrap">
        <button v-for="f in [['all', 'All'], ['invoice', 'Invoices'], ['certificate', 'Certificates'], ['other', 'Reports']] as const" :key="f[0]" type="button" :class="['px-3 py-1.5 rounded-full text-xs font-medium border', filter === f[0] ? 'bg-brand-500 text-brand-contrast border-brand-500' : 'border-slate-200 dark:border-dark-border text-slate-600 dark:text-slate-300']" @click="filter = f[0]">{{ f[1] }}</button>
      </div>
      <div v-if="loading" class="space-y-2"><div v-for="i in 3" :key="i" class="h-14 rounded-xl animate-pulse bg-slate-200/60 dark:bg-white/5" /></div>
      <p v-else-if="error" class="card text-sm text-red-600">{{ error }}</p>
      <div v-else-if="!filtered.length" class="card text-center"><FolderOpen class="w-8 h-8 text-slate-300 mx-auto mb-2" /><p class="text-sm text-slate-500">Nothing here yet.</p></div>
      <ul v-else class="card !p-0 divide-y divide-slate-100 dark:divide-dark-border">
        <li v-for="d in filtered" :key="d.kind + d.id">
          <template v-if="d.route.startsWith('/portal/invoices/')">
            <router-link :to="d.route" class="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5">
              <component :is="KIND[d.kind]?.icon ?? FileText" class="w-5 h-5 text-brand-500 flex-shrink-0" />
              <span class="min-w-0 flex-1"><span class="block text-sm text-slate-800 dark:text-slate-100 truncate">{{ d.title }}</span><span class="block text-xs text-slate-400 truncate">{{ [KIND[d.kind]?.label, d.subtitle, day(d.date)].filter(Boolean).join(' · ') }}</span></span>
              <ChevronRight class="w-4 h-4 text-slate-300" />
            </router-link>
          </template>
          <button v-else type="button" class="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5" @click="open(d)">
            <component :is="KIND[d.kind]?.icon ?? FileText" class="w-5 h-5 text-brand-500 flex-shrink-0" />
            <span class="min-w-0 flex-1"><span class="block text-sm text-slate-800 dark:text-slate-100 truncate">{{ d.title }}</span><span class="block text-xs text-slate-400 truncate">{{ [KIND[d.kind]?.label, d.subtitle, day(d.date)].filter(Boolean).join(' · ') }}</span></span>
            <ChevronRight class="w-4 h-4 text-slate-300" />
          </button>
        </li>
      </ul>
    </div>
  </PortalLayout>
</template>
