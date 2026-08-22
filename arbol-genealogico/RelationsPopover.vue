<script setup lang="ts">
import { computed } from 'vue'
import { useFamilyStore } from '../stores/family'

const props = defineProps<{ personId: string }>()
const emit = defineEmits<{ detail: [id: string]; select: [id: string]; close: [] }>()

const family = useFamilyStore()
const person = computed(() => family.personById(props.personId))
const parents = computed(() => family.parentIdsOf(props.personId))
const spouses = computed(() => family.spouseIdsOf(props.personId))
const children = computed(() => family.childIdsOf(props.personId))
const siblings = computed(() => family.siblingIdsOf(props.personId))
const relLabel = computed(() => family.relationshipLabel(props.personId)?.label)

const hasAny = computed(() => parents.value.length || spouses.value.length || children.value.length || siblings.value.length)

function name(id: string) {
  const p = family.personById(id)
  return p ? `${p.firstName}` : '—'
}
</script>

<template>
  <div class="popover" @click.stop>
    <div class="popover-header">
      <div>
        <strong>{{ person?.firstName }} {{ person?.lastName }}</strong>
        <span v-if="relLabel" class="rel-tag">{{ relLabel }}</span>
      </div>
      <button class="mini-close" @click="emit('close')" aria-label="Cerrar">✕</button>
    </div>

    <div v-if="parents.length" class="rel-row">
      <span class="rel-tag-label">{{ parents.length === 1 ? 'Padre/madre' : 'Padres' }}</span>
      <button v-for="p in parents" :key="p" class="chip" @click="emit('select', p)">{{ name(p) }}</button>
    </div>
    <div v-if="spouses.length" class="rel-row">
      <span class="rel-tag-label">Cónyuge</span>
      <button v-for="s in spouses" :key="s" class="chip" @click="emit('select', s)">{{ name(s) }}</button>
    </div>
    <div v-if="siblings.length" class="rel-row">
      <span class="rel-tag-label">{{ siblings.length === 1 ? 'Hermano/a' : 'Hermanos/as' }}</span>
      <button v-for="s in siblings" :key="s" class="chip" @click="emit('select', s)">{{ name(s) }}</button>
    </div>
    <div v-if="children.length" class="rel-row">
      <span class="rel-tag-label">{{ children.length === 1 ? 'Hijo/a' : 'Hijos/as' }}</span>
      <button v-for="c in children" :key="c" class="chip" @click="emit('select', c)">{{ name(c) }}</button>
    </div>
    <p v-if="!hasAny" class="rel-empty">Sin relaciones registradas todavía.</p>

    <button class="detail-btn" @click="emit('detail', personId)">Ver detalle</button>
  </div>
</template>

<style scoped>
.popover {
  background: var(--paper-raised);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  margin: 4px 0 14px;
  width: 100%;
  max-width: 320px;
  box-shadow: 0 4px 14px rgba(35, 34, 32, 0.12);
  text-align: left;
  animation: pop-in 0.12s ease-out;
}
@keyframes pop-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
.popover-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 8px;
  gap: 8px;
}
.popover-header strong {
  font-family: var(--font-display);
  font-size: 1rem;
  display: block;
}
.rel-tag {
  display: block;
  font-size: 0.72rem;
  color: var(--forest);
  text-transform: capitalize;
  font-weight: 600;
}
.mini-close {
  background: none;
  border: none;
  color: var(--ink-soft);
  cursor: pointer;
  font-size: 0.9rem;
  flex-shrink: 0;
}
.rel-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.rel-tag-label {
  font-size: 0.66rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--ink-soft);
  width: 74px;
  flex-shrink: 0;
}
.chip {
  background: var(--paper);
  border: 1px solid var(--line);
  color: var(--ink);
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.78rem;
  cursor: pointer;
}
.chip:hover {
  background: var(--forest-soft);
  border-color: var(--forest-soft);
}
.rel-empty {
  font-size: 0.8rem;
  color: var(--ink-soft);
  margin: 4px 0 10px;
}
.detail-btn {
  width: 100%;
  background: var(--ochre);
  color: white;
  border: none;
  padding: 8px 0;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
  margin-top: 4px;
}
.detail-btn:hover {
  filter: brightness(1.05);
}
</style>
