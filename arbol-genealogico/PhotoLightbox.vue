<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{ urls: string[]; startIndex?: number }>()
const emit = defineEmits<{ close: [] }>()

const index = ref(props.startIndex ?? 0)
const zoomed = ref(false)
const origin = ref('center center')

const currentUrl = computed(() => props.urls[index.value])

function toggleZoom(e: MouseEvent) {
  if (!zoomed.value) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    origin.value = `${x}% ${y}%`
  }
  zoomed.value = !zoomed.value
}

function next() {
  zoomed.value = false
  index.value = (index.value + 1) % props.urls.length
}
function prev() {
  zoomed.value = false
  index.value = (index.value - 1 + props.urls.length) % props.urls.length
}

watch(
  () => props.startIndex,
  (v) => {
    if (v !== undefined) index.value = v
  },
)
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <button class="close" @click="emit('close')" aria-label="Cerrar">✕</button>

    <button v-if="urls.length > 1" class="nav prev" @click.stop="prev" aria-label="Anterior">‹</button>

    <div class="stage" @click="toggleZoom">
      <img
        :src="currentUrl"
        alt=""
        :class="{ zoomed }"
        :style="{ transformOrigin: origin }"
      />
    </div>

    <button v-if="urls.length > 1" class="nav next" @click.stop="next" aria-label="Siguiente">›</button>

    <p v-if="urls.length > 1" class="counter">{{ index + 1 }} / {{ urls.length }}</p>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(10, 9, 7, 0.96);
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
}
.stage {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: zoom-in;
}
.stage img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transition: transform 0.25s ease;
}
.stage img.zoomed {
  transform: scale(2.2);
  cursor: zoom-out;
}
.close {
  position: absolute;
  top: 16px;
  right: 16px;
  background: rgba(255, 255, 255, 0.1);
  color: white;
  border: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  font-size: 1.1rem;
  cursor: pointer;
  z-index: 2;
}
.nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  background: rgba(255, 255, 255, 0.1);
  color: white;
  border: none;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  font-size: 1.6rem;
  cursor: pointer;
  z-index: 2;
}
.nav.prev {
  left: 12px;
}
.nav.next {
  right: 12px;
}
.counter {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  color: rgba(255, 255, 255, 0.8);
  font-size: 0.8rem;
  font-family: var(--font-mono);
}
</style>
