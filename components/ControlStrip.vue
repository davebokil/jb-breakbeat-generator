<script lang="ts">
export type FxKey = 'volume' | 'pitch' | 'filter' | 'reverb' | 'compression' | 'overdrive' | 'low' | 'mid' | 'high'
export type FxValues = Record<FxKey, number>

interface FaderDef {
  key: FxKey
  label: string
  min: number
  max: number
  step: number
  format: (value: number) => string
}

interface FaderGroup {
  label: string
  faders: FaderDef[]
}

const percent = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number, digits = 0) => `${v > 0 ? '+' : ''}${v.toFixed(digits)}`
const db = (v: number) => `${signed(v)}dB`

// Grouped like a mixer's sections, so the labels explain what each fader is
// for without any sentences on the page.
export const FADER_GROUPS: FaderGroup[] = [
  {
    label: 'LEVEL',
    faders: [
      { key: 'volume', label: 'VOL', min: 0, max: 1, step: 0.01, format: percent },
      { key: 'pitch', label: 'PITCH', min: -5, max: 5, step: 0.1, format: v => signed(v, 1) },
    ],
  },
  {
    label: 'SWEEP',
    faders: [
      {
        key: 'filter',
        label: 'FILTER',
        min: -1,
        max: 1,
        step: 0.01,
        format: v => (v === 0 ? 'OFF' : `${v > 0 ? 'HP' : 'LP'} ${Math.round(Math.abs(v) * 100)}`),
      },
    ],
  },
  {
    label: 'FX',
    faders: [
      { key: 'reverb', label: 'VERB', min: 0, max: 1, step: 0.01, format: percent },
      { key: 'compression', label: 'COMP', min: 0, max: 1, step: 0.01, format: percent },
      { key: 'overdrive', label: 'DRIVE', min: 0, max: 1, step: 0.01, format: percent },
    ],
  },
  {
    label: 'EQ',
    faders: [
      { key: 'low', label: 'LOW', min: -12, max: 12, step: 1, format: db },
      { key: 'mid', label: 'MID', min: -12, max: 12, step: 1, format: db },
      { key: 'high', label: 'HIGH', min: -12, max: 12, step: 1, format: db },
    ],
  },
]
</script>

<script setup lang="ts">
defineProps<{
  values: FxValues
  playing: boolean
  downloading: boolean
  // Faders dim until there's sound to shape (still usable).
  dormant: boolean
  // Chop mode has no play/stop transport - pads are the play action.
  showTransport: boolean
}>()

const emit = defineEmits<{
  (e: 'update', key: FxKey, value: number): void
  (e: 'reset', key: FxKey): void
  (e: 'play'): void
  (e: 'stop'): void
  (e: 'download'): void
}>()

// Mobile only: the fader bank lives in a bottom sheet toggled from the bar.
const fxOpen = ref(false)

function onInput(key: FxKey, event: Event) {
  emit('update', key, Number((event.target as HTMLInputElement).value))
}
</script>

<template>
  <section class="strip" :class="{ open: fxOpen }" aria-label="Controls">
    <div class="faders" :class="{ dormant }">
      <div v-for="group in FADER_GROUPS" :key="group.label" class="group">
        <div class="group-faders">
          <div v-for="fader in group.faders" :key="fader.key" class="fader">
            <label :for="`fx-${fader.key}`" class="fader-label">{{ fader.label }}</label>
            <input
              :id="`fx-${fader.key}`"
              class="fader-input"
              type="range"
              :min="fader.min"
              :max="fader.max"
              :step="fader.step"
              :value="values[fader.key]"
              title="Double-click to reset"
              @input="onInput(fader.key, $event)"
              @dblclick="emit('reset', fader.key)"
            >
            <span class="fader-value">{{ fader.format(values[fader.key]) }}</span>
          </div>
        </div>
        <span class="group-label">{{ group.label }}</span>
      </div>
    </div>

    <div class="transport" :class="{ empty: !showTransport }">
      <template v-if="showTransport">
        <button
          type="button"
          class="play-toggle"
          :class="{ playing }"
          @click="playing ? emit('stop') : emit('play')"
        >
          {{ playing ? '■ STOP' : '▶ PLAY' }}
        </button>
        <button
          type="button"
          class="download"
          :disabled="!playing || downloading"
          :aria-label="downloading ? 'Rendering download' : 'Download WAV'"
          @click="emit('download')"
        >
          <span aria-hidden="true">{{ downloading ? '…' : '⬇' }}</span>
          <span class="download-text">{{ downloading ? 'RENDERING' : 'WAV' }}</span>
        </button>
      </template>
      <button
        type="button"
        class="fx-toggle"
        :aria-expanded="fxOpen"
        @click="fxOpen = !fxOpen"
      >
        FX <span aria-hidden="true">{{ fxOpen ? '▾' : '▴' }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
/* Desktop: one horizontal console, transport at the left end. */
.strip {
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 1rem;
  padding: 0.9rem 1.2rem 0.7rem;
  border: 2px solid var(--orange);
  border-radius: 16px;
  background: var(--plum);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35);
}

.transport {
  order: -1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.6rem;
  padding-right: 1rem;
  border-right: 2px solid rgba(232, 96, 28, 0.35);
}

.faders {
  display: flex;
  gap: 0.4rem;
  transition: opacity 0.4s;
}

.faders.dormant {
  opacity: 0.45;
}

.faders.dormant:hover,
.faders.dormant:focus-within {
  opacity: 0.9;
}

.group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.3rem;
  padding: 0 0.5rem;
}

.group + .group {
  border-left: 1px dashed rgba(243, 228, 196, 0.2);
}

.group-faders {
  display: flex;
  gap: 0.2rem;
}

.group-label {
  padding-top: 0.25rem;
  border-top: 3px solid var(--mustard);
  color: var(--mustard);
  font-family: var(--display-font);
  font-size: 0.8rem;
  letter-spacing: 0.04em;
  text-align: center;
}

.fader {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  width: 52px;
}

.fader-label {
  color: var(--cream);
  font-size: 0.68rem;
  font-weight: bold;
  letter-spacing: 0.05em;
}

.fader-value {
  color: var(--mustard);
  font-size: 0.68rem;
  font-weight: bold;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* Vertical fader: native range input turned upright (min at the bottom). */
.fader-input {
  writing-mode: vertical-lr;
  direction: rtl;
  width: 30px;
  height: 92px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  touch-action: none;
  -webkit-appearance: none;
  appearance: none;
}

.fader-input::-webkit-slider-runnable-track {
  width: 6px;
  border-radius: 3px;
  background: var(--teal);
}

.fader-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 26px;
  height: 14px;
  margin-left: -10px;
  border: 2px solid var(--plum-deep);
  border-radius: 4px;
  background: linear-gradient(180deg, #ffd27a, var(--mustard) 45%, #c98a1c 55%, var(--mustard));
}

.fader-input::-moz-range-track {
  width: 6px;
  border-radius: 3px;
  background: var(--teal);
}

.fader-input::-moz-range-thumb {
  width: 22px;
  height: 10px;
  border: 2px solid var(--plum-deep);
  border-radius: 4px;
  background: var(--mustard);
}

.fader-input:focus-visible {
  outline: 2px solid var(--cream);
  outline-offset: 2px;
  border-radius: 4px;
}

.play-toggle {
  min-width: 128px;
  padding: 0.7rem 1.2rem;
  border: none;
  border-radius: 50px;
  background: var(--mustard);
  color: var(--plum-deep);
  font-size: 1.15rem;
  font-weight: 900;
  letter-spacing: 0.04em;
  cursor: pointer;
  box-shadow: 0 5px 0 #a8701a, 0 8px 14px rgba(0, 0, 0, 0.4);
  transition: transform 0.1s, box-shadow 0.1s, background 0.15s;
}

.play-toggle.playing {
  background: var(--red);
  color: var(--cream);
  box-shadow: 0 5px 0 #7e1f11, 0 8px 14px rgba(0, 0, 0, 0.4);
}

.play-toggle:active {
  transform: translateY(4px);
  box-shadow: 0 1px 0 #a8701a, 0 3px 6px rgba(0, 0, 0, 0.4);
}

.play-toggle.playing:active {
  box-shadow: 0 1px 0 #7e1f11, 0 3px 6px rgba(0, 0, 0, 0.4);
}

.download {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.45rem 0.9rem;
  border: 2px solid #2fa3a3;
  border-radius: 50px;
  background: transparent;
  color: #5fd0c8;
  font-size: 0.85rem;
  font-weight: 900;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.download:hover:not(:disabled) {
  background: var(--teal);
  color: var(--cream);
}

.download:disabled {
  opacity: 0.4;
  cursor: default;
}

.play-toggle:focus-visible,
.download:focus-visible,
.fx-toggle:focus-visible {
  outline: 3px solid var(--cream);
  outline-offset: 3px;
}

.fx-toggle {
  display: none;
}

/* Chop mode on desktop: no transport, so no empty column and divider. */
.transport.empty {
  display: none;
}

/* Mobile: a fixed bottom bar with the transport, and the faders in a sheet
   that slides up above it - the deck stays visible while you tweak. */
@media (max-width: 899px) {
  .strip {
    position: fixed;
    z-index: 20;
    left: 0;
    right: 0;
    bottom: 0;
    flex-direction: column;
    gap: 0;
    padding: 0;
    border: none;
    border-top: 3px solid var(--orange);
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.5);
  }

  .transport,
  .transport.empty {
    display: flex;
  }

  .transport {
    order: 0;
    flex-direction: row;
    align-items: center;
    padding: 0.6rem 0.9rem calc(0.6rem + env(safe-area-inset-bottom));
    border-right: none;
  }

  .play-toggle {
    flex: 1;
    min-width: 0;
    padding: 0.6rem 1rem;
    font-size: 1rem;
  }

  .download-text {
    display: none;
  }

  .download {
    width: 44px;
    height: 44px;
    padding: 0;
    font-size: 1.1rem;
  }

  .fx-toggle {
    display: block;
    margin-left: auto;
    padding: 0.55rem 1rem;
    border: 2px solid var(--mustard);
    border-radius: 50px;
    background: transparent;
    color: var(--mustard);
    font-family: var(--display-font);
    font-size: 1rem;
    cursor: pointer;
  }

  .strip.open .fx-toggle {
    background: var(--mustard);
    color: var(--plum-deep);
  }

  .faders {
    justify-content: flex-start;
    max-height: 0;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 0 0.6rem;
    transition: max-height 0.3s ease, padding 0.3s ease, opacity 0.4s;
  }

  .strip.open .faders {
    max-height: 190px;
    padding: 0.9rem 0.6rem 0.4rem;
  }

  /* No point dimming a sheet the user just opened. */
  .faders.dormant {
    opacity: 1;
  }

  .fader {
    width: 46px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .faders {
    transition: none;
  }
}
</style>
