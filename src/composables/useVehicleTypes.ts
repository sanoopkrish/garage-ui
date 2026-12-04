import { computed, onMounted, ref } from 'vue'
import { getVehicleBodyTypes, type VehicleBodyTypeOption } from '@/api/vehicles.api'

/**
 * The body types this garage works on (Settings → Portal → Vehicles we work on) and the
 * default one. Read through the business-level vehicles endpoint, so no admin permission is needed.
 * Cached for the session; falls back to "car only" until it has loaded.
 */
interface VehicleTypesCache { types: VehicleBodyTypeOption[]; defaultType: string }

let cache: VehicleTypesCache | null = null
let inflight: Promise<VehicleTypesCache | null> | null = null

function fetchTypes(): Promise<VehicleTypesCache | null> {
  if (cache) return Promise.resolve(cache)
  if (!inflight) {
    inflight = getVehicleBodyTypes()
      .then((r): VehicleTypesCache | null => { cache = { types: r.types, defaultType: r.defaultType }; return cache })
      .catch(() => null)
      .finally(() => { inflight = null })
  }
  return inflight
}

export function useVehicleTypes() {
  const types = ref<VehicleBodyTypeOption[]>(cache?.types ?? [{ value: 'car', label: 'Car' }])
  const defaultType = ref<string>(cache?.defaultType ?? 'car')
  const loaded = ref(!!cache)

  async function load() {
    const result = await fetchTypes()
    if (result) { types.value = result.types; defaultType.value = result.defaultType }
    loaded.value = true
  }
  onMounted(load)

  const options = computed(() => types.value)
  /** the drawing to use for a vehicle: its own type, else the tenant default */
  const classFor = (bodyType?: string | null) => bodyType || defaultType.value
  return { types: options, defaultType, loaded, classFor, reload: () => { cache = null; return load() } }
}
