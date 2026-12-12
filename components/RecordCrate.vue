<script setup lang="ts">
import type { BreakbeatRecord } from '~/composables/useBreakbeats'

defineProps<{
  records: BreakbeatRecord[]
  activeId: string
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
}>()

function onSelect(record: BreakbeatRecord, activeId: string) {
  if (record.id === activeId) return
  emit('select', record.id)
}
</script>

<template>
  <div class="crate" role="group" aria-label="Record crate">
    <ul class="sleeves">
      <li v-for="record in records" :key="record.id">
        <!-- Each record is a sleeve; the active one is pulled out, with its
             disc sliding out toward the turntable. -->
        <button
          type="button"
          class="sleeve"
          :class="{ active: record.id === activeId }"
          :aria-pressed="record.id === activeId"
          :style="{ '--label-color': record.labelColors[0] }"
          @click="onSelect(record, activeId)"
        >
          <span class="disc" aria-hidden="true">
            <span class="disc-label" />
          </span>
          <span class="cover">
            <span class="name">{{ record.name }}</span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.crate {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem 1rem 0.8rem;
  /* Teal-painted crate with an orange/mustard band across the front. */
  background:
    linear-gradient(180deg, transparent 0 calc(100% - 22px), var(--orange) calc(100% - 22px) calc(100% - 14px), var(--mustard) calc(100% - 14px) calc(100% - 6px), transparent calc(100% - 6px)),
    linear-gradient(160deg, #2a9393, var(--teal) 50%, var(--teal-dark));
  border-radius: 14px;
  box-shadow:
    0 12px 30px rgba(0, 0, 0, 0.55),
    inset 0 -6px 0 rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.sleeves {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  list-style: none;
  margin: 0;
  padding: 0 0 18px;
}

.sleeve {
  position: relative;
  display: block;
  width: var(--sleeve, 104px);
  /* Explicit height, not just aspect-ratio - see Turntable.vue's .plinth. */
  height: var(--sleeve, 104px);
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}

.cover {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: flex-end;
  padding: 0.5rem;
  border-radius: 4px;
  background:
    radial-gradient(circle at 70% 30%, var(--label-color) 0 18%, transparent 19%),
    linear-gradient(150deg, color-mix(in srgb, var(--label-color) 55%, #111), #111 85%);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.12);
  transition: transform 0.25s, box-shadow 0.25s, filter 0.15s;
}

.name {
  color: #fff;
  font-size: clamp(0.58rem, calc(var(--sleeve, 104px) * 0.07), 0.72rem);
  font-weight: bold;
  line-height: 1.2;
  text-align: left;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
}

.disc {
  position: absolute;
  top: 6%;
  left: 6%;
  width: 88%;
  height: 88%;
  border-radius: 50%;
  background: repeating-radial-gradient(circle, #1c1c1c 0 2px, #0c0c0c 3px 4px);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  transform: translateX(0);
  transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.disc-label {
  width: 36%;
  height: 36%;
  border-radius: 50%;
  background: var(--label-color);
}

.sleeve:not(.active):hover .cover {
  filter: brightness(1.15);
  transform: translateX(-3px);
}

.sleeve:not(.active):hover .disc {
  transform: translateX(-14%);
}

.sleeve.active {
  cursor: default;
}

.sleeve.active .cover {
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.6), 0 0 0 3px var(--mustard);
}

.sleeve.active .disc {
  transform: translateX(-38%);
}

.sleeve:focus-visible {
  outline: none;
}

.sleeve:focus-visible .cover {
  box-shadow: 0 0 0 3px var(--cream);
}

@media (prefers-reduced-motion: reduce) {
  .cover,
  .disc {
    transition: none;
  }
}
</style>
