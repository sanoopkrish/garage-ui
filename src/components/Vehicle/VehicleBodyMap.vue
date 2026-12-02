<script setup lang="ts">
import { computed, ref } from 'vue'
import { X } from 'lucide-vue-next'
import { DamageType, DamageTypeLabels, DamageZone, DamageZoneLabels } from '@/types/generated/enums/booking'
import { VehicleBodyType } from '@/types/generated/enums/vehicle'

/**
 * Sprint 31 — vehicle body map. Five views (top, front, rear, left, right) of one vehicle with
 * named panels. Tap a panel to add a mark (type + note); marks are `{ zone, type, note }` and are
 * stored on bookings and job check-ins. Shared by the portal, the office check-in and the field app.
 * `readonly` renders the marks without controls. `vehicleClass` (a VehicleBodyType) picks the car / SUV / van / pickup / coach drawing.
 *
 * Drawing: each view is one silhouette path; the clickable panels are simple shapes clipped to that
 * silhouette, so their edges follow the body. Glass, lights, grille, wheels, mirrors and seams are
 * decorative paths on top that let taps through.
 */
export interface DamageMark { zone: DamageZone | string; type: DamageType | string; note?: string | null }

const props = withDefaults(defineProps<{ modelValue: DamageMark[]; readonly?: boolean; /** VehicleBodyType; null/unknown = car */ vehicleClass?: VehicleBodyType | string | null; compact?: boolean }>(), { readonly: false, vehicleClass: 'car', compact: false })
const emit = defineEmits<{ 'update:modelValue': [marks: DamageMark[]] }>()

const Z = DamageZone
type Kind = 'body' | 'glass' | 'lightF' | 'lightR' | 'wheel' | 'grille'
type Shape = { zone: DamageZone; d: string; cx: number; cy: number; kind: Kind; clip: boolean; label?: string }
type Deco = { d: string; fill?: string; stroke?: string; sw?: number }
type View = { key: string; label: string; aria: string; viewBox: string; w: number; flip: boolean; silhouette: string; under: Deco[]; shapes: Shape[]; over: Deco[] }

const uid = 'bm' + Math.random().toString(36).slice(2, 8)
// Sprint 33 — every VehicleBodyType maps to one of five drawings (motorcycle and truck use the nearest shape until they get their own)
const DRAWING: Record<string, 'car' | 'suv' | 'van' | 'pickup' | 'coach'> = { car: 'car', suv: 'suv', van: 'van', pickup: 'pickup', coach: 'coach', truck: 'van', motorcycle: 'car', other: 'car' }
const cls = computed<'car' | 'suv' | 'van' | 'pickup' | 'coach'>(() => DRAWING[String(props.vehicleClass ?? 'car')] ?? 'car')
const L = computed(() => ({ car: 220, suv: 230, van: 250, pickup: 260, coach: 300 })[cls.value])

// ---- path helpers
const rp = (x: number, y: number, w: number, h: number, r = 0) =>
  r ? `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}Z` : `M${x},${y}h${w}v${h}h-${w}Z`
const cp = (cx: number, cy: number, r: number) => `M${cx - r},${cy}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 -${2 * r},0Z`
const rect = (zone: DamageZone, x: number, y: number, w: number, h: number, o: Partial<Shape> = {}): Shape => ({ zone, d: rp(x, y, w, h), cx: x + w / 2, cy: y + h / 2, kind: 'body', clip: true, ...o })
const poly = (zone: DamageZone, pts: [number, number][], cx: number, cy: number, o: Partial<Shape> = {}): Shape => ({ zone, d: 'M' + pts.map((p) => p.join(',')).join('L') + 'Z', cx, cy, kind: 'body', clip: true, ...o })

// colours (the body stays light in both themes so marks read the same everywhere)
const C = { body: '#f1f5f9', line: '#64748b', outline: '#475569', glass: '#cbd5e1', glassLine: '#94a3b8', lightF: '#fef3c7', lightR: '#fecaca', tyre: '#334155', rim: '#cbd5e1', dark: '#1e293b', seam: '#94a3b8', plate: '#ffffff' }
const wheelDeco = (cx: number, cy: number, r: number): Deco[] => [
  { d: cp(cx, cy, r), fill: C.tyre, stroke: C.dark, sw: 1 },
  { d: cp(cx, cy, r * 0.56), fill: C.rim, stroke: C.glassLine, sw: 0.8 },
  { d: cp(cx, cy, r * 0.16), fill: C.glassLine },
]

/** Per-class numbers shared by the views */
type K = 'car' | 'suv' | 'van' | 'pickup' | 'coach'
const N = {
  // top view
  nr: { car: 26, suv: 22, van: 18, pickup: 18, coach: 8 }, tr: { car: 30, suv: 18, van: 9, pickup: 6, coach: 8 },
  f: { car: 20, suv: 20, van: 16, pickup: 16, coach: 12 }, a: { car: 58, suv: 52, van: 34, pickup: 46, coach: 16 },
  ws: { car: 26, suv: 24, van: 22, pickup: 22, coach: 14 }, r: { car: 42, suv: 34, van: 10, pickup: 86, coach: 12 }, rs: { car: 22, suv: 18, van: 8, pickup: 6, coach: 8 },
  // side view
  sa: { car: 64, suv: 58, van: 42, pickup: 52, coach: 16 }, sr: { car: 44, suv: 32, van: 14, pickup: 90, coach: 16 },
  fw: { car: 42, suv: 44, van: 40, pickup: 44, coach: 52 }, rwOff: { car: 46, suv: 46, van: 56, pickup: 48, coach: 64 }, wr: { car: 15, suv: 17, van: 15, pickup: 17, coach: 15 },
} as const

/** Top view — front on the left, the vehicle's left side at the top of the drawing */
const top = computed<View>(() => {
  const l = L.value, k: K = cls.value
  const nr = N.nr[k], tr = N.tr[k], f = N.f[k], a = N.a[k], ws = N.ws[k], r = N.r[k], rs = N.rs[k]
  const sil = `M${nr},4L${l - tr},4Q${l},4 ${l},${4 + tr}L${l},${106 - tr}Q${l},106 ${l - tr},106L${nr},106Q0,106 0,${106 - nr}L0,${4 + nr}Q0,4 ${nr},4Z`
  const x1 = f + a, x2 = x1 + ws, x4 = l - f - r, x3 = x4 - rs, doorsFrom = x1, doorsTo = x4, dm = Math.round((doorsFrom + doorsTo) / 2)
  const fw = N.fw[k] + 4, rw = l - N.rwOff[k] - 4
  const bed = k === 'pickup'
  const shapes: Shape[] = [
    rect(Z.FRONT_BUMPER, 0, 4, f, 102),
    rect(Z.BONNET, f, 22, a, 66, { label: k === 'coach' ? '' : 'Bonnet' }),
    rect(Z.WINDSCREEN, x1, 22, ws, 66, { kind: 'glass' }),
    rect(Z.ROOF, x2, 22, x3 - x2, 66, { label: 'Roof' }),
    rect(Z.REAR_SCREEN, x3, 22, rs, 66, { kind: 'glass' }),
    rect(Z.BOOT, x4, 22, r, 66, { label: k === 'car' || k === 'suv' ? 'Boot' : bed ? 'Load bed' : '' }),
    rect(Z.REAR_BUMPER, l - f, 4, f, 102),
    rect(Z.FRONT_LEFT_WING, f, 4, a, 18, { cy: 14 }),
    rect(Z.FRONT_RIGHT_WING, f, 88, a, 18, { cy: 97 }),
    rect(Z.FRONT_LEFT_DOOR, doorsFrom, 4, dm - doorsFrom, 18, { cy: 14 }),
    rect(Z.REAR_LEFT_DOOR, dm, 4, doorsTo - dm, 18, { cy: 14 }),
    rect(Z.FRONT_RIGHT_DOOR, doorsFrom, 88, dm - doorsFrom, 18, { cy: 97 }),
    rect(Z.REAR_RIGHT_DOOR, dm, 88, doorsTo - dm, 18, { cy: 97 }),
    rect(Z.REAR_LEFT_WING, x4, 4, r, 18, { cy: 14 }),
    rect(Z.REAR_RIGHT_WING, x4, 88, r, 18, { cy: 97 }),
    { zone: Z.LEFT_MIRROR, d: rp(x1 - 2, -8, 14, 11, 3), cx: x1 + 5, cy: -3, kind: 'body', clip: false },
    { zone: Z.RIGHT_MIRROR, d: rp(x1 - 2, 107, 14, 11, 3), cx: x1 + 5, cy: 113, kind: 'body', clip: false },
  ]
  const under: Deco[] = [fw, rw].flatMap((x) => [{ d: rp(x - 11, -1, 22, 8, 2), fill: C.tyre }, { d: rp(x - 11, 103, 22, 8, 2), fill: C.tyre }])
  const over: Deco[] = k === 'coach'
    ? [{ d: rp(3, 14, 8, 82, 3), fill: C.glass, stroke: C.glassLine, sw: 0.8 }, { d: rp(l - 10, 14, 7, 82, 2), fill: C.lightR }]
    : [
        // headlights wrap the front corners, tail lights the rear
        { d: `M3,${nr - 4}L${nr - 4},7L${nr + 10},9L10,${nr + 8}Z`, fill: C.lightF, stroke: C.glassLine, sw: 0.6 },
        { d: `M3,${114 - nr}L${nr - 4},103L${nr + 10},101L10,${102 - nr}Z`, fill: C.lightF, stroke: C.glassLine, sw: 0.6 },
        ...(bed
          ? [{ d: rp(l - 9, 8, 6, 20, 2), fill: C.lightR, stroke: C.glassLine, sw: 0.6 }, { d: rp(l - 9, 82, 6, 20, 2), fill: C.lightR, stroke: C.glassLine, sw: 0.6 }]
          : [
              { d: `M${l - 3},${tr - 4}L${l - tr + 4},7L${l - tr - 10},9L${l - 10},${tr + 8}Z`, fill: C.lightR, stroke: C.glassLine, sw: 0.6 },
              { d: `M${l - 3},${114 - tr}L${l - tr + 4},103L${l - tr - 10},101L${l - 10},${102 - tr}Z`, fill: C.lightR, stroke: C.glassLine, sw: 0.6 },
            ]),
        // bonnet shut lines and grille
        { d: `M${f + 4},26Q${f + a / 2},23 ${x1 - 3},25`, stroke: C.seam, sw: 0.7 },
        { d: `M${f + 4},84Q${f + a / 2},87 ${x1 - 3},85`, stroke: C.seam, sw: 0.7 },
        { d: rp(4, 38, 5, 34, 2), fill: C.dark },
        // windscreen / rear screen curvature
        { d: `M${x1 + 2},24Q${x1 - 4},55 ${x1 + 2},86`, stroke: C.glassLine, sw: 0.7 },
        { d: `M${x4 - 2},24Q${x4 + 4},55 ${x4 - 2},86`, stroke: C.glassLine, sw: 0.7 },
        { d: `M${x2 + 2},24Q${x2 - 4},55 ${x2 + 2},86`, stroke: C.glassLine, sw: 0.7 },
        // roof rails, or the open bed with its rim and tailgate
        ...(bed
          ? [{ d: rp(x4 + 6, 26, r - 12, 58, 2), fill: '#e2e8f0', stroke: C.seam, sw: 0.8 }, { d: `M${l - f - 2},26L${l - f - 2},84`, stroke: C.outline, sw: 1 }]
          : [{ d: `M${x2 + 6},25L${x3 - 6},25`, stroke: C.seam, sw: 0.7 }, { d: `M${x2 + 6},85L${x3 - 6},85`, stroke: C.seam, sw: 0.7 }]),
      ]
  return { key: 'top', label: 'Top', aria: 'Vehicle from above', viewBox: `-2 -10 ${l + 4} 130`, w: l, flip: false, silhouette: sil, under, shapes, over }
})

/** Side view (left side, front on the left); the right side is the same drawing flipped */
const side = (which: 'left' | 'right') => computed<View>(() => {
  const l = L.value, k: K = cls.value, isL = which === 'left'
  const a = N.sa[k], r = N.sr[k], mid = l - a - r, md = Math.round(mid / 2)
  const fw = N.fw[k], rw = l - N.rwOff[k], WR = N.wr[k]
  const c = l - r - 10, bedTop = 30
  const sil = k === 'car'
    ? `M0,52C0,44 4,40 14,38L${a},32L${a + 30},12Q${a + 40},8 ${a + 56},8L${c},8Q${c + 12},8 ${c + 30},24L${l - 10},28Q${l - 2},30 ${l},40L${l},66Q${l},74 ${l - 8},74L8,74Q0,74 0,66Z`
    : k === 'suv'
      ? `M0,50C0,42 4,38 14,36L${a},30L${a + 26},10Q${a + 34},6 ${a + 46},6L${l - 18},6Q${l - 6},6 ${l - 4},14L${l},36L${l},66Q${l},74 ${l - 8},74L8,74Q0,74 0,66Z`
      : k === 'van'
        ? `M0,50C0,42 4,38 14,36L${a},34L${a + 22},10Q${a + 30},6 ${a + 42},6L${l - 8},6Q${l},6 ${l},14L${l},66Q${l},74 ${l - 8},74L8,74Q0,74 0,66Z`
        : k === 'pickup'
          ? `M0,50C0,42 4,38 14,36L${a},34L${a + 22},10Q${a + 30},6 ${a + 42},6L${a + mid - 2},6Q${a + mid},6 ${a + mid},8L${a + mid},${bedTop}L${l - 4},${bedTop}Q${l},${bedTop} ${l},${bedTop + 6}L${l},66Q${l},74 ${l - 8},74L8,74Q0,74 0,66Z`
          : `M0,60Q0,8 12,6L${l - 10},6Q${l},6 ${l},16L${l},66Q${l},74 ${l - 8},74L8,74Q0,74 0,66Z`
  const z = {
    fw: isL ? Z.FRONT_LEFT_WING : Z.FRONT_RIGHT_WING, rw: isL ? Z.REAR_LEFT_WING : Z.REAR_RIGHT_WING,
    fd: isL ? Z.FRONT_LEFT_DOOR : Z.FRONT_RIGHT_DOOR, rd: isL ? Z.REAR_LEFT_DOOR : Z.REAR_RIGHT_DOOR,
    fwh: isL ? Z.FRONT_LEFT_WHEEL : Z.FRONT_RIGHT_WHEEL, rwh: isL ? Z.REAR_LEFT_WHEEL : Z.REAR_RIGHT_WHEEL,
    sill: isL ? Z.LEFT_SILL : Z.RIGHT_SILL, mirror: isL ? Z.LEFT_MIRROR : Z.RIGHT_MIRROR,
  }
  const hasBonnet = k !== 'coach'
  const shapes: Shape[] = [
    ...(hasBonnet ? [rect(Z.BONNET, 12, 0, a - 12, k === 'car' ? 44 : 42, { cy: 38 })] : []),
    ...(k === 'car' || k === 'suv' ? [rect(Z.BOOT, c + 24, 0, l - c - 26, 44, { cy: k === 'car' ? 34 : 30 })] : []),
    rect(z.fw, 0, k === 'coach' ? 0 : 42, a + 2, k === 'coach' ? 66 : 24, { cy: k === 'coach' ? 52 : 55 }),
    rect(z.fd, a + 2, 0, md - 2, 66, { cy: 46, label: 'Door' }),
    rect(z.rd, a + md, 0, mid - md, 66, { cy: 46, label: 'Door' }),
    rect(z.rw, a + mid, 0, r, 66, { cy: k === 'pickup' ? 50 : 54, label: k === 'pickup' ? 'Load bed' : '' }),
    rect(z.sill, a - 6, 66, mid + 12, 10, { cy: 70 }),
    rect(Z.FRONT_BUMPER, 0, 48, 14, 28, { cy: 62 }),
    rect(Z.REAR_BUMPER, l - 14, 48, 14, 28, { cy: 62 }),
    { zone: z.fwh, d: cp(fw, 70, WR), cx: fw, cy: 70, kind: 'wheel', clip: false },
    { zone: z.rwh, d: cp(rw, 70, WR), cx: rw, cy: 70, kind: 'wheel', clip: false },
    { zone: z.mirror, d: k === 'coach' ? rp(2, 20, 7, 12, 2) : rp(a + 3, 24, 13, 10, 2), cx: k === 'coach' ? 5 : a + 9, cy: k === 'coach' ? 26 : 29, kind: 'body', clip: false },
  ]
  const under: Deco[] = []
  // wheel arch lines sit just outside the tyres
  const arches: Deco[] = [fw, rw].map((x) => ({ d: `M${x - WR - 3},72A${WR + 3},${WR + 3} 0 0 1 ${x + WR + 3},72`, stroke: C.outline, sw: 1.2 }))
  const windows: Deco[] = k === 'car'
    ? [
        { d: `M${a + 8},30L${a + 33},14L${a + md - 3},14L${a + md - 3},30Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
        { d: `M${a + md + 3},14L${a + mid - 12},14L${a + mid - 3},30L${a + md + 3},30Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
        { d: `M${a + mid + 2},14Q${c + 8},14 ${c + 20},24L${a + mid + 2},29Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
        { d: `M${a + 2},31L${a + 29},13`, stroke: C.outline, sw: 1 },
      ]
    : k === 'suv'
      ? [
          { d: `M${a + 8},28L${a + 30},12L${a + md - 3},12L${a + md - 3},28Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
          { d: `M${a + md + 3},12L${a + mid - 3},12L${a + mid - 3},28L${a + md + 3},28Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
          { d: `M${a + mid + 3},12L${l - 20},12Q${l - 10},12 ${l - 8},20L${l - 8},28L${a + mid + 3},28Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
          { d: `M${a + 2},29L${a + 25},11`, stroke: C.outline, sw: 1 },
        ]
      : k === 'van' || k === 'pickup'
        ? [
            { d: `M${a + 8},32L${a + 25},13L${a + md - 3},12L${a + md - 3},32Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
            { d: `M${a + md + 3},12L${a + mid - 3},12L${a + mid - 3},32L${a + md + 3},32Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
            { d: `M${a + 2},33L${a + 21},11`, stroke: C.outline, sw: 1 },
            ...(k === 'pickup' ? [{ d: `M${a + mid + 2},${bedTop + 3}L${l - 3},${bedTop + 3}`, stroke: C.seam, sw: 0.8 }, { d: `M${l - 14},${bedTop + 1}L${l - 14},64`, stroke: C.seam, sw: 0.8 }] : []),
          ]
        : [
            { d: rp(18, 12, l - 30, 26, 2), fill: C.glass, stroke: C.glassLine, sw: 0.8 },
            ...Array.from({ length: Math.floor((l - 40) / 34) }, (_, i) => ({ d: `M${52 + i * 34},12L${52 + i * 34},38`, stroke: C.glassLine, sw: 0.8 })),
            { d: `M3,14Q3,8 12,8L14,8L14,40L3,40Z`, fill: C.glass, stroke: C.glassLine, sw: 0.8 },
          ]
  const over: Deco[] = [
    ...arches,
    ...windows,
    k === 'coach' ? { d: rp(2, 52, 6, 14, 2), fill: C.lightF } : { d: `M2,42L16,38.5L19,46L5,50Z`, fill: C.lightF, stroke: C.glassLine, sw: 0.6 },
    k === 'coach' ? { d: rp(l - 8, 52, 6, 14, 2), fill: C.lightR } : { d: `M${l - 2},${k === 'pickup' ? 36 : 34}L${l - 15},${k === 'car' ? 30 : k === 'pickup' ? 34 : 28}L${l - 15},${k === 'pickup' ? 44 : 40}L${l - 2},${k === 'pickup' ? 46 : 44}Z`, fill: C.lightR, stroke: C.glassLine, sw: 0.6 },
    { d: rp(a + md - 14, 38, 9, 3, 1.5), fill: C.seam },
    { d: rp(a + mid - 14, 38, 9, 3, 1.5), fill: C.seam },
    ...(k === 'car' || k === 'suv' ? [{ d: `M${a + mid + 6},44a4,4 0 1 0 8,0a4,4 0 1 0 -8,0`, stroke: C.seam, sw: 0.7 }] : []), // fuel flap
    { d: `M${a + 2},66L${Math.min(a + mid, rw - WR - 6)},66`, stroke: C.seam, sw: 0.7 },
  ]
  return { key: which, label: isL ? 'Left side (passenger)' : 'Right side (driver)', aria: `Vehicle ${which} side`, viewBox: `-2 -2 ${l + 4} 92`, w: l, flip: !isL, silhouette: sil, under, shapes, over }
})

/** Front and rear views (120 wide) */
const end = (which: 'front' | 'rear') => computed<View>(() => {
  const k: K = cls.value, isF = which === 'front', boxy = k !== 'car'
  const sil = boxy
    ? (k === 'suv' || k === 'pickup'
        ? 'M20,4L100,4Q110,4 112,14L118,40L118,68Q118,76 110,76L10,76Q2,76 2,68L2,40L8,14Q10,4 20,4Z'
        : 'M10,4L110,4Q118,4 118,12L118,68Q118,76 110,76L10,76Q2,76 2,68L2,12Q2,4 10,4Z')
    : 'M32,4Q60,0 88,4L104,34Q118,38 118,48L118,68Q118,76 110,76L10,76Q2,76 2,68L2,48Q2,38 16,34Z'
  const glassD = boxy ? (k === 'suv' || k === 'pickup' ? 'M16,32L22,9L98,9L104,32Z' : 'M12,32L14,9L106,9L108,32Z') : 'M22,34L34,9L86,9L98,34Z'
  const shapes: Shape[] = isF
    ? [
        rect(Z.ROOF, 0, 0, 120, 9, { cy: 5 }),
        { zone: Z.WINDSCREEN, d: glassD, cx: 60, cy: 22, kind: 'glass', clip: true },
        rect(Z.BONNET, 0, boxy ? 32 : 34, 120, boxy ? 12 : 13, { cy: 40 }),
        poly(Z.FRONT_LEFT_LIGHT, [[3, 46], [37, 47], [33, 57], [5, 58]], 19, 52, { kind: 'lightF' }),
        poly(Z.FRONT_RIGHT_LIGHT, [[117, 46], [83, 47], [87, 57], [115, 58]], 101, 52, { kind: 'lightF' }),
        rect(Z.FRONT_GRILLE, 40, 46, 40, 12, { kind: 'grille' }),
        rect(Z.FRONT_BUMPER, 0, 59, 120, 17, { cy: 67 }),
        { zone: Z.LEFT_MIRROR, d: rp(-12, boxy ? 20 : 28, 13, 9, 2), cx: -5.5, cy: boxy ? 24.5 : 32.5, kind: 'body', clip: false },
        { zone: Z.RIGHT_MIRROR, d: rp(119, boxy ? 20 : 28, 13, 9, 2), cx: 125.5, cy: boxy ? 24.5 : 32.5, kind: 'body', clip: false },
      ]
    : [
        rect(Z.ROOF, 0, 0, 120, 9, { cy: 5 }),
        { zone: Z.REAR_SCREEN, d: k === 'pickup' ? 'M16,30L22,9L98,9L104,30Z' : glassD, cx: 60, cy: 22, kind: 'glass', clip: true },
        rect(Z.BOOT, 0, boxy ? 32 : 34, 120, boxy ? 27 : 25, { cy: 44 }),
        poly(Z.REAR_LEFT_LIGHT, [[3, 44], [30, 45], [30, 57], [5, 58]], 17, 51, { kind: 'lightR' }),
        poly(Z.REAR_RIGHT_LIGHT, [[117, 44], [90, 45], [90, 57], [115, 58]], 103, 51, { kind: 'lightR' }),
        rect(Z.REAR_BUMPER, 0, 59, 120, 17, { cy: 67 }),
        { zone: Z.RIGHT_MIRROR, d: rp(-12, boxy ? 20 : 28, 13, 9, 2), cx: -5.5, cy: boxy ? 24.5 : 32.5, kind: 'body', clip: false },
        { zone: Z.LEFT_MIRROR, d: rp(119, boxy ? 20 : 28, 13, 9, 2), cx: 125.5, cy: boxy ? 24.5 : 32.5, kind: 'body', clip: false },
      ]
  const big = k === 'suv' || k === 'pickup'
  const under: Deco[] = [{ d: rp(big ? 8 : 10, 62, big ? 26 : 24, big ? 22 : 20, 3), fill: C.tyre }, { d: rp(big ? 86 : 86, 62, big ? 26 : 24, big ? 22 : 20, 3), fill: C.tyre }]
  const over: Deco[] = isF
    ? [
        { d: 'M46,50L74,50M46,53.5L74,53.5', stroke: C.glassLine, sw: 0.8 },
        { d: cp(60, 41, 2.6), fill: C.glassLine },
        { d: rp(44, 63, 32, 7, 1), fill: C.plate, stroke: C.glassLine, sw: 0.7 },
        { d: rp(30, 72, 60, 3, 1), fill: C.dark },
        ...(boxy ? [] : [{ d: 'M40,20Q60,6 80,20', stroke: C.glassLine, sw: 0.6 }]),
      ]
    : [
        { d: rp(44, 46, 32, 8, 1), fill: C.plate, stroke: C.glassLine, sw: 0.7 },
        { d: rp(48, 10, 24, 2.2, 1), fill: '#f87171' },
        { d: rp(88, 71, 10, 3, 1), fill: C.dark },
        { d: 'M4,60L116,60', stroke: C.seam, sw: 0.7 },
        ...(k === 'pickup' ? [{ d: 'M4,32L116,32', stroke: C.outline, sw: 1 }] : []),
      ]
  return { key: which, label: isF ? 'Front' : 'Rear', aria: `Vehicle from the ${which}`, viewBox: '-14 -2 148 86', w: 120, flip: false, silhouette: sil, under, shapes, over }
})

const left = side('left'), right = side('right'), front = end('front'), rear = end('rear')
const views = computed<View[]>(() => [top.value, front.value, rear.value, left.value, right.value])

const marksByZone = computed(() => {
  const m = new Map<string, DamageMark[]>()
  for (const mk of props.modelValue ?? []) { const arr = m.get(mk.zone) ?? []; arr.push(mk); m.set(mk.zone, arr) }
  return m
})
const extraZones = computed(() => [Z.UNDERSIDE, Z.INTERIOR])

// ---- editing
const editing = ref<{ zone: DamageZone; type: DamageType; note: string } | null>(null)
const typeOptions = Object.values(DamageType).map((t) => ({ value: t, label: DamageTypeLabels[t] }))

function tap(zone: DamageZone) {
  if (props.readonly) return
  editing.value = { zone, type: DamageType.SCRATCH, note: '' }
}
function add() {
  if (!editing.value) return
  const { zone, type, note } = editing.value
  emit('update:modelValue', [...(props.modelValue ?? []), { zone, type, note: note.trim() || null }])
  editing.value = null
}
function remove(mark: DamageMark) {
  emit('update:modelValue', (props.modelValue ?? []).filter((m) => m !== mark))
}
const baseFill: Record<Kind, string> = { body: C.body, glass: C.glass, lightF: C.lightF, lightR: C.lightR, wheel: C.tyre, grille: '#e2e8f0' }
const fillFor = (s: Shape) => (marksByZone.value.has(s.zone) ? 'rgb(var(--brand-500) / 0.6)' : baseFill[s.kind])
const strokeFor = (s: Shape) => (marksByZone.value.has(s.zone) ? 'rgb(var(--brand-600))' : s.kind === 'wheel' ? C.dark : s.kind === 'glass' ? C.glassLine : C.seam)
const tx = (v: View, s: Shape) => (v.flip ? v.w - s.cx : s.cx)
const zoneLabel = (z: string) => DamageZoneLabels[z as DamageZone] ?? z
const typeLabel = (t: string) => DamageTypeLabels[t as DamageType] ?? t
</script>

<template>
  <div class="space-y-3">
    <div class="grid grid-cols-2 gap-3">
      <figure v-for="v in views" :key="v.key" :class="['rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface p-2', v.key === 'front' || v.key === 'rear' ? '' : 'col-span-2']">
        <figcaption class="text-[11px] uppercase tracking-wider text-slate-400 mb-1">{{ v.label }}</figcaption>
        <svg :viewBox="v.viewBox" :class="['h-auto mx-auto w-full', v.key === 'front' || v.key === 'rear' ? 'max-w-[240px]' : compact ? '' : 'max-w-[640px]']" role="img" :aria-label="v.aria">
          <defs><clipPath :id="`${uid}-${v.key}`"><path :d="v.silhouette" /></clipPath></defs>
          <g :transform="v.flip ? `translate(${v.w},0) scale(-1,1)` : undefined">
            <path v-for="(d, i) in v.under" :key="'u' + i" :d="d.d" :fill="d.fill ?? 'none'" :stroke="d.stroke" :stroke-width="d.sw" pointer-events="none" />
            <path :d="v.silhouette" :fill="C.body" :stroke="C.line" stroke-width="1.2" pointer-events="none" />
            <g v-for="s in v.shapes" :key="v.key + s.zone" :data-zone="s.zone" :clip-path="s.clip ? `url(#${uid}-${v.key})` : undefined" :class="readonly ? '' : 'cursor-pointer hover:opacity-80'" @click="tap(s.zone)">
              <path :d="s.d" :fill="fillFor(s)" :stroke="strokeFor(s)" stroke-width="1"><title>{{ zoneLabel(s.zone) }}</title></path>
            </g>
            <path v-for="(d, i) in v.over" :key="'o' + i" :d="d.d" :fill="d.fill ?? 'none'" :stroke="d.stroke" :stroke-width="d.sw" stroke-linecap="round" pointer-events="none" />
            <path :d="v.silhouette" fill="none" :stroke="C.outline" stroke-width="1.6" pointer-events="none" />
          </g>
          <g pointer-events="none">
            <template v-for="s in v.shapes" :key="'t' + v.key + s.zone">
              <text v-if="s.label && !marksByZone.has(s.zone)" :x="tx(v, s)" :y="s.cy + 3" text-anchor="middle" class="fill-slate-400" font-size="8">{{ s.label }}</text>
              <template v-if="marksByZone.has(s.zone)">
                <circle :cx="tx(v, s)" :cy="s.cy" r="6" fill="rgb(var(--brand-600))" stroke="#fff" stroke-width="1" />
                <text :x="tx(v, s)" :y="s.cy + 3" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">{{ marksByZone.get(s.zone)!.length }}</text>
              </template>
            </template>
          </g>
        </svg>
      </figure>
    </div>

    <div v-if="!readonly" class="flex flex-wrap gap-2 text-xs">
      <button v-for="z in extraZones" :key="z" type="button" class="px-2.5 py-1 rounded-full border border-slate-200 dark:border-dark-border text-slate-600 dark:text-slate-300 hover:border-brand-400" @click="tap(z)">+ {{ zoneLabel(z) }}</button>
      <span class="self-center text-slate-400">Tap a panel to mark damage.</span>
    </div>

    <!-- Marks list -->
    <ul v-if="modelValue?.length" class="divide-y divide-slate-100 dark:divide-dark-border rounded-xl border border-slate-200 dark:border-dark-border">
      <li v-for="(m, i) in modelValue" :key="i" class="flex items-center gap-2 px-3 py-1.5 text-sm">
        <span class="w-2 h-2 rounded-full bg-brand-500 flex-shrink-0" />
        <span class="text-slate-800 dark:text-slate-100">{{ zoneLabel(m.zone) }}</span>
        <span class="text-slate-500">· {{ typeLabel(m.type) }}</span>
        <span v-if="m.note" class="text-slate-400 truncate">· {{ m.note }}</span>
        <button v-if="!readonly" type="button" class="ml-auto p-1 text-slate-400 hover:text-red-500" aria-label="Remove" @click="remove(m)"><X class="w-3.5 h-3.5" /></button>
      </li>
    </ul>
    <p v-else-if="readonly" class="text-sm text-slate-400">No damage marked.</p>

    <!-- Add mark dialog -->
    <div v-if="editing" class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4" @click.self="editing = null">
      <div class="w-full max-w-sm rounded-2xl bg-white dark:bg-dark-surface p-4 shadow-xl space-y-3">
        <p class="font-semibold text-slate-800 dark:text-slate-100">{{ zoneLabel(editing.zone) }}</p>
        <div class="grid grid-cols-2 gap-2">
          <button v-for="t in typeOptions" :key="t.value" type="button" :class="['px-3 py-2 rounded-lg text-sm border', editing.type === t.value ? 'bg-brand-500 text-brand-contrast border-brand-500' : 'border-slate-200 dark:border-dark-border text-slate-700 dark:text-slate-200']" @click="editing.type = t.value">{{ t.label }}</button>
        </div>
        <input v-model="editing.note" type="text" maxlength="200" placeholder="Note (optional), e.g. 10 cm scratch" class="w-full text-sm rounded-lg border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-surface px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-300" />
        <div class="flex gap-2">
          <button type="button" class="flex-1 py-2 rounded-lg bg-brand-500 text-brand-contrast font-semibold" @click="add">Add mark</button>
          <button type="button" class="px-4 py-2 rounded-lg border border-slate-200 dark:border-dark-border text-slate-600 dark:text-slate-300" @click="editing = null">Cancel</button>
        </div>
      </div>
    </div>
  </div>
</template>
