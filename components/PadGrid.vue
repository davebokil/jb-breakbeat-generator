<script setup lang="ts">
import type { Slice } from '~/utils/transientDetection'

const props = defineProps<{
  slices: Slice[]
  analyzing: boolean
  // Pad index currently hovered here or on its waveform region - lit up on
  // both so the pad <-> region link is visible.
  hoveredPad?: number | null
}>()

const emit = defineEmits<{
  (e: 'pad-down', padIndex: number): void
  (e: 'hover', padIndex: number | null): void
}>()

// Physical key position (not printed character) so the 2x4 block stays in
// the same place on non-QWERTY layouts.
const PAD_KEY_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyW', 'KeyE', 'KeyR']
const PAD_KEY_LABELS = ['1', '2', '3', '4', 'Q', 'W', 'E', 'R']
const KEY_CODE_TO_PAD = Object.fromEntries(PAD_KEY_CODES.map((code, i) => [code, i]))

const flashing = reactive(new Set<number>())

function triggerPad(padIndex: number) {
  if (props.analyzing || !props.slices[padIndex]) return
  flashing.add(padIndex)
  setTimeout(() => flashing.delete(padIndex), 120)
  emit('pad-down', padIndex)
}

function onKeydown(event: KeyboardEvent) {
  // OS key-repeat would otherwise re-trigger dozens of times while a key is
  // held - a fresh tap of the same key should still retrigger normally.
  if (event.repeat) return
  if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return
  const padIndex = KEY_CODE_TO_PAD[event.code]
  if (padIndex === undefined) return
  event.preventDefault()
  triggerPad(padIndex)
}

// Attached to window (not this component's root) so pad hits fire regardless
// of current DOM focus, like an instrument shortcut. Only mounted while chop
// mode is active (this component is swapped out via v-if in app.vue), so no
// mode guard is needed here.
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="pad-grid">
    <div class="pads">
      <button
        v-for="(label, i) in PAD_KEY_LABELS"
        :key="i"
        type="button"
        class="pad"
        :class="{ lit: flashing.has(i), linked: hoveredPad === i && !!slices[i] }"
        :style="{ '--slice-color': sliceColor(i) }"
        :disabled="analyzing || !slices[i]"
        :aria-label="slices[i] ? `Pad ${i + 1}, key ${label}` : `Pad ${i + 1} (no slice detected)`"
        @pointerdown="triggerPad(i)"
        @pointerenter="emit('hover', i)"
        @pointerleave="emit('hover', null)"
      >
        <span class="pad-led" />
        <span class="pad-number">{{ i + 1 }}</span>
        <span class="pad-key">{{ label }}</span>
      </button>
      <div v-if="analyzing" class="analyzing-overlay">ANALYZING…</div>
    </div>
  </div>
</template>

<style scoped>
.pad-grid {
  display: flex;
  justify-content: center;
}

.pads {
  position: relative;
  width: var(--deck-size, min(70vw, 340px));
  /* Explicit height, not just aspect-ratio - see Turntable.vue's .plinth. */
  height: var(--deck-size, min(70vw, 340px));
  aspect-ratio: 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: 0.4rem;
  padding: 8%;
  background:
    radial-gradient(ellipse at 30% 10%, rgba(255, 255, 255, 0.18), transparent 60%),
    linear-gradient(160deg, #2a9393, var(--teal) 50%, var(--teal-dark));
  border-radius: 18px;
  box-shadow:
    0 12px 30px rgba(0, 0, 0, 0.55),
    inset 0 -6px 0 rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.pad {
  position: relative;
  border: none;
  border-radius: 7px;
  background: linear-gradient(180deg, #fbf0d6, #dcc89f);
  color: var(--plum);
  cursor: pointer;
  touch-action: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.7),
    inset 0 -3px 4px rgba(0, 0, 0, 0.15),
    0 2px 4px rgba(0, 0, 0, 0.45),
    0 0 0 1px rgba(0, 0, 0, 0.35);
  transition: filter 0.1s, transform 0.05s, box-shadow 0.1s;
}

.pad:not(:disabled):hover {
  filter: brightness(1.05);
}

.pad:not(:disabled):active,
.pad.lit {
  transform: scale(0.96);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.7),
    inset 0 -3px 4px rgba(0, 0, 0, 0.15),
    0 0 0 3px var(--slice-color),
    0 0 14px 2px var(--slice-color);
}

.pad.linked {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.7),
    inset 0 -3px 4px rgba(0, 0, 0, 0.15),
    0 0 0 2px var(--slice-color);
}

.pad-led {
  position: absolute;
  top: 8%;
  left: 50%;
  width: 30%;
  height: 6%;
  min-height: 3px;
  transform: translateX(-50%);
  border-radius: 2px;
  background: var(--slice-color);
  opacity: 0.85;
}

.pad.lit .pad-led {
  opacity: 1;
  box-shadow: 0 0 6px 1px var(--slice-color);
}

.pad:not(:disabled):focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
}

.pad:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.pad-number {
  font-size: clamp(0.9rem, 3vw, 1.3rem);
  font-weight: 900;
}

.pad-key {
  font-size: clamp(0.6rem, 2vw, 0.8rem);
  font-weight: bold;
  letter-spacing: 0.05em;
  color: #8a6a4a;
}

/* Keyboard shortcuts mean nothing on a touch screen. */
@media (hover: none) {
  .pad-key {
    display: none;
  }
}

.analyzing-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  background: rgba(0, 0, 0, 0.6);
  color: #e8e8e8;
  font-weight: bold;
  letter-spacing: 0.1em;
  font-size: clamp(0.9rem, 3vw, 1.2rem);
}
</style>
