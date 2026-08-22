<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFamilyStore } from '../stores/family'
import { focusStyle } from '../utils/photo'

const props = defineProps<{ personId: string; depth?: number; isRoot?: boolean }>()
const emit = defineEmits<{ open: [id: string] }>()

const family = useFamilyStore()
// El primer nivel (la persona raíz y sus hijos directos) empieza abierto; el resto, cerrado.
const expanded = ref((props.depth ?? 0) <= 1)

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

function toggle() {
  if (childIds.value.length) expanded.value = !expanded.value
}
</script>

<template>
  <div class="branch-item" :class="{ 'is-root': isRoot }">
    <div class="couple-card" :class="{ clickable: childIds.length }" @click="toggle">
      <div class="person">
        <div class="avatar" :class="{ ego: isRoot }">
          <img v-if="photoUrl(personId)" :src="photoUrl(personId)" :style="photoStyle(personId)" />
          <span v-else>{{ person?.firstName.charAt(0) }}</span>
        </div>
        <span class="name">{{ isRoot ? 'Tú' : person?.firstName }}</span>
      </div>

      <template v-if="spouseIds.length">
        <span class="couple-link"></span>
        <div v-for="sp in spouseIds" :key="sp" class="person spouse" @click.stop="emit('open', sp)">
          <div class="avatar small">
            <img v-if="photoUrl(sp)" :src="photoUrl(sp)" :style="photoStyle(sp)" />
            <span v-else>{{ family.personById(sp)?.firstName.charAt(0) }}</span>
          </div>
          <span class="name">{{ family.personById(sp)?.firstName }}</span>
        </div>
      </template>

      <button class="info-btn" @click.stop="emit('open', personId)" aria-label="Ver ficha" title="Ver ficha">ⓘ</button>

      <span v-if="childIds.length" class="chevron" :class="{ open: expanded }">▾</span>
    </div>

    <div v-if="expanded && childIds.length" class="children">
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
.branch-item {
  position: relative;
}
.couple-card {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--paper-raised);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 8px 10px;
  width: fit-content;
  max-width: 100%;
}
.couple-card.clickable {
  cursor: pointer;
}
.person {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.person.spouse {
  cursor: pointer;
  opacity: 0.9;
}
.couple-link {
  width: 12px;
  height: 2px;
  background: var(--ochre-soft);
  flex-shrink: 0;
}
.avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--paper);
  border: 2px solid white;
  box-shadow: 0 1px 4px rgba(35, 34, 32, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  color: var(--ochre);
  flex-shrink: 0;
}
.avatar.ego {
  width: 48px;
  height: 48px;
  border: 3px solid var(--ochre);
}
.avatar.small {
  width: 32px;
  height: 32px;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.name {
  font-size: 0.8rem;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 90px;
}
.info-btn {
  background: none;
  border: none;
  color: var(--ink-soft);
  cursor: pointer;
  font-size: 0.9rem;
  padding: 2px 4px;
  margin-left: 2px;
  flex-shrink: 0;
}
.chevron {
  color: var(--forest);
  font-weight: 700;
  margin-left: 2px;
  transition: transform 0.2s ease;
  flex-shrink: 0;
}
.chevron.open {
  transform: rotate(180deg);
}

/* --- Conector en codo hacia los hijos --- */
.children {
  position: relative;
  margin-left: 22px;
  padding-left: 22px;
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.children::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  border-left: 2px solid var(--line);
}
.children > .branch-item::before {
  content: '';
  position: absolute;
  top: 0;
  left: -22px;
  width: 22px;
  height: 24px;
  border-left: 2px solid var(--line);
  border-bottom: 2px solid var(--line);
  border-bottom-left-radius: 8px;
}
.children > .branch-item:last-child::after {
  content: '';
  position: absolute;
  top: 24px;
  bottom: -10px;
  left: -22px;
  width: 2px;
  background: var(--tree-bg, var(--paper));
}
</style>
