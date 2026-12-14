<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTenant } from '@/composables/useTenant'
import { useAuthStore } from '@/stores/auth'
import { useProcurementStore } from '@/stores/procurement.store'
import { useBrandingStore } from '@/stores/branding.store'
import {
  CircleQuestionMark,
  LayoutDashboard, Wrench, Users, Car, UserCog,
  CalendarDays, Package, FileText, Settings, ChevronLeft, ChevronRight,
  Gauge, Shield, UsersRound, Database, Building2, ScrollText,
  Mail, Hash, Clock, CalendarCheck, ClipboardCheck, ShoppingCart, ReceiptText, Truck, Boxes, ChartColumn, ScanLine, CalendarRange, Tags,
} from 'lucide-vue-next'

const route = useRoute()
const collapsed = ref(false)
const { isOwnerDomain } = useTenant()
const authStore = useAuthStore()
const procurement = useProcurementStore()
const brand = useBrandingStore()

interface NavItem {
  label: string
  to: string
  icon: unknown
  section: string | null
  /** Platform-admin item: owner domain AND an isAdmin role required (backend enforces AdminRoleGuard) */
  ownerOnly?: boolean
  /** Read-permission key(s) — item shown if the user has ANY of them; admin sees all */
  permissionKey?: string | string[]
  /** Module this item belongs to when it has no permission key — hidden when the owner switches the module off */
  module?: string
  /** Purchasing switch (Settings → Purchasing) that must be on for the item to show */
  feature?: 'purchasing' | 'bills' | 'stock'
}

const nav: NavItem[] = [
  { label: 'Dashboard',    to: '/dashboard',    icon: LayoutDashboard, section: null,       permissionKey: 'menus.dashboard.read' },
  { label: 'Jobs',         to: '/jobs',         icon: Wrench,          section: 'Workshop', permissionKey: 'menus.workshop.jobs.read' },
  { label: 'Schedule',     to: '/schedule',     icon: CalendarDays,    section: 'Workshop', permissionKey: 'menus.workshop.schedule.read' },
  { label: 'Assignments',  to: '/workshop/assignments', icon: CalendarRange, section: 'Workshop', permissionKey: 'menus.workshop.assignments.read' },
  { label: 'Bookings',     to: '/workshop/bookings', icon: CalendarCheck, section: 'Workshop', permissionKey: 'menus.workshop.bookings.read' }, // Sprint 31
  // parts ordered for jobs (the screen formerly called Inventory); shelf stock is Purchasing → Stock
  { label: 'Job Parts',    to: '/inventory',    icon: Package,         section: 'Workshop', permissionKey: 'menus.stock.inventory.read' },
  { label: 'Customers',    to: '/customers',    icon: Users,           section: 'CRM',      permissionKey: 'menus.crm.customers.read' },
  { label: 'Vehicles',     to: '/vehicles',     icon: Car,             section: 'CRM',      permissionKey: 'menus.crm.vehicles.read' },
  { label: 'Technicians',  to: '/technicians',  icon: UserCog,         section: 'Team',     permissionKey: 'menus.team.technicians.read' },
  { label: 'Invoices',     to: '/invoices',     icon: FileText,        section: 'Finance',  permissionKey: 'menus.finance.invoices.read' },
  { label: 'Price List',   to: '/finance/price-list', icon: Tags,      section: 'Finance',  permissionKey: 'menus.finance.priceList.read' },
  // Purchasing (Sprint 23) — hidden when switched off in Settings → Purchasing
  { label: 'Orders',            to: '/procurement/orders',    icon: ShoppingCart, section: 'Purchasing', permissionKey: 'menus.finance.procurement.read', feature: 'purchasing' },
  { label: 'Supplier Invoices', to: '/procurement/bills',     icon: ReceiptText,  section: 'Purchasing', permissionKey: 'menus.finance.procurement.read', feature: 'bills' },
  { label: 'Stock',             to: '/procurement/stock',     icon: Boxes,        section: 'Purchasing', permissionKey: 'menus.finance.procurement.read', feature: 'stock' },
  { label: 'Suppliers',         to: '/procurement/suppliers', icon: Truck,        section: 'Purchasing', permissionKey: 'menus.finance.suppliers.read',   feature: 'purchasing' },
  { label: 'Reports',           to: '/procurement/reports',   icon: ChartColumn,   section: 'Purchasing', permissionKey: 'menus.finance.procurement.read', feature: 'purchasing' },
  // Assets (Sprint 21)
  { label: 'Asset register', to: '/assets', icon: ScanLine, section: 'Assets', permissionKey: 'menus.assets.register.read' },
  // HR (Sprint 18): My Week is self-service — every employee has one, so no permission key
  { label: 'My Week',      to: '/hr/my-week',    icon: CalendarCheck,  section: 'HR', module: 'hr' },
  { label: 'Attendance',   to: '/hr/attendance', icon: Clock,          section: 'HR',       permissionKey: 'menus.hr.attendance.read' },
  { label: 'Timesheets',   to: '/hr/timesheets', icon: ClipboardCheck, section: 'HR',       permissionKey: 'menus.hr.timesheets.read' },
  { label: 'Companies',    to: '/admin/companies',   icon: Building2,  section: 'Admin', ownerOnly: true },
  { label: 'Users',        to: '/admin/users',       icon: UsersRound, section: 'Admin', permissionKey: 'menus.administration.users.read' },
  { label: 'Audit Logs',   to: '/admin/audit-logs',  icon: ScrollText, section: 'Admin', permissionKey: 'menus.administration.auditLogs.read' },
  { label: 'Roles',        to: '/admin/roles',       icon: Shield,     section: 'Admin', permissionKey: 'menus.administration.systemRoles.read' },
  { label: 'Email Templates', to: '/admin/notification-templates', icon: Mail, section: 'Admin', permissionKey: 'menus.administration.settings.notifications.read' },
  { label: 'Numbering',    to: '/admin/numbering',   icon: Hash,       section: 'Admin', permissionKey: 'menus.administration.settings.business.read' },
  { label: 'Master Data',  to: '/admin/master-data', icon: Database,   section: 'Admin', permissionKey: [
    'menus.administration.masterData.departments.read',
    'menus.administration.masterData.jobTitles.read',
    'menus.administration.masterData.employmentTypes.read',
    'menus.administration.masterData.employeeRoles.read',
  ] },
  { label: 'Settings',     to: '/admin/settings',    icon: Settings,   section: 'Admin', permissionKey: [
    'menus.administration.settings.business.read',
    'menus.administration.settings.billing.read',
    'menus.administration.settings.notifications.read',
    'menus.administration.settings.security.read',
    'menus.administration.settings.appearance.read',
    'menus.administration.settings.integrations.read',
    'menus.administration.settings.dashboard.read',
  ] },
  // Sprint 25 — in-app help centre, visible to everyone signed in
  { label: 'Help Centre',  to: '/help',              icon: CircleQuestionMark, section: 'Help' },
]

function hasMenuAccess(item: NavItem): boolean {
  // The owner's module switch comes first, for everyone (items with no permission key included)
  if (item.module && !authStore.moduleEnabled(item.module)) return false
  if (!item.permissionKey) return true
  // can() lets admins through except for modules the owner has switched off for this company
  const keys = Array.isArray(item.permissionKey) ? item.permissionKey : [item.permissionKey]
  return keys.some((key) => authStore.can(key))
}

const grouped = computed(() => {
  const sections: Record<string, NavItem[]> = {}
  for (const item of nav) {
    if (item.ownerOnly && (!isOwnerDomain.value || !authStore.userPermissions?.isAdmin)) continue
    if (!hasMenuAccess(item)) continue
    if (item.feature && !procurement.enabled) continue
    if (item.feature === 'bills' && !procurement.billsEnabled) continue
    if (item.feature === 'stock' && !procurement.stockEnabled) continue
    const key = item.section || 'Main'
    if (!sections[key]) sections[key] = []
    sections[key].push(item)
  }
  return sections
})

const isActive = (to: string) => route.path.startsWith(to)

// Keep the highlighted item in view: on a fresh load of a page low in the menu (Roles, Settings…)
// the list would otherwise sit at the top with the selected item out of sight.
const navEl = ref<HTMLElement | null>(null)
const revealActiveItem = async (smooth = false) => {
  await nextTick()
  const nav = navEl.value
  const active = nav?.querySelector<HTMLElement>('[data-active="true"]')
  if (!nav || !active) return
  const navBox = nav.getBoundingClientRect()
  const box = active.getBoundingClientRect()
  if (box.top >= navBox.top && box.bottom <= navBox.bottom) return
  const top = nav.scrollTop + (box.top - navBox.top) - (nav.clientHeight - box.height) / 2
  nav.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' })
}
// the menu fills in after permissions and switches load, so follow the list as well as the route
watch(() => route.path, () => revealActiveItem(true))
watch(grouped, () => revealActiveItem(), { flush: 'post' })

// the purchasing switches decide which Purchasing items show; only asked for when the user can see purchasing at all
onMounted(() => {
  revealActiveItem()
  if (authStore.can('menus.finance.procurement.read')) procurement.fetchSettings()
})
</script>

<template>
  <aside
    :class="[
      'flex flex-col h-full bg-sidebar border-r border-sidebar-border transition-all duration-300 relative',
      collapsed ? 'w-16' : 'w-60',
    ]"
  >
    <!-- Logo — the tenant's own (Sprint 28) or the Cruise mark -->
    <div class="flex items-center gap-3 px-4 py-5 border-b border-white/10 min-h-[73px]">
      <template v-if="brand.darkLogo">
        <img v-if="!collapsed" :src="brand.darkLogo" :alt="brand.appName" class="h-9 max-w-[180px] object-contain object-left" />
        <img v-else :src="brand.mark || brand.darkLogo" :alt="brand.appName" class="w-8 h-8 object-contain rounded-lg bg-white/5" />
      </template>
      <template v-else>
        <div class="flex-shrink-0 w-8 h-8 bg-brand-500 rounded-lg flex items-center justify-center">
          <Gauge class="w-5 h-5 text-brand-contrast" />
        </div>
        <Transition name="fade">
          <span v-if="!collapsed" class="text-white font-bold text-lg tracking-tight">{{ brand.appName }}</span>
        </Transition>
      </template>
    </div>

    <!-- Navigation -->
    <nav ref="navEl" class="flex-1 overflow-y-auto py-4 space-y-6 px-2">
      <template v-for="(items, section) in grouped" :key="section">
        <div>
          <Transition name="fade">
            <p
              v-if="!collapsed && section !== 'Main'"
              class="px-2 mb-1 text-xs font-semibold text-slate-500 uppercase tracking-widest"
            >
              {{ section }}
            </p>
          </Transition>
          <ul class="space-y-0.5">
            <li v-for="item in items" :key="item.to">
              <router-link
                :to="item.to"
                :data-active="isActive(item.to)"
                :class="[
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive(item.to)
                    ? 'bg-brand-500 text-white shadow-md'
                    : 'text-slate-400 hover:bg-sidebar-hover hover:text-white',
                ]"
                :title="collapsed ? item.label : ''"
              >
                <component :is="item.icon" class="w-5 h-5 flex-shrink-0" />
                <Transition name="fade">
                  <span v-if="!collapsed" class="truncate">{{ item.label }}</span>
                </Transition>
              </router-link>
            </li>
          </ul>
        </div>
      </template>
    </nav>

    <!-- Collapse toggle -->
    <button
      @click="collapsed = !collapsed"
      class="absolute -right-3 top-20 w-6 h-6 bg-sidebar border border-white/10 rounded-full flex items-center justify-center text-slate-400 hover:text-white transition-colors z-10"
    >
      <ChevronLeft v-if="!collapsed" class="w-3.5 h-3.5" />
      <ChevronRight v-else class="w-3.5 h-3.5" />
    </button>
      <!-- Product rule: always shown, never switchable -->
    <p :class="['px-3 py-2.5 border-t border-white/10 text-[10px] text-slate-500 whitespace-nowrap', collapsed ? 'text-center' : '']" :title="`Powered by ${brand.poweredBy}`">
      <template v-if="!collapsed">Powered by <span class="font-semibold text-slate-400">A-soft - Tconsult Technologies</span></template>
      <template v-else><span class="font-semibold text-slate-400">A</span></template>
    </p>
</aside>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
