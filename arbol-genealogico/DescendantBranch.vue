<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFamilyStore } from '../stores/family'
import { focusStyle } from '../utils/photo'

const props = defineProps<{ personId: string; depth?: number }>()
const emit = defineEmits<{ open: [id: string] }>()

const family = useFamilyStore()
const expanded = ref(props.depth === 0) // el primer nivel de hijos empieza abierto; el resto, cerrado

const person = computed(() => family.personById(props.personId))
const childIds = computed(() => family.childIdsOf(props.personId))
const spouseIds = computed(() => family.spouseIdsOf(props.personId))

function photoUrl(id: string) {
  const media = family.primaryPhotoFor(id)
  return media ? URL.createObjectURL(media.blob) : undefined
}
function photoStyle(id: string) {
  return focusStyle(family.primaryPhotoFor(id))
}
</script>

<template>
  <div class="branch">
    <div class="branch-head">
      <button class="node" @click="emit('open', personId)">
        <div class="avatar">
          <img v-if="photoUrl(personId)" :src="photoUrl(personId)" :style="photoStyle(personId)" />
          <span v-else>{{ person?.firstName.charAt(0) }}</span>
        </div>
        <span class="label">{{ person?.firstName }}</span>
      </button>

      <!-- Cónyuges/parejas se muestran junto al nodo, sin generar su propia rama descendente -->
      <button v-for="sp in spouseIds" :key="sp" class="node spouse" @click="emit('open', sp)">
        <div class="avatar small">
          <img v-if="photoUrl(sp)" :src="photoUrl(sp)" :style="photoStyle(sp)" />
          <span v-else>{{ family.personById(sp)?.firstName.charAt(0) }}</span>
        </div>
        <span class="label">{{ family.personById(sp)?.firstName }}</span>
      </button>

      <button v-if="childIds.length" class="toggle" @click="expanded = !expanded" :aria-expanded="expanded">
        {{ expanded ? '▲' : '▼' }} {{ childIds.length }} {{ childIds.length === 1 ? 'hijo/a' : 'hijos/as' }}
      </button>
    </div>

    <div v-if="expanded && childIds.length" class="branch-children">
      <DescendantBranch
        v-for="c in childIds"
        :key="c"
        :person-id="c"
        :depth="(depth ?? 0) + 1"
        @open="emit('open', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.branch {
  position: relative;
}
.branch-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}
.node {
  display: flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
}
.node.spouse {
  opacity: 0.85;
}
.avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--paper-raised);
  border: 2px solid white;
  box-shadow: 0 2px 6px rgba(35, 34, 32, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  color: var(--ochre);
  flex-shrink: 0;
}
.avatar.small {
  width: 34px;
  height: 34px;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.label {
  font-size: 0.85rem;
  color: var(--ink);
  white-space: nowrap;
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
  margin-left: auto;
}
.branch-children {
  margin-left: 21px;
  padding-left: 20px;
  border-left: 2px solid var(--line);
  display: flex;
  flex-direction: column;
}
</style>
