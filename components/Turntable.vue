<script lang="ts">
// Module-level (outside <script setup>, which runs per instance) so the demo
// scratch runs once per page load, not once per mount - the turntable
// unmounts whenever chop mode is shown.
let demoDone = false
</script>

<script setup lang="ts">
const props = defineProps<{
  playing: boolean
  labelColor: string
  // True until the visitor has started something - the record gently rocks
  // so the biggest object on the page reads as "touch me" on a cold visit.
  inviting?: boolean
}>()

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'stop'): void
  (e: 'hit-me'): void
  (e: 'scratch-start'): void
  (e: 'scratch-move', payload: { deltaSeconds: number, speed: number }): void
  (e: 'scratch-end'): void
}>()

// A full 360deg turn of the CSS spin animation takes 1.8s at normal
// (forward, playbackRate 1) speed - used to convert drag angle/speed into
// seconds of audio and a relative scratch speed.
const SECONDS_PER_REVOLUTION = 1.8
const DEGREES_PER_SECOND_AT_NORMAL_SPEED = 360 / SECONDS_PER_REVOLUTION

// The one-off demo scratch on first play: a quick, decaying back-and-forth
// wiggle, so people see (and hear) that the record responds to movement
// without being told.
const DEMO_DELAY_MS = 700
const DEMO_DURATION_MS = 650
const DEMO_AMPLITUDE_DEG = 50
const DEMO_CYCLES = 2

const platter = ref<HTMLElement | null>(null)
const dragging = ref(false)
const demoing = ref(false)
const manualRotation = ref(0)
let lastAngle = 0
let lastTime = 0
let hasDragged = false

let demoTimer: ReturnType<typeof setTimeout> | null = null
let demoFrame: number | null = null

function angleFromEvent(event: PointerEvent) {
  const el = platter.value
  if (!el) return 0
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  return Math.atan2(event.clientY - cy, event.clientX - cx) * (180 / Math.PI)
}

function cancelDemo() {
  if (demoTimer) {
    clearTimeout(demoTimer)
    demoTimer = null
  }
  if (demoFrame !== null) {
    cancelAnimationFrame(demoFrame)
    demoFrame = null
  }
  if (demoing.value) {
    demoing.value = false
    emit('scratch-end')
  }
}

function runDemo() {
  demoDone = true
  demoing.value = true
  manualRotation.value = 0
  emit('scratch-start')

  const startTime = performance.now()
  let prevAngle = 0
  let prevTime = startTime

  const step = (now: number) => {
    const t = Math.min(1, (now - startTime) / DEMO_DURATION_MS)
    const angle = -DEMO_AMPLITUDE_DEG * Math.sin(2 * Math.PI * DEMO_CYCLES * t) * (1 - t)
    const delta = angle - prevAngle
    const dt = Math.max(now - prevTime, 1) / 1000
    manualRotation.value = angle
    if (delta !== 0) {
      emit('scratch-move', {
        deltaSeconds: (delta / 360) * SECONDS_PER_REVOLUTION,
        speed: Math.abs(delta / dt) / DEGREES_PER_SECOND_AT_NORMAL_SPEED,
      })
    }
    prevAngle = angle
    prevTime = now

    if (t < 1) {
      demoFrame = requestAnimationFrame(step)
    } else {
      demoFrame = null
      demoing.value = false
      emit('scratch-end')
    }
  }
  demoFrame = requestAnimationFrame(step)
}

watch(() => props.playing, (isPlaying) => {
  if (!isPlaying) {
    cancelDemo()
    return
  }
  if (demoDone) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    demoDone = true
    return
  }
  demoTimer = setTimeout(() => {
    demoTimer = null
    if (props.playing && !dragging.value) runDemo()
  }, DEMO_DELAY_MS)
})

function onPointerDown(event: PointerEvent) {
  if (!props.playing) return
  cancelDemo()
  dragging.value = true
  hasDragged = false
  lastAngle = angleFromEvent(event)
  lastTime = performance.now()
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  emit('scratch-start')
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value) return
  hasDragged = true

  const angle = angleFromEvent(event)
  const now = performance.now()
  let delta = angle - lastAngle
  if (delta > 180) delta -= 360
  if (delta < -180) delta += 360

  const dt = Math.max(now - lastTime, 1) / 1000
  manualRotation.value += delta

  const deltaSeconds = (delta / 360) * SECONDS_PER_REVOLUTION
  const speed = Math.abs(delta / dt) / DEGREES_PER_SECOND_AT_NORMAL_SPEED
  emit('scratch-move', { deltaSeconds, speed })

  lastAngle = angle
  lastTime = now
}

function endDrag() {
  if (!dragging.value) return
  dragging.value = false
  emit('scratch-end')
}

// The record is the play button: a click on a stopped record starts it, a
// click on a spinning one is "hit me" for another break.
function onClick() {
  if (hasDragged) {
    hasDragged = false
    return
  }
  if (!props.playing) {
    emit('start')
    return
  }
  emit('hit-me')
}

function onToggle() {
  if (props.playing) emit('stop')
  else emit('start')
}

onBeforeUnmount(cancelDemo)
</script>

<template>
  <div class="turntable">
    <div
      class="plinth"
      :class="{ playing }"
    >
      <button
        ref="platter"
        class="platter"
        :class="{ spinning: playing && !dragging && !demoing, inviting: inviting && !playing }"
        type="button"
        :style="dragging || demoing ? { transform: `rotate(${manualRotation}deg)` } : undefined"
        :aria-label="playing ? 'Drag to scratch, click to hit me for another break' : 'Play a break'"
        @click="onClick"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="endDrag"
        @pointercancel="endDrag"
      >
        <div class="grooves" />
        <div class="label" :style="{ backgroundColor: labelColor, '--label-color': labelColor }">
          <span>HIT<br>MEH!</span>
        </div>
        <div class="spindle" />
      </button>

      <!-- Back-and-forth arcs around the platter edge, shown on hover while
           playing: the deck's own visual cue that the record can be dragged. -->
      <svg class="scratch-ring" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <marker id="scratch-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
          </marker>
        </defs>
        <path d="M 8.6 34.5 A 44 44 0 0 1 34.5 8.6" marker-start="url(#scratch-arrow)" marker-end="url(#scratch-arrow)" />
        <path d="M 91.4 65.5 A 44 44 0 0 1 65.5 91.4" marker-start="url(#scratch-arrow)" marker-end="url(#scratch-arrow)" />
      </svg>

      <button
        class="tonearm"
        type="button"
        :aria-label="playing ? 'Lift the needle (stop)' : 'Drop the needle (play)'"
        @click="onToggle"
      >
        <span class="arm-pivot" />
        <span class="arm-rod" />
        <span class="arm-head" />
      </button>

      <button
        class="transport"
        type="button"
        :aria-label="playing ? 'Stop' : 'Start'"
        @click="onToggle"
      >
        <span class="transport-light" />
        START·STOP
      </button>
    </div>
  </div>
</template>

<style scoped>
.turntable {
  display: flex;
  justify-content: center;
}

.plinth {
  position: relative;
  /* Sized by the booth (app.vue) - one variable for every stage piece. */
  width: var(--deck-size, min(70vw, 340px));
  /* Explicit height, not just aspect-ratio: some mobile browsers (iOS
     Safari) don't resolve children's percentage heights against an
     aspect-ratio-derived height, which squashed the round record into an oval. */
  height: var(--deck-size, min(70vw, 340px));
  aspect-ratio: 1;
  /* Cream plinth with a brushed-silver strip along the top edge. */
  background:
    linear-gradient(180deg, #d9d9d9, #f5f5f5 40%, #b5b5b5) top / 100% 3.5% no-repeat,
    radial-gradient(ellipse at 30% 10%, rgba(255, 255, 255, 0.6), transparent 60%),
    linear-gradient(160deg, #fbf0d6, var(--cream) 50%, #dcc89f);
  border-radius: 18px;
  box-shadow:
    0 12px 30px rgba(0, 0, 0, 0.55),
    inset 0 -6px 0 rgba(120, 80, 30, 0.18),
    inset 0 0 0 1px rgba(255, 255, 255, 0.5);
  padding: 8%;
}

.platter {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  border: none;
  padding: 0;
  background: radial-gradient(circle, #222 0%, #0b0b0b 70%, #000 100%);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
  cursor: pointer;
  touch-action: none;
  transition: filter 0.2s;
}

.plinth.playing .platter {
  cursor: grab;
}

.plinth.playing .platter:active {
  cursor: grabbing;
}

.platter:hover {
  filter: brightness(1.15);
}

.platter:focus-visible {
  outline: 3px solid var(--orange);
  outline-offset: 4px;
}

.grooves {
  position: absolute;
  inset: 6%;
  border-radius: 50%;
  background: repeating-radial-gradient(
    circle,
    #1c1c1c 0px,
    #1c1c1c 2px,
    #101010 3px,
    #101010 5px
  );
}

.label {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 40%;
  height: 40%;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.4), 0 2px 6px rgba(0, 0, 0, 0.5);
}

.label span {
  color: #fff;
  font-weight: 900;
  font-size: clamp(0.7rem, 2.2vw, 1.1rem);
  text-align: center;
  line-height: 1.1;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.6);
  letter-spacing: 0.03em;
}

.spindle {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 4%;
  height: 4%;
  transform: translate(-50%, -50%);
  background: #ddd;
  border-radius: 50%;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}

.platter.spinning {
  animation: spin 1.8s linear infinite;
}

.platter.inviting {
  animation: rock 2.6s ease-in-out infinite;
}

.platter.inviting .label {
  animation: glow 2.6s ease-in-out infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes rock {
  0%, 100% { transform: rotate(-7deg); }
  50% { transform: rotate(7deg); }
}

@keyframes glow {
  0%, 100% { box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.4), 0 0 0 0 transparent; }
  50% { box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.4), 0 0 18px 4px var(--label-color); }
}

/* Scratch hint ring */
.scratch-ring {
  position: absolute;
  inset: 2%;
  width: 96%;
  height: 96%;
  pointer-events: none;
  color: rgba(46, 23, 54, 0.45);
  opacity: 0;
  transition: opacity 0.25s;
}

.scratch-ring path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
}

.plinth.playing:hover .scratch-ring {
  opacity: 1;
}

/* Tonearm: rests off the record when stopped, swings onto it when playing. */
.tonearm {
  position: absolute;
  top: 3%;
  right: 2%;
  width: 10%;
  height: 64%;
  padding: 0;
  border: none;
  background: transparent;
  pointer-events: none;
  transform-origin: 50% 7.5%;
  transform: rotate(0deg);
  transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1);
  z-index: 2;
}

.plinth.playing .tonearm {
  transform: rotate(22deg);
}

.tonearm > span {
  position: absolute;
  left: 50%;
  pointer-events: auto;
  cursor: pointer;
}

.arm-pivot {
  top: 0;
  width: 100%;
  /* 10% of the plinth, as a share of the arm's 64%-of-plinth height. */
  height: 15.6%;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #ddd, #777 70%);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.6);
}

.arm-rod {
  top: 7%;
  bottom: 9%;
  width: 18%;
  transform: translateX(-50%);
  border-radius: 3px;
  background: linear-gradient(90deg, #888, #e0e0e0, #888);
  box-shadow: 1px 2px 3px rgba(0, 0, 0, 0.5);
}

.arm-head {
  bottom: 0;
  width: 60%;
  height: 11%;
  transform: translateX(-50%);
  border-radius: 3px;
  background: linear-gradient(180deg, #555, #222);
  box-shadow: 1px 2px 3px rgba(0, 0, 0, 0.6);
}

.tonearm:focus-visible {
  outline: none;
}

.tonearm:focus-visible .arm-pivot {
  outline: 3px solid var(--orange);
  outline-offset: 2px;
}

.tonearm:hover > span {
  filter: brightness(1.15);
}

/* START·STOP transport, in the plinth's bottom-left corner like a real deck. */
.transport {
  position: absolute;
  left: 3%;
  bottom: 3%;
  display: flex;
  align-items: center;
  gap: 0.35em;
  padding: 0.45em 0.7em;
  border: none;
  border-radius: 4px;
  background: linear-gradient(180deg, #f27a2e, var(--orange));
  color: var(--cream);
  font-size: clamp(0.5rem, 1.6vw, 0.65rem);
  font-weight: 900;
  letter-spacing: 0.06em;
  cursor: pointer;
  box-shadow: 0 2px 0 #9a3a0c, 0 3px 6px rgba(0, 0, 0, 0.35);
  transition: transform 0.08s, box-shadow 0.08s, filter 0.15s;
  z-index: 2;
}

.transport:hover {
  filter: brightness(1.08);
}

.transport:active {
  transform: translateY(2px);
  box-shadow: 0 0 0 #9a3a0c, 0 1px 3px rgba(0, 0, 0, 0.35);
}

.transport:focus-visible {
  outline: 3px solid var(--plum);
  outline-offset: 2px;
}

.transport-light {
  width: 0.7em;
  height: 0.7em;
  border-radius: 50%;
  background: #7e1f11;
  box-shadow: inset 0 0 2px rgba(0, 0, 0, 0.6);
  transition: background 0.2s, box-shadow 0.2s;
}

.plinth.playing .transport-light {
  background: #ffd23a;
  box-shadow: 0 0 6px 1px rgba(255, 210, 58, 0.9);
}

@media (prefers-reduced-motion: reduce) {
  .platter.spinning,
  .platter.inviting,
  .platter.inviting .label {
    animation: none;
  }

  .tonearm {
    transition: none;
  }
}
</style>
