<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Eraser, Undo2 } from 'lucide-vue-next'

/**
 * Sprint 30 — a finger/mouse signature pad. Emits a PNG data URL whenever the drawing
 * changes (empty string when cleared). Resolution follows devicePixelRatio so the saved
 * image is crisp on the office side.
 */
const props = defineProps<{ modelValue: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const canvas = ref<HTMLCanvasElement | null>(null)
const wrap = ref<HTMLDivElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let drawing = false
let strokes: { x: number; y: number }[][] = []
let current: { x: number; y: number }[] = []
let scale = 1

function size() {
  const el = canvas.value, box = wrap.value
  if (!el || !box) return
  scale = Math.min(3, window.devicePixelRatio || 1)
  const w = box.clientWidth, h = 180
  el.width = Math.round(w * scale)
  el.height = Math.round(h * scale)
  el.style.width = `${w}px`
  el.style.height = `${h}px`
  ctx = el.getContext('2d')
  redraw()
}

function redraw() {
  if (!ctx || !canvas.value) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.value.width, canvas.value.height)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.lineWidth = 2.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#0f172a'
  for (const s of [...strokes, current]) {
    if (s.length < 2) { if (s.length === 1) { ctx.beginPath(); ctx.arc(s[0].x, s[0].y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#0f172a'; ctx.fill() } continue }
    ctx.beginPath()
    ctx.moveTo(s[0].x, s[0].y)
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y)
    ctx.stroke()
  }
}

function point(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function down(e: PointerEvent) {
  if (props.disabled) return
  drawing = true
  current = [point(e)]
  canvas.value?.setPointerCapture(e.pointerId)
  redraw()
}
function move(e: PointerEvent) {
  if (!drawing) return
  current.push(point(e))
  redraw()
}
function up(e: PointerEvent) {
  if (!drawing) return
  drawing = false
  strokes.push(current)
  current = []
  canvas.value?.releasePointerCapture(e.pointerId)
  publish()
}

function publish() {
  redraw()
  emit('update:modelValue', strokes.length ? (canvas.value?.toDataURL('image/png') ?? '') : '')
}

function clear() { strokes = []; current = []; publish() }
function undo() { strokes.pop(); publish() }

let observer: ResizeObserver | null = null
onMounted(() => {
  size()
  observer = new ResizeObserver(size)
  if (wrap.value) observer.observe(wrap.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div>
    <div ref="wrap" :class="['relative rounded-xl border-2 border-dashed bg-white touch-none select-none', disabled ? 'border-slate-200 opacity-60' : 'border-slate-300']">
      <canvas
        ref="canvas"
        class="block w-full rounded-xl cursor-crosshair"
        @pointerdown.prevent="down"
        @pointermove.prevent="move"
        @pointerup.prevent="up"
        @pointercancel.prevent="up"
        @pointerleave="up"
      />
      <span v-if="!modelValue" class="absolute inset-x-0 bottom-3 text-center text-xs text-slate-400 pointer-events-none">Sign here with your finger or mouse</span>
      <span class="absolute left-4 right-4 bottom-10 border-b border-slate-200 pointer-events-none" />
    </div>
    <div class="flex items-center gap-3 mt-2 text-xs">
      <button type="button" class="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 disabled:opacity-40" :disabled="disabled || !modelValue" @click="undo"><Undo2 class="w-3.5 h-3.5" /> Undo</button>
      <button type="button" class="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 disabled:opacity-40" :disabled="disabled || !modelValue" @click="clear"><Eraser class="w-3.5 h-3.5" /> Clear</button>
    </div>
  </div>
</template>
