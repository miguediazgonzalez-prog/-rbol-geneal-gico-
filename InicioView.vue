<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useFamilyStore } from '../stores/family'
import { focusStyle } from '../utils/photo'

const family = useFamilyStore()
const router = useRouter()

const photoUrls = ref(new Map<string, string>())

function photoFor(personId: string) {
  if (photoUrls.value.has(personId)) return photoUrls.value.get(personId)
  const media = family.primaryPhotoFor(personId)
  if (!media) return undefined
  const url = URL.createObjectURL(media.blob)
  photoUrls.value.set(personId, url)
  return url
}

function photoStyle(personId: string) {
  return focusStyle(family.primaryPhotoFor(personId))
}

const persons = computed(() => family.persons)

function choose(id: string) {
  family.setCurrentUser(id)
  router.push('/arbol')
}
</script>

<template>
  <div class="inicio">
    <header class="header">
      <h1 class="display">¿Quién eres?</h1>
      <p class="subtitle">Elige tu foto para ver el árbol desde tu punto de vista</p>
    </header>

    <div v-if="persons.length === 0" class="empty">
      <p>Todavía no hay nadie en la familia.</p>
      <router-link to="/personas" class="cta">Añadir la primera persona</router-link>
    </div>

    <div v-else class="mosaic">
      <button v-for="p in persons" :key="p.id" class="tile" @click="choose(p.id)">
        <div class="photo" :class="{ empty: !photoFor(p.id) }">
          <img v-if="photoFor(p.id)" :src="photoFor(p.id)" :style="photoStyle(p.id)" :alt="p.firstName" />
          <span v-else>{{ p.firstName.charAt(0) }}</span>
        </div>
        <span class="name">{{ p.firstName }} {{ p.lastName }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.inicio {
  padding: 24px 20px 40px;
  max-width: 640px;
  margin: 0 auto;
}

.header {
  margin-bottom: 24px;
}

.header h1 {
  font-size: 1.8rem;
}

.subtitle {
  color: var(--ink-soft);
  margin: 6px 0 0;
  font-size: 0.9rem;
}

.empty {
  text-align: center;
  padding: 48px 16px;
  color: var(--ink-soft);
}

.cta {
  display: inline-block;
  margin-top: 12px;
  background: var(--ochre);
  color: white;
  padding: 10px 20px;
  border-radius: var(--radius-md);
  text-decoration: none;
  font-weight: 600;
}

.mosaic {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 16px;
}

.tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
}

.photo {
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--paper-raised);
  border: 3px solid white;
  box-shadow: 0 2px 8px rgba(35, 34, 32, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  font-size: 1.6rem;
  color: var(--ochre);
}

.photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.name {
  font-size: 0.8rem;
  text-align: center;
  color: var(--ink);
  font-weight: 500;
}
</style>
