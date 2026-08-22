<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFamilyStore } from '../stores/family'
import PersonCard from './PersonCard.vue'
import RelationsPopover from './RelationsPopover.vue'

const props = defineProps<{ personId: string; depth?: number }>()
const emit = defineEmits<{ open: [id: string] }>()

const family = useFamilyStore()
// El primer nivel de hijos empieza abierto; el resto, cerrado, para no saturar la pantalla
const expanded = ref(props.depth === 0)
const activePopover = ref<string | null>(null)

const childIds = computed(() => family.childIdsOf(props.personId))
const spouseIds = computed(() => family.spouseIdsOf(props.personId))

function togglePopover(id: string) {
  activePopover.value = activePopover.value === id ? null : id
}
// Un tap en un chip de relación o en "Ver detalle" abre la ficha completa de esa persona
function handleOpen(id: string) {
  emit('open', id)
  activePopover.value = null
}
</script>

<template>
  <li class="branch">
    <div class="couple">
      <PersonCard
        :person-id="personId"
        size="md"
        :active="activePopover === personId"
        @click="togglePopover(personId)"
      />
      <template v-if="spouseIds.length">
        <span class="spouse-line" />
        <PersonCard
          v-for="sp in spouseIds"
          :key="sp"
          :person-id="sp"
          size="sm"
          variant="muted"
          :active="activePopover === sp"
          @click="togglePopover(sp)"
        />
      </template>

      <button
        v-if="childIds.length"
        class="toggle"
        @click="expanded = !expanded"
        :aria-expanded="expanded"
      >
        {{ expanded ? '▲' : '▼' }} {{ childIds.length }} {{ childIds.length === 1 ? 'hijo/a' : 'hijos/as' }}
      </button>
    </div>

    <RelationsPopover
      v-if="activePopover"
      :person-id="activePopover"
      @close="activePopover = null"
      @select="handleOpen"
      @detail="handleOpen"
    />

    <ul v-if="expanded && childIds.length" class="branch-children">
      <DescendantBranch
        v-for="c in childIds"
        :key="c"
        :person-id="c"
        :depth="(depth ?? 0) + 1"
        @open="emit('open', $event)"
      />
    </ul>
  </li>
</template>

<style scoped>
.branch {
  position: relative;
  list-style: none;
}
.couple {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 0;
  flex-wrap: wrap;
}
.spouse-line {
  width: 16px;
  height: 2px;
  background: var(--ochre);
  flex-shrink: 0;
}
.toggle {
  background: var(--paper);
  border: 1px solid var(--line);
  color: var(--ink-soft);
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
  font-size: 0.72rem;
  white-space: nowrap;
  margin-left: 8px;
}
.branch-children {
  position: relative;
  margin: 0 0 0 30px;
  padding: 4px 0 4px 24px;
  border-left: 2px solid var(--line);
  list-style: none;
}
.branch-children > .branch {
  position: relative;
}
/* Línea horizontal que conecta el tronco vertical con cada hijo/a */
.branch-children > .branch::before {
  content: '';
  position: absolute;
  top: 28px;
  left: -24px;
  width: 24px;
  height: 2px;
  background: var(--line);
}
</style>
