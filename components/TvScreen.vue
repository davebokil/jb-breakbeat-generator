<script setup lang="ts">
const props = withDefaults(defineProps<{
  gif: string | null
  playing: boolean
  recordName?: string
  pitch?: number
  reverb?: number
  overdrive?: number
  filter?: number
  low?: number
  mid?: number
  high?: number
  // Full-viewport, nearly transparent background version of the screen -
  // same gif and video effects, no TV cabinet.
  backdrop?: boolean
}>(), {
  recordName: 'breakbeat',
  pitch: 0,
  reverb: 0,
  overdrive: 0,
  filter: 0,
  low: 0,
  mid: 0,
  high: 0,
  backdrop: false,
})

const emit = defineEmits<{
  (e: 'activate'): void
}>()

const canvasEl = ref<HTMLCanvasElement | null>(null)
const showScreen = computed(() => props.playing && !!props.gif)

const player = useGifPlayer(() => canvasEl.value)

// Pitch doubles/halves playback speed per +/-2.5 semitones, echoing the
// classic "speeding up tape raises pitch" association rather than a literal
// audio-rate link (pitch only detunes the audio, it doesn't change tempo).
const speed = computed(() => 2 ** (props.pitch / 2.5))

watch(speed, value => player.setSpeed(value), { immediate: true })
watch(() => props.reverb, value => player.setEcho(value), { immediate: true })
watch(() => props.overdrive, value => player.setGrain(value), { immediate: true })
watch(() => props.filter, value => player.setFilter(value), { immediate: true })
watch(() => props.low, value => player.setLowGain(value), { immediate: true })
watch(() => props.mid, value => player.setMidGain(value), { immediate: true })
watch(() => props.high, value => player.setHighGain(value), { immediate: true })

watch(
  [() => props.playing, () => props.gif],
  ([isPlaying, gif]) => {
    if (isPlaying && gif) {
      player.load(gif)
    } else {
      player.stop()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => player.stop())
</script>

<template>
  <div v-if="backdrop" class="backdrop" :class="{ on: showScreen }" aria-hidden="true">
    <canvas ref="canvasEl" class="backdrop-gif" />
  </div>
  <div v-else class="tv">
    <div class="antenna">
      <span class="rod left" />
      <span class="rod right" />
    </div>

    <div class="cabinet">
      <div class="screen">
        <canvas
          v-show="showScreen"
          ref="canvasEl"
          role="img"
          :aria-label="`${recordName} breakbeat gif`"
          class="screen-gif"
        />
        <!-- Idle static doubles as a play button: the screen is the second
             thing people click on a cold visit. -->
        <button v-if="!showScreen" type="button" class="static" aria-label="Play a break" @click="emit('activate')">
          <span class="no-signal">NO SIGNAL</span>
        </button>
        <div class="scanlines" />
      </div>
      <div class="side-panel" aria-hidden="true">
        <span class="knob" />
        <span class="knob small" />
        <span class="grille" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.8s ease;
}

.backdrop.on {
  opacity: 0.16;
}

.backdrop-gif {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  /* Soften it into texture rather than a picture competing with the booth. */
  filter: blur(1px) saturate(1.2);
}

/* Fade the edges into the page so the backdrop has no hard borders. */
.backdrop::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 45%, transparent 35%, var(--plum-deep) 95%);
}

@media (prefers-reduced-motion: reduce) {
  .backdrop {
    transition: none;
  }
}

.tv {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: var(--tv-w, min(90vw, 480px));
}

.antenna {
  position: relative;
  width: 100%;
  height: 40px;
}

.rod {
  position: absolute;
  bottom: 0;
  width: 4px;
  height: 40px;
  background: var(--chrome);
  border-radius: 2px;
}

.rod::before {
  content: '';
  position: absolute;
  top: -4px;
  left: 50%;
  width: 9px;
  height: 9px;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #fff, #999 70%);
}

.rod.left {
  left: 42%;
  transform: rotate(-25deg);
  transform-origin: bottom center;
}

.rod.right {
  right: 42%;
  transform: rotate(25deg);
  transform-origin: bottom center;
}

/* Space-age orange plastic cabinet. */
.cabinet {
  position: relative;
  width: 100%;
  background:
    radial-gradient(ellipse at 25% 0%, rgba(255, 255, 255, 0.35), transparent 55%),
    linear-gradient(160deg, #f27a2e, var(--orange) 45%, #b8440f);
  border-radius: 28px;
  padding: 4% 4% 5%;
  box-shadow:
    0 14px 34px rgba(0, 0, 0, 0.55),
    inset 0 -6px 0 rgba(0, 0, 0, 0.18),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
  display: flex;
  gap: 4%;
  align-items: center;
}

.screen {
  position: relative;
  flex: 1;
  aspect-ratio: 4 / 3;
  background: #000;
  border-radius: 18px;
  overflow: hidden;
  border: 6px solid var(--cream);
  box-shadow: inset 0 0 14px 5px rgba(0, 0, 0, 0.85), 0 2px 0 rgba(0, 0, 0, 0.25);
}

.side-panel {
  flex: none;
  width: 13%;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8%;
  padding: 4% 0;
}

.knob {
  width: 78%;
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    linear-gradient(90deg, transparent 46%, #555 46% 54%, transparent 54%),
    radial-gradient(circle at 35% 30%, #fff, #c8c8c8 45%, #7a7a7a 80%);
  box-shadow: 0 3px 5px rgba(0, 0, 0, 0.45), inset 0 0 0 2px rgba(0, 0, 0, 0.15);
}

.knob.small {
  width: 58%;
  transform: rotate(40deg);
}

.grille {
  flex: 1;
  width: 70%;
  border-radius: 6px;
  background: repeating-linear-gradient(
    180deg,
    rgba(60, 20, 0, 0.55) 0 3px,
    transparent 3px 7px
  );
}

.screen-gif {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.static {
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  background-image: repeating-linear-gradient(
      0deg,
      #222 0px,
      #222 1px,
      #444 2px,
      #111 3px
    ),
    repeating-linear-gradient(90deg, #333 0px, #111 2px);
  background-size: 3px 3px;
  animation: noise 0.2s steps(2) infinite;
}

.static:focus-visible {
  outline: 3px solid var(--mustard);
  outline-offset: -3px;
}

.static:hover .no-signal {
  background: rgba(0, 0, 0, 0.75);
}

.no-signal {
  color: #eee;
  font-weight: bold;
  letter-spacing: 0.1em;
  text-shadow: 0 0 6px rgba(0, 0, 0, 0.9);
  background: rgba(0, 0, 0, 0.5);
  padding: 4px 10px;
  border-radius: 4px;
}

.scanlines {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(
    to bottom,
    rgba(0, 0, 0, 0.15) 0px,
    rgba(0, 0, 0, 0.15) 1px,
    transparent 2px,
    transparent 3px
  );
  mix-blend-mode: multiply;
}

@media (prefers-reduced-motion: reduce) {
  .static {
    animation: none;
  }
}
</style>
