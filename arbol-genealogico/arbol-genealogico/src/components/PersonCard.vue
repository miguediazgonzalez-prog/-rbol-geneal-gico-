<script setup lang="ts">
import { computed } from 'vue'
import { useFamilyStore } from '../stores/family'
import { focusStyle } from '../utils/photo'

const props = defineProps<{
  personId: string
  size?: 'sm' | 'md' | 'lg'
  variant?: 'default' | 'ego' | 'muted'
  active?: boolean
}>()
const emit = defineEmits<{ click: [] }>()

const family = useFamilyStore()
const person = computed(() => family.personById(props.personId))

function photoUrl(id: string) {
  const media = family.primaryPhotoFor(id)
  return media ? URL.createObjectURL(media.blob) : undefined
}
function photoStyle(id: string) {
  return focusStyle(family.primaryPhotoFor(id))
}
</script>

<template>
  <button
    class="pcard"
    :class="[size ?? 'md', variant ?? 'default', { active }]"
    @click="emit('click')"
    :aria-expanded="active"
  >
    <span class="avatar">
      <img v-if="photoUrl(personId)" :src="photoUrl(personId)" :style="photoStyle(personId)" :alt="person?.firstName" />
      <span v-else class="initial">{{ person?.firstName?.charAt(0) }}</span>
    </span>
    <span class="label">{{ person?.firstName }}</span>
  </button>
</template>

<style scoped>
.pcard {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: var(--radius-md);
  transition: background 0.15s ease, transform 0.1s ease;
}
.pcard:hover {
  background: var(--paper);
}
.pcard.active {
  background: var(--forest-soft);
}
.avatar {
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
.pcard.sm .avatar {
  width: 42px;
  height: 42px;
  font-size: 0.9rem;
}
.pcard.md .avatar {
  width: 60px;
  height: 60px;
  font-size: 1.2rem;
}
.pcard.lg .avatar {
  width: 78px;
  height: 78px;
  font-size: 1.5rem;
}
.pcard.ego .avatar {
  border: 3px solid var(--ochre);
}
.pcard.muted {
  opacity: 0.85;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.label {
  font-size: 0.78rem;
  color: var(--ink);
  white-space: nowrap;
  max-width: 88px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pcard.ego .label {
  font-weight: 700;
}
</style>
