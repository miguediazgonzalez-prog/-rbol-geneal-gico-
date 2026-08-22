<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useFamilyStore } from '../stores/family'
import PhotoLightbox from './PhotoLightbox.vue'
import DescendantBranch from './DescendantBranch.vue'
import { focusStyle } from '../utils/photo'

const props = defineProps<{ personId: string }>()
const emit = defineEmits<{ close: [] }>()

const family = useFamilyStore()

// Permite "navegar" dentro de la propia ficha hacia un descendiente sin cerrar el modal
const displayedId = ref(props.personId)
watch(() => props.personId, (v) => (displayedId.value = v))

const person = computed(() => family.personById(displayedId.value))
const relationship = computed(() => family.relationshipLabel(displayedId.value))
const childIds = computed(() => family.childIdsOf(displayedId.value))

const photos = computed(() => family.mediaForPerson(displayedId.value).filter((m) => m.type === 'photo'))
const videos = computed(() => family.mediaForPerson(displayedId.value).filter((m) => m.type === 'video'))
const activePhotoIndex = ref(0)

const urlCache = new Map<string, string>()
function urlFor(mediaId: string) {
  if (urlCache.has(mediaId)) return urlCache.get(mediaId)
  const m = family.media.find((x) => x.id === mediaId)
  if (!m) return undefined
  const url = URL.createObjectURL(m.blob)
  urlCache.set(mediaId, url)
  return url
}

const activePhoto = computed(() => photos.value[activePhotoIndex.value])
const mainPhotoUrl = computed(() => activePhoto.value && urlFor(activePhoto.value.id))
const mainPhotoStyle = computed(() => focusStyle(activePhoto.value))

// --- Ver la foto entera, sin recortar ---
const showLightbox = ref(false)
const lightboxUrls = computed(() => photos.value.map((p) => urlFor(p.id)).filter((u): u is string => !!u))

// --- Temporizador de 60s: cualquier interacción lo reinicia ---
let timer: ReturnType<typeof setTimeout> | null = null
function resetTimer() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => emit('close'), 60000)
}

function speakName() {
  if (!person.value) return
  const phrase = relationship.value
    ? `${person.value.firstName}, ${relationship.value.label}`
    : person.value.firstName
  const utterance = new SpeechSynthesisUtterance(phrase)
  utterance.lang = 'es-ES'
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
}

/** Al tocar el ⓘ de un descendiente en el árbol embebido, navega la ficha hacia esa persona */
function navigateTo(id: string) {
  displayedId.value = id
}

onMounted(() => {
  resetTimer()
  speakName()
})
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
  window.speechSynthesis.cancel()
})
watch(displayedId, () => {
  activePhotoIndex.value = 0
  resetTimer()
  speakName()
})
</script>

<template>
  <div class="overlay" @click.self="emit('close')" @pointerdown="resetTimer" @keydown="resetTimer">
    <div v-if="person" class="ficha">
      <button class="close" @click="emit('close')" aria-label="Cerrar">✕</button>

      <button class="photo-stage" :class="{ empty: !mainPhotoUrl }" @click="mainPhotoUrl && (showLightbox = true)">
        <img v-if="mainPhotoUrl" :src="mainPhotoUrl" :style="mainPhotoStyle" :alt="person.firstName" />
        <div v-else class="no-photo">{{ person.firstName.charAt(0) }}</div>
        <span v-if="mainPhotoUrl" class="expand-hint">⤢ Ver completa</span>
      </button>

      <h2 class="display">{{ person.firstName }} {{ person.lastName }}</h2>
      <p class="relation" v-if="relationship">{{ relationship.label }}</p>

      <button class="tts-btn" @click="speakName">🔊 Escuchar</button>

      <div v-if="photos.length > 1" class="thumbs">
        <button
          v-for="(p, i) in photos"
          :key="p.id"
          class="thumb"
          :class="{ active: i === activePhotoIndex }"
          @click="activePhotoIndex = i"
        >
          <img :src="urlFor(p.id)" :style="focusStyle(p)" />
        </button>
      </div>

      <div v-if="videos.length > 0" class="videos">
        <h3>Vídeos</h3>
        <video v-for="v in videos" :key="v.id" :src="urlFor(v.id)" controls></video>
      </div>

      <div v-if="childIds.length" class="descendants-section">
        <h3>Descendencia</h3>
        <div class="descendants-scroll">
          <DescendantBranch :person-id="displayedId" :depth="1" @open="navigateTo" />
        </div>
      </div>
    </div>

    <PhotoLightbox
      v-if="showLightbox"
      :urls="lightboxUrls"
      :start-index="activePhotoIndex"
      @close="showLightbox = false"
    />
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(20, 18, 14, 0.9);
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.ficha {
  --tree-bg: var(--paper-raised);
  background: var(--paper-raised);
  border-radius: var(--radius-lg);
  max-width: 420px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  padding: 24px;
  text-align: center;
  position: relative;
}
.close {
  position: absolute;
  top: 12px;
  right: 12px;
  background: none;
  border: none;
  font-size: 1.2rem;
  cursor: pointer;
  color: var(--ink-soft);
}
.photo-stage {
  width: 200px;
  height: 200px;
  margin: 0 auto 16px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--paper);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  border: none;
  padding: 0;
  cursor: zoom-in;
}
.photo-stage.empty {
  cursor: default;
}
.photo-stage img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.expand-hint {
  position: absolute;
  bottom: 6px;
  right: 6px;
  background: rgba(20, 18, 14, 0.65);
  color: white;
  font-size: 0.65rem;
  padding: 3px 8px;
  border-radius: 999px;
}
.no-photo {
  font-family: var(--font-display);
  font-size: 3rem;
  color: var(--ochre);
}
.ficha h2 {
  font-size: 1.4rem;
}
.relation {
  color: var(--forest);
  font-weight: 600;
  margin: 4px 0 12px;
  text-transform: capitalize;
}
.tts-btn {
  background: var(--forest-soft);
  color: var(--forest);
  border: none;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
  margin-bottom: 16px;
}
.thumbs {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  margin-bottom: 16px;
}
.thumb {
  width: 56px;
  height: 56px;
  border-radius: var(--radius-sm);
  overflow: hidden;
  border: 2px solid transparent;
  padding: 0;
  cursor: pointer;
  flex-shrink: 0;
}
.thumb.active {
  border-color: var(--ochre);
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.videos h3 {
  font-size: 0.9rem;
  color: var(--ink-soft);
  margin-bottom: 8px;
  text-align: left;
}
.videos video {
  width: 100%;
  border-radius: var(--radius-sm);
  margin-bottom: 8px;
}
.descendants-section {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
  text-align: left;
}
.descendants-section h3 {
  font-size: 0.85rem;
  color: var(--ink-soft);
  margin: 0 0 10px;
  text-align: center;
}
.descendants-scroll {
  overflow-x: auto;
  padding-bottom: 4px;
}
</style>
