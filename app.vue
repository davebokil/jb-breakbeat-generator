<script setup lang="ts">
import type { FxKey, FxValues } from '~/components/ControlStrip.vue'

const { records, pickTrack, pickGif, pickLabelColor } = useBreakbeats()
const loopPlayer = useLoopPlayer()
const {
  play,
  stop,
  setVolume,
  setPitch,
  setReverb,
  setCompression,
  setOverdrive,
  setLowGain,
  setMidGain,
  setHighGain,
  setFilter,
  beginScratch,
  scratchBy,
  endScratch,
  renderMix,
} = loopPlayer
const chopPad = useChopPad(loopPlayer)
// Destructured (not accessed as chopPad.slices) so Vue's template ref
// unwrapping applies - a ref nested inside a plain object doesn't unwrap.
const {
  slices: chopSlices,
  analyzing: chopAnalyzing,
  sliceMode: chopSliceMode,
  candidateOnsets: chopCandidateOnsets,
  peaks: chopPeaks,
  duration: chopDuration,
} = chopPad

const stageMode = ref<'scratch' | 'chop'>('scratch')
const playing = ref(false)
const activeRecord = ref(records[0])
const currentTrack = ref<string | null>(null)
const currentGif = ref<string | null>(null)
// Deterministic (not pickLabelColor's Math.random pick) so the server-rendered
// HTML and the client's pre-hydration render agree - randomizing this at
// setup-time caused a hydration mismatch, since SSR and client renders would
// each roll their own random color. Randomized for real once mounted, since
// that only ever runs client-side, after hydration has already reconciled.
const labelColor = ref(activeRecord.value.labelColors[0])
const errorMessage = ref('')
// Every fader's current value, keyed like ControlStrip's FADER_GROUPS.
const FX_DEFAULTS: FxValues = {
  volume: 0.8,
  pitch: 0,
  filter: 0,
  reverb: 0,
  compression: 0,
  overdrive: 0,
  low: 0,
  mid: 0,
  high: 0,
}
const fx = reactive<FxValues>({ ...FX_DEFAULTS })
const FX_SETTERS: Record<FxKey, (value: number) => void> = {
  volume: setVolume,
  pitch: setPitch,
  filter: setFilter,
  reverb: setReverb,
  compression: setCompression,
  overdrive: setOverdrive,
  low: setLowGain,
  mid: setMidGain,
  high: setHighGain,
}
const downloading = ref(false)
// False until the visitor first starts something - drives the idle "touch
// me" cues (rocking record) that stand in for on-page instructions.
const hasPlayed = ref(false)
// Shared between PadGrid and WaveformEditor so pad N and region N light up
// together: hovered = pointer over either one, active = pad just hit.
const hoveredPad = ref<number | null>(null)
const activePad = ref<number | null>(null)
let activePadTimer: ReturnType<typeof setTimeout> | null = null
// Trying the gif as a faint full-page backdrop instead of on the TV. The TV
// is only hidden, not removed - flip this back to true to restore it.
const SHOW_TV = false

// TvScreen's playing prop doubles as "should the gif be visible/animating" -
// true for turntable playback, and also true once chop mode has a loaded,
// chopped track ready, since chop mode has no separate play/stop transport.
const screenActive = computed(() => playing.value || (stageMode.value === 'chop' && chopSlices.value.length > 0))

function onFxUpdate(key: FxKey, value: number) {
  fx[key] = value
  FX_SETTERS[key](value)
}

// Double-clicking a fader snaps it back to its default - lets you quickly
// clear one effect without dragging it back by hand.
function onFxReset(key: FxKey) {
  onFxUpdate(key, FX_DEFAULTS[key])
}

async function startPlaying(track: string, gif: string) {
  errorMessage.value = ''
  currentTrack.value = track
  currentGif.value = gif
  try {
    await play(track)
    playing.value = true
    hasPlayed.value = true
  } catch (err) {
    playing.value = false
    errorMessage.value = "Couldn't play that breakbeat, try again."
    console.error(err)
  }
}

function onPlay() {
  if (!activeRecord.value.tracks.length || !activeRecord.value.gifs.length) {
    errorMessage.value = `${activeRecord.value.name} doesn't have any breaks loaded yet.`
    return
  }
  // Exclude the last-played track/gif so replaying after a stop
  // doesn't repeat the same combo back to back.
  const track = pickTrack(activeRecord.value, currentTrack.value ?? undefined)
  const gif = pickGif(activeRecord.value, currentGif.value ?? undefined)
  labelColor.value = pickLabelColor(activeRecord.value, labelColor.value)
  startPlaying(track, gif)
}

function onHitMe() {
  if (!playing.value) return
  onPlay()
}

function onSelectRecord(id: string) {
  if (id === activeRecord.value.id) return
  const record = records.find(r => r.id === id)
  if (!record) return

  // Swapping records mid-play keeps the music going on the new record,
  // like dropping a new disc on a running deck.
  const wasPlaying = playing.value
  if (wasPlaying) onStop()

  activeRecord.value = record
  currentTrack.value = null
  currentGif.value = null
  labelColor.value = pickLabelColor(record)
  errorMessage.value = ''

  chopPad.reset()
  if (stageMode.value === 'chop') analyzeCurrentTrackForChop()
  else if (wasPlaying) onPlay()
}

function onTvActivate() {
  if (stageMode.value === 'scratch' && !playing.value) onPlay()
}

// Picks a track/gif for the active record if chop mode doesn't already have
// one loaded (mirrors onPlay's random-excluding-previous picks), then runs
// transient detection on it.
async function analyzeCurrentTrackForChop() {
  if (!currentTrack.value) {
    if (!activeRecord.value.tracks.length || !activeRecord.value.gifs.length) {
      errorMessage.value = `${activeRecord.value.name} doesn't have any breaks loaded yet.`
      return
    }
    currentTrack.value = pickTrack(activeRecord.value)
    currentGif.value = pickGif(activeRecord.value)
    labelColor.value = pickLabelColor(activeRecord.value, labelColor.value)
  }
  try {
    await chopPad.analyzeTrack(currentTrack.value)
  } catch (err) {
    errorMessage.value = "Couldn't analyze that breakbeat, try again."
    console.error(err)
  }
}

// Chop mode has no explicit PLAY button - pads go live as soon as analysis
// resolves, matching real hardware where pressing a pad is the play action.
function setStageMode(mode: 'scratch' | 'chop') {
  if (stageMode.value === mode) return
  stageMode.value = mode
  errorMessage.value = ''
  if (mode === 'chop') {
    hasPlayed.value = true
    onStop()
    analyzeCurrentTrackForChop()
  }
}

function onPadDown(padIndex: number) {
  chopPad.triggerPad(padIndex)
  const slice = chopSlices.value[padIndex]
  if (!slice) return
  activePad.value = padIndex
  if (activePadTimer) clearTimeout(activePadTimer)
  activePadTimer = setTimeout(() => {
    activePad.value = null
  }, Math.max(150, (slice.end - slice.start) * 1000))
}

function onSliceModeChange(mode: 'transient' | 'equal') {
  chopPad.setSliceMode(mode)
}

function onSetBoundaries(times: number[]) {
  chopPad.setManualBoundaries(times)
}

function onScratchStart() {
  beginScratch()
}

function onScratchMove(payload: { deltaSeconds: number, speed: number }) {
  scratchBy(payload.deltaSeconds, payload.speed)
}

function onScratchEnd() {
  endScratch()
}

function onStop() {
  stop()
  playing.value = false
}

async function onDownload() {
  if (!currentTrack.value || downloading.value) return
  downloading.value = true
  errorMessage.value = ''
  try {
    const buffer = await renderMix(currentTrack.value)
    const blob = audioBufferToWav(buffer)
    const trackName = currentTrack.value.split('/').pop()?.replace(/\.\w+$/, '') ?? 'breakbeat'
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${trackName}-breakbeat-mix.wav`
    link.click()
    URL.revokeObjectURL(url)
  } catch (err) {
    errorMessage.value = "Couldn't render that download, try again."
    console.error(err)
  } finally {
    downloading.value = false
  }
}

onMounted(() => {
  // Client-only, so this never disagrees with what the server rendered.
  labelColor.value = pickLabelColor(activeRecord.value)
})

onBeforeUnmount(() => {
  stop()
  chopPad.reset()
  if (activePadTimer) clearTimeout(activePadTimer)
})
</script>

<template>
  <div class="page">
    <TvScreen
      v-if="!SHOW_TV"
      backdrop
      :gif="currentGif"
      :playing="screenActive"
      :record-name="activeRecord.name"
      :pitch="fx.pitch"
      :reverb="fx.reverb"
      :overdrive="fx.overdrive"
      :filter="fx.filter"
      :low="fx.low"
      :mid="fx.mid"
      :high="fx.high"
    />
    <header class="header">
      <h1 class="title" :class="{ flashing: screenActive }" :style="{ '--label-color': labelColor }">
        {{ activeRecord.title }}
      </h1>
      <div class="title-stripes" aria-hidden="true" />
    </header>

    <!-- The booth reads in signal-chain order: pick a record (crate), play
         it (deck), shape it (control strip), watch it (TV). -->
    <main class="booth" :class="[stageMode, { 'no-tv': !SHOW_TV }]">
      <RecordCrate class="booth-crate" :records="records" :active-id="activeRecord.id" @select="onSelectRecord" />

      <div class="deck booth-deck" :class="stageMode">
        <!-- Tabs sit on the instrument itself (level with the TV's antenna)
             so they read as "swap this instrument", not as a page setting. -->
        <div class="deck-tabs" role="tablist" aria-label="Instrument">
          <button
            type="button"
            role="tab"
            class="deck-tab"
            :class="{ active: stageMode === 'scratch' }"
            :aria-selected="stageMode === 'scratch'"
            @click="setStageMode('scratch')"
          >
            SCRATCH
          </button>
          <button
            type="button"
            role="tab"
            class="deck-tab"
            :class="{ active: stageMode === 'chop' }"
            :aria-selected="stageMode === 'chop'"
            @click="setStageMode('chop')"
          >
            CHOP
          </button>
        </div>
        <Turntable
          v-if="stageMode === 'scratch'"
          :playing="playing"
          :label-color="labelColor"
          :inviting="!hasPlayed"
          @start="onPlay"
          @stop="onStop"
          @hit-me="onHitMe"
          @scratch-start="onScratchStart"
          @scratch-move="onScratchMove"
          @scratch-end="onScratchEnd"
        />
        <PadGrid
          v-else
          :slices="chopSlices"
          :analyzing="chopAnalyzing"
          :hovered-pad="hoveredPad"
          @pad-down="onPadDown"
          @hover="hoveredPad = $event"
        />
      </div>

      <TvScreen
        v-if="SHOW_TV"
        class="booth-tv"
        :gif="currentGif"
        :playing="screenActive"
        :record-name="activeRecord.name"
        :pitch="fx.pitch"
        :reverb="fx.reverb"
        :overdrive="fx.overdrive"
        :filter="fx.filter"
        :low="fx.low"
        :mid="fx.mid"
        :high="fx.high"
        @activate="onTvActivate"
      />

      <WaveformEditor
        v-if="stageMode === 'chop'"
        class="booth-wave"
        :peaks="chopPeaks"
        :duration="chopDuration"
        :candidate-onsets="chopCandidateOnsets"
        :slices="chopSlices"
        :analyzing="chopAnalyzing"
        :slice-mode="chopSliceMode"
        :hovered-pad="hoveredPad"
        :active-pad="activePad"
        @set-boundaries="onSetBoundaries"
        @slice-mode="onSliceModeChange"
        @hover="hoveredPad = $event"
      />

      <p v-if="errorMessage" class="error booth-error">{{ errorMessage }}</p>

      <ControlStrip
        class="booth-strip"
        :values="fx"
        :playing="playing"
        :downloading="downloading"
        :dormant="!screenActive"
        :show-transport="stageMode === 'scratch'"
        @update="onFxUpdate"
        @reset="onFxReset"
        @play="onPlay"
        @stop="onStop"
        @download="onDownload"
      />
    </main>

    <footer class="about">
      <p class="intro">
        A free browser-based breakbeat generator. Instantly generate classic breaks, scratch them on a virtual turntable, and add reverb, tape saturation, compression, and pitch effects that shape both the audio and the video, then export your finished break.
      </p>
      <p class="credit">
        created with &#x2665; by
        <a href="http://davebokil.com/" target="_blank" rel="noopener">dave bokil</a>
      </p>
    </footer>
  </div>
</template>

<style scoped>
.page {
  position: relative;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.6rem;
  padding: 2.6rem 1.5rem 2rem;
  text-align: center;
  /* clip, not hidden: a hidden-overflow box can still be scrolled by focus or
     scrollIntoView, which pushed the header off-screen with no way back. */
  overflow: hidden;
  overflow: clip;
  isolation: isolate;
}

/* Racing stripes across the top of the page. */
.page::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 14px;
  background: var(--stripes);
}

/* Faint sunburst behind the booth, fading out toward the edges. */
.page::after {
  content: '';
  position: absolute;
  z-index: -1;
  top: 2%;
  left: 50%;
  width: 1600px;
  height: 1600px;
  transform: translateX(-50%);
  background: repeating-conic-gradient(
    from 0deg at 50% 50%,
    rgba(232, 96, 28, 0.09) 0deg 5deg,
    transparent 5deg 12deg,
    rgba(242, 177, 52, 0.06) 12deg 17deg,
    transparent 17deg 24deg
  );
  -webkit-mask-image: radial-gradient(circle at 50% 50%, #000 0%, transparent 55%);
  mask-image: radial-gradient(circle at 50% 50%, #000 0%, transparent 55%);
  pointer-events: none;
}

.header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.7rem;
}

.title {
  font-family: var(--display-font);
  font-size: clamp(1.4rem, 2.7vw, 2.4rem);
  font-weight: normal;
  line-height: 1.15;
  letter-spacing: 0.01em;
  max-width: 1100px;
  margin: 0;
  color: var(--cream);
  text-shadow: 2px 2px 0 var(--label-color), 4px 4px 0 var(--orange);
  transition: text-shadow 0.3s;
}

.title.flashing {
  animation: flash 1.6s infinite;
}

.title-stripes {
  width: min(260px, 50vw);
  height: 8px;
  border-radius: 2px;
  background: var(--stripes);
}

/* ---- Booth: desktop ---------------------------------------------------- */
.booth {
  /* One size drives the whole stage, from whichever of viewport height or
     width is tighter - so crate, deck, TV and the control strip fit on one
     laptop screen. The TV is ~1.51x as wide as the deck so its cabinet ends
     up exactly as tall as the deck. */
  --stage-h: clamp(220px, min(42vh, calc((100vw - 340px) / 2.55)), 400px);
  --deck-size: var(--stage-h);
  --tv-w: calc(var(--stage-h) * 1.51);
  --tabs-h: 40px;
  --sleeve: clamp(64px, calc(var(--stage-h) * 0.27), 104px);

  display: grid;
  grid-template-columns: auto auto auto;
  grid-template-areas:
    'crate deck tv'
    'wave  wave wave'
    'error error error'
    'strip strip strip';
  justify-content: center;
  align-items: end;
  column-gap: 2rem;
  row-gap: 1.4rem;
  width: 100%;
}

.booth-crate {
  grid-area: crate;
  height: var(--stage-h);
}

.booth-deck {
  grid-area: deck;
}

.booth-tv {
  grid-area: tv;
}

.booth-wave {
  grid-area: wave;
  justify-self: center;
}

.booth-error {
  grid-area: error;
  margin: 0;
}

.booth-strip {
  grid-area: strip;
  justify-self: center;
}

.deck {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.deck-tabs {
  display: flex;
  align-items: flex-end;
  gap: 0.3rem;
  height: var(--tabs-h);
}

.deck-tab {
  padding: 0.35rem 1.1rem 0.25rem;
  border: none;
  border-radius: 12px 12px 0 0;
  background: var(--plum);
  color: rgba(243, 228, 196, 0.6);
  font-family: var(--display-font);
  font-size: 0.9rem;
  letter-spacing: 0.03em;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, padding 0.15s;
}

.deck-tab:hover:not(.active) {
  color: var(--cream);
  background: #3d1f47;
}

.deck-tab.active {
  padding-top: 0.5rem;
  background: var(--cream);
  color: var(--orange);
  cursor: default;
}

.deck.chop .deck-tab.active {
  background: var(--teal);
  color: var(--cream);
}

.deck-tab:focus-visible {
  outline: 3px solid var(--mustard);
  outline-offset: 2px;
}

/* Without the TV the deck gets the room: crate | deck, bigger stage. */
.booth.no-tv {
  --stage-h: clamp(240px, min(48vh, calc(100vw - 420px)), 460px);
  /* Flexible gutters soak up the strip's extra width - otherwise the strip
     (wider than crate + deck) stretches the crate's auto column. */
  grid-template-columns: 1fr auto auto 1fr;
  grid-template-areas:
    '.     crate deck  .'
    'wave  wave  wave  wave'
    'error error error error'
    'strip strip strip strip';
}

/* ---- Booth: mobile ----------------------------------------------------- */
@media (max-width: 899px) {
  .page {
    gap: 1.1rem;
    padding: 2rem 1rem 6.5rem; /* room for the fixed transport bar */
  }

  .title {
    font-size: clamp(1.15rem, 5.6vw, 1.8rem);
  }

  .booth {
    /* TV + crate share the top row so the deck is on the first screen. */
    --deck-size: min(calc(100vw - 2rem), 440px);
    --tv-w: 100%;
    --sleeve: clamp(56px, 17vw, 80px);

    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      'tv    crate'
      'deck  deck'
      'wave  wave'
      'error error';
    column-gap: 0.8rem;
    row-gap: 1rem;
    max-width: 440px;
  }

  .booth-crate {
    height: auto;
  }

  /* The strip is position: fixed on mobile; grid alignment still applies to
     fixed boxes and would shrink-wrap it instead of spanning left:0-right:0. */
  .booth-strip {
    justify-self: stretch;
  }

  /* No TV: the crate becomes a row of sleeves above the deck. */
  .booth.no-tv {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'crate'
      'deck'
      'wave'
      'error';
    --sleeve: clamp(56px, 18vw, 76px);
  }

  .booth.no-tv .booth-crate {
    justify-self: center;
    padding: 0.7rem 1.2rem 0.9rem 2rem;
  }

  .booth.no-tv .booth-crate :deep(.sleeves) {
    flex-direction: row;
    gap: 1.6rem;
  }
}

/* ---- Below the booth --------------------------------------------------- */
.about {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  margin-top: auto;
  padding-top: 1rem;
}

.intro {
  max-width: 560px;
  margin: 0;
  color: rgba(243, 228, 196, 0.6);
  font-size: 0.85rem;
  line-height: 1.5;
}

.error {
  color: #ff8a6b;
  font-weight: bold;
}

.credit {
  color: rgba(243, 228, 196, 0.6);
  font-size: 0.85rem;
  margin: 0;
}

.credit a {
  color: var(--mustard);
}
</style>
