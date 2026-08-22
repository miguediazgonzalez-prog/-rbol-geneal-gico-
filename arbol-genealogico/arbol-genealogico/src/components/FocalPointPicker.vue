<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ imageUrl: string; initialX?: number; initialY?: number }>()
const emit = defineEmits<{ save: [x: number, y: number]; cancel: [] }>()

const x = ref(props.initialX ?? 0.5)
const y = ref(props.initialY ?? 0.5)
const imgEl = ref<HTMLImageElement | null>(null)

function pick(e: MouseEvent | TouchEvent) {
  const el = imgEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const point = 'touches' in e ? e.touches[0] : e
  const relX = (point.clientX - rect.left) / rect.width
  const relY = (point.clientY - rect.top) / rect.height
  x.value = Math.min(1, Math.max(0, relX))
  y.value = Math.min(1, Math.max(0, relY))
}
</script>

<template>
  <div class="overlay" @click.self="emit('cancel')">
    <div class="panel">
      <h2 class="display">Elige la parte principal de la foto</h2>
      <p class="hint">Toca el punto que quieres que se vea siempre, aunque la foto se recorte en miniaturas.</p>

      <div class="stage" @click="pick" @touchstart="pick">
        <img ref="imgEl" :src="imageUrl" alt="" />
        <div class="crosshair" :style="{ left: `${x * 100}%`, top: `${y * 100}%` }"></div>
      </div>

      <div class="actions">
        <button class="secondary" @click="emit('cancel')">Cancelar</button>
        <button class="cta" @click="emit('save', x, y)">Guardar posición</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(20, 18, 14, 0.9);
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.panel {
  background: var(--paper-raised);
  border-radius: var(--radius-lg);
  padding: 20px;
  max-width: 460px;
  width: 100%;
}
.panel h2 {
  font-size: 1.2rem;
  margin-bottom: 6px;
}
.hint {
  font-size: 0.85rem;
  color: var(--ink-soft);
  margin: 0 0 14px;
}
.stage {
  position: relative;
  width: 100%;
  max-height: 60vh;
  overflow: hidden;
  border-radius: var(--radius-md);
  cursor: crosshair;
  background: var(--paper);
  touch-action: none;
}
.stage img {
  width: 100%;
  display: block;
  max-height: 60vh;
  object-fit: contain;
  pointer-events: none;
}
.crosshair {
  position: absolute;
  width: 28px;
  height: 28px;
  border: 3px solid var(--ochre);
  border-radius: 50%;
  transform: translate(-50%, -50%);
  box-shadow: 0 0 0 2px white;
  pointer-events: none;
}
.actions {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}
.actions button {
  flex: 1;
  padding: 10px;
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
  border: none;
}
.cta {
  background: var(--ochre);
  color: white;
}
.secondary {
  background: var(--paper);
  color: var(--ink);
  border: 1px solid var(--line) !important;
}
</style>
