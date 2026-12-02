import { computed, onMounted, ref } from 'vue'
import { getVehicleBodyTypes, type VehicleBodyTypeOption } from '@/api/vehicles.api'

/**
 * Sprint 33 — the body types this garage works on (Settings → Portal → Vehicles we work on) and the
 * default one. Read through the business-level vehicles endpoint, so no admin permission is needed.
 * Cached for the session; falls back to "car only" until it has loaded.
 */
let cache: { types: VehicleBodyTypeOption[]; defaultType: string } | null = null
let inflight: Promise<void> | null = null

export function useVehicleTypes() {
  const types = ref<VehicleBodyTypeOption[]>(cache?.types ?? [{ value: 'car', label: 'Car' }])
  const defaultType = ref<string>(cache?.defaultType ?? 'car')
  const loaded = ref(!!cache)

  async function load() {
    if (cache) { types.value = cache.types; defaultType.value = cache.defaultType; loaded.value = true; return }
    if (!inflight) {
      inflight = getVehicleBodyTypes().then((r) => { cache = { types: r.types, defaultType: r.defaultType } }).catch(() => undefined).finally(() => { inflight = null })
    }
    await inflight
    if (cache) { types.value = cache.types; defaultType.value = cache.defaultType }
    loaded.value = true
  }
  onMounted(load)

  const options = computed(() => types.value)
  /** the drawing to use for a vehicle: its own type, else the tenant default */
  const classFor = (bodyType?: string | null) => bodyType || defaultType.value
  return { types: options, defaultType, loaded, classFor, reload: () => { cache = null; return load() } }
}
