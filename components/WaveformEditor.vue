<script setup lang="ts">
import type { Slice, SliceMode } from '~/utils/transientDetection'

const MAX_BOUNDARIES = 8

const props = defineProps<{
  peaks: Float32Array | null
  duration: number
  candidateOnsets: number[]
  slices: Slice[]
  analyzing: boolean
  sliceMode: SliceMode
  // Pad hovered here or on the pad grid - its region is highlighted.
  hoveredPad?: number | null
  // Pad just triggered - its region flashes.
  activePad?: number | null
}>()

const emit = defineEmits<{
  (e: 'set-boundaries', times: number[]): void
  (e: 'slice-mode', mode: SliceMode): void
  (e: 'hover', padIndex: number | null): void
}>()

const boundaries = computed(() => props.slices.map(s => s.start))
const atCapacity = computed(() => boundaries.value.length >= MAX_BOUNDARIES)
// Where a click on empty waveform would add a split - drawn as a ghost line
// so "click here to split" is shown by the cursor rather than explained.
const ghostPct = ref<number | null>(null)

const containerEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
let resizeObserver: ResizeObserver | null = null

// Numbered chronologically to match the pad grid's own numbering.
const sortedBoundaries = computed(() => [...boundaries.value].sort((a, b) => a - b))
// Candidates already promoted to a boundary aren't shown again as a tick.
const unusedCandidates = computed(() => props.candidateOnsets.filter(time => !boundaries.value.includes(time)))

function pct(time: number) {
  if (!props.duration) return 0
  return (time / props.duration) * 100
}

function draw() {
  const canvas = canvasEl.value
  const container = containerEl.value
  const peaks = props.peaks
  if (!canvas || !container) return

  const width = container.clientWidth
  const height = container.clientHeight
  const dpr = window.devicePixelRatio || 1
  canvas.width = width * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  if (!peaks) return

  const points = peaks.length / 2
  const midY = height / 2
  ctx.strokeStyle = '#e8e8e8'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let p = 0; p < points; p++) {
    const x = (p / Math.max(1, points - 1)) * width
    const min = peaks[p * 2]
    const max = peaks[p * 2 + 1]
    ctx.moveTo(x, midY - max * midY)
    ctx.lineTo(x, midY - min * midY)
  }
  ctx.stroke()
}

watch(() => props.peaks, () => draw())

function addBoundary(time: number) {
  if (atCapacity.value) return // ignore at capacity - remove one first
  emit('set-boundaries', [...boundaries.value, time])
}

function removeBoundary(time: number) {
  emit('set-boundaries', boundaries.value.filter(t => t !== time))
}

// Only empty waveform (canvas/regions) gets the ghost line - ticks and
// markers have their own hover cue.
function onContainerMove(event: PointerEvent) {
  const target = event.target as HTMLElement
  if (props.analyzing || !props.duration || atCapacity.value || target.closest('button')) {
    ghostPct.value = null
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  ghostPct.value = ((event.clientX - rect.left) / rect.width) * 100
}

function onContainerLeave() {
  ghostPct.value = null
  emit('hover', null)
}

// Only reachable when a click doesn't land on a tick/boundary button, since
// those stop propagation - so this is always "add a custom split point here".
function onContainerClick(event: MouseEvent) {
  if (props.analyzing || !props.duration) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const time = ((event.clientX - rect.left) / rect.width) * props.duration
  addBoundary(time)
}

onMounted(() => {
  draw()
  if (containerEl.value) {
    resizeObserver = new ResizeObserver(() => draw())
    resizeObserver.observe(containerEl.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})
</script>

<template>
  <div class="waveform-editor">
    <div class="toolbar">
      <div class="slice-toggle" role="group" aria-label="Slicing mode">
        <button
          type="button"
          :class="{ active: sliceMode === 'transient' }"
          title="Slice at detected drum hits"
          @click="emit('slice-mode', 'transient')"
        >
          AUTO
        </button>
        <button
          type="button"
          :class="{ active: sliceMode === 'equal' }"
          title="Slice into 8 equal parts"
          @click="emit('slice-mode', 'equal')"
        >
          EQUAL
        </button>
      </div>
    </div>
    <div
      ref="containerEl"
      class="waveform"
      :class="{ disabled: analyzing, full: atCapacity }"
      @click="onContainerClick"
      @pointermove="onContainerMove"
      @pointerleave="onContainerLeave"
    >
      <div
        v-for="(slice, i) in slices"
        :key="`r-${slice.start}`"
        class="region"
        :class="{ hovered: hoveredPad === i, active: activePad === i }"
        :style="{ left: pct(slice.start) + '%', width: (pct(slice.end) - pct(slice.start)) + '%', '--slice-color': sliceColor(i) }"
        @pointerenter="emit('hover', i)"
      />
      <canvas ref="canvasEl" class="waveform-canvas" />
      <div v-if="ghostPct !== null" class="ghost" :style="{ left: ghostPct + '%' }" />
      <button
        v-for="time in unusedCandidates"
        :key="`c-${time}`"
        type="button"
        class="tick"
        :style="{ left: pct(time) + '%' }"
        :aria-label="`Use the transient at ${time.toFixed(2)}s as a pad boundary`"
        @click.stop="addBoundary(time)"
      />
      <button
        v-for="(time, i) in sortedBoundaries"
        :key="`b-${time}`"
        type="button"
        class="boundary"
        :style="{ left: pct(time) + '%', '--slice-color': sliceColor(i) }"
        :aria-label="`Remove pad ${i + 1}'s boundary`"
        @click.stop="removeBoundary(time)"
      >
        <span class="num">{{ i + 1 }}</span>
        <span class="remove">×</span>
      </button>
      <div v-if="analyzing" class="analyzing-overlay">ANALYZING…</div>
    </div>
  </div>
</template>

<style scoped>
.waveform-editor {
  width: min(100%, 820px);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.waveform {
  position: relative;
  height: 140px;
  border-radius: 10px;
  background: var(--plum);
  box-shadow: inset 0 0 0 2px rgba(242, 177, 52, 0.45), 0 8px 20px rgba(0, 0, 0, 0.35);
  cursor: pointer;
  touch-action: none;
  overflow: hidden;
}

.toolbar {
  display: flex;
  justify-content: flex-end;
}

.slice-toggle {
  display: flex;
  border: 2px solid var(--mustard);
  border-radius: 50px;
  overflow: hidden;
}

.slice-toggle button {
  padding: 0.3rem 0.9rem;
  border: none;
  background: transparent;
  color: var(--cream);
  font-size: 0.7rem;
  font-weight: bold;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.slice-toggle button.active {
  background: var(--mustard);
  color: var(--plum-deep);
}

.slice-toggle button:focus-visible {
  outline: 2px solid #fff;
  outline-offset: -2px;
}

.waveform.full {
  cursor: default;
}

.region {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--slice-color);
  opacity: 0.14;
  transition: opacity 0.12s;
}

.region.hovered {
  opacity: 0.3;
}

.region.active {
  opacity: 0.5;
  transition: none;
}

.waveform-canvas {
  pointer-events: none;
}

.ghost {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 0;
  border-left: 2px dashed rgba(255, 255, 255, 0.55);
  transform: translateX(-1px);
  pointer-events: none;
}

.ghost::after {
  content: '+';
  position: absolute;
  top: 2px;
  left: 4px;
  color: #fff;
  font-size: 0.85rem;
  font-weight: 900;
  line-height: 1;
}

.waveform.disabled {
  cursor: wait;
  pointer-events: none;
}

.waveform-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 14px;
  margin-left: -7px;
  border: none;
  padding: 0;
  background: transparent;
  cursor: pointer;
}

.tick::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: rgba(232, 232, 232, 0.35);
}

.tick:hover::before,
.tick:focus-visible::before {
  background: rgba(232, 232, 232, 0.85);
}

.tick:hover::after,
.tick:focus-visible::after {
  content: '+';
  position: absolute;
  top: 2px;
  left: 50%;
  transform: translateX(-50%);
  color: #fff;
  font-size: 0.85rem;
  font-weight: 900;
  line-height: 1;
}

.boundary {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 20px;
  margin-left: -10px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 3px 0 0;
  border: none;
  background: transparent;
  color: var(--slice-color);
  font-size: 0.7rem;
  font-weight: 900;
  line-height: 1;
  cursor: pointer;
}

.boundary::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: var(--slice-color);
}

.boundary .num,
.boundary .remove {
  position: relative;
  padding: 1px 3px;
  border-radius: 3px;
  background: var(--plum);
}

.boundary .remove {
  display: none;
  color: #fff;
}

.boundary:hover .num,
.boundary:focus-visible .num {
  display: none;
}

.boundary:hover .remove,
.boundary:focus-visible .remove {
  display: inline;
}

.boundary:hover::before,
.boundary:focus-visible::before {
  background: #fff;
  opacity: 0.8;
}

.analyzing-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
  color: #e8e8e8;
  font-weight: bold;
  letter-spacing: 0.1em;
  font-size: 0.9rem;
}
</style>
