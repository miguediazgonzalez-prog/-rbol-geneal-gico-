<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useFamilyStore } from '../stores/family'
import type { RelationshipType, Sex } from '../types/models'
import PhotoLightbox from '../components/PhotoLightbox.vue'
import FocalPointPicker from '../components/FocalPointPicker.vue'
import { focusStyle } from '../utils/photo'

const props = defineProps<{ id: string }>()
const family = useFamilyStore()
const router = useRouter()

const person = computed(() => family.personById(props.id))

const firstName = ref(person.value?.firstName ?? '')
const lastName = ref(person.value?.lastName ?? '')
const sex = ref<Sex>(person.value?.sex ?? 'X')
const birthDate = ref(person.value?.birthDate ?? '')
const deathDate = ref(person.value?.deathDate ?? '')
const notes = ref(person.value?.notes ?? '')

async function save() {
  await family.updatePerson(props.id, {
    firstName: firstName.value.trim(),
    lastName: lastName.value.trim(),
    sex: sex.value,
    birthDate: birthDate.value || undefined,
    deathDate: deathDate.value || undefined,
    notes: notes.value || undefined,
  })
}

async function remove() {
  if (!confirm(`¿Eliminar a ${person.value?.firstName}? Se borrarán también sus fotos, vídeos y relaciones.`)) return
  await family.deletePerson(props.id)
  router.push('/personas')
}

// --- Media ---
const photoUrls = ref(new Map<string, string>())
function urlFor(mediaId: string) {
  if (photoUrls.value.has(mediaId)) return photoUrls.value.get(mediaId)
  const m = family.media.find((x) => x.id === mediaId)
  if (!m) return undefined
  const url = URL.createObjectURL(m.blob)
  photoUrls.value.set(mediaId, url)
  return url
}

const personMedia = computed(() => family.mediaForPerson(props.id))
const photos = computed(() => personMedia.value.filter((m) => m.type === 'photo'))
const videos = computed(() => personMedia.value.filter((m) => m.type === 'video'))

const mediaError = ref('')
const uploading = ref(false)
const LARGE_VIDEO_WARNING = 200 * 1024 * 1024 // 200MB

async function onFileChange(e: Event, type: 'photo' | 'video') {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (!files || files.length === 0) return

  mediaError.value = ''

  if (type === 'video') {
    const tooBig = Array.from(files).filter((f) => f.size > LARGE_VIDEO_WARNING)
    if (tooBig.length) {
      const names = tooBig.map((f) => `${f.name} (${(f.size / 1024 / 1024).toFixed(0)} MB)`).join(', ')
      const proceed = confirm(
        `${names} ${tooBig.length === 1 ? 'pesa' : 'pesan'} bastante y puede ocupar mucho espacio en este dispositivo. ¿Continuar de todas formas?`,
      )
      if (!proceed) {
        input.value = ''
        return
      }
    }
  }

  uploading.value = true
  try {
    for (const file of Array.from(files)) {
      const makesPrimary = type === 'photo' && photos.value.length === 0
      await family.addMedia(props.id, type, file, makesPrimary)
    }
  } catch (err) {
    mediaError.value = err instanceof Error ? err.message : 'No se ha podido guardar el archivo.'
  } finally {
    uploading.value = false
    input.value = ''
  }
}

async function makePrimary(mediaId: string) {
  await family.updatePerson(props.id, { photoId: mediaId })
}

async function removeMedia(mediaId: string) {
  await family.deleteMedia(mediaId)
}

// --- Ver foto completa / ajustar punto focal ---
const lightboxIndex = ref<number | null>(null)
const focusPickerMediaId = ref<string | null>(null)
const focusPickerMedia = computed(() => photos.value.find((p) => p.id === focusPickerMediaId.value))

async function saveFocus(x: number, y: number) {
  if (!focusPickerMediaId.value) return
  await family.setMediaFocus(focusPickerMediaId.value, x, y)
  focusPickerMediaId.value = null
}

// --- Relaciones ---
const relationOptions: { value: RelationshipType; label: string; reversed?: boolean }[] = [
  { value: 'parent', label: 'Es hijo/a de (añadir padre o madre)' },
  { value: 'parent', label: 'Es padre/madre de (añadir hijo/a)', reversed: true },
  { value: 'sibling', label: 'Es hermano/a de' },
  { value: 'spouse', label: 'Es cónyuge de' },
  { value: 'partner', label: 'Es pareja de' },
  { value: 'friend', label: 'Es amigo/a de' },
]
const relIndex = ref(0)
const relTargetMode = ref<'existing' | 'new'>('new')
const relExistingId = ref('')
const newRelFirstName = ref('')
const newRelLastName = ref('')
const newRelSex = ref<Sex>('X')

const myRelationships = computed(() =>
  family.relationships
    .filter((r) => r.personA === props.id || r.personB === props.id)
    .map((r) => {
      const otherId = r.personA === props.id ? r.personB : r.personA
      const other = family.personById(otherId)
      const asA = r.personA === props.id
      let label: string = r.type
      if (r.type === 'parent') label = asA ? 'padre/madre de' : 'hijo/a de'
      if (r.type === 'sibling') label = 'hermano/a de'
      if (r.type === 'spouse') label = 'cónyuge de'
      if (r.type === 'partner') label = 'pareja de'
      if (r.type === 'friend') label = 'amigo/a de'
      return { relId: r.id, otherName: other ? `${other.firstName} ${other.lastName}` : '?', label }
    }),
)

async function addRelation() {
  const opt = relationOptions[relIndex.value]
  let targetId = relExistingId.value

  if (relTargetMode.value === 'new') {
    if (!newRelFirstName.value.trim()) return
    const newPerson = await family.createPerson({
      firstName: newRelFirstName.value.trim(),
      lastName: newRelLastName.value.trim(),
      sex: newRelSex.value,
    })
    targetId = newPerson.id
  }
  if (!targetId) return

  // 'parent' normal: el target es el padre/madre de esta persona -> personA=target, personB=this
  // 'parent' reversed: esta persona es el padre/madre del target -> personA=this, personB=target
  if (opt.value === 'parent') {
    if (opt.reversed) {
      await family.addRelationship(props.id, targetId, 'parent')
    } else {
      await family.addRelationship(targetId, props.id, 'parent')
    }
  } else {
    await family.addRelationship(props.id, targetId, opt.value)
  }

  newRelFirstName.value = ''
  newRelLastName.value = ''
  relExistingId.value = ''
}

async function removeRelation(relId: string) {
  await family.removeRelationship(relId)
}
</script>

<template>
  <div v-if="person" class="edit">
    <header class="header">
      <button class="back" @click="router.back()">← Volver</button>
      <h1 class="display">{{ person.firstName }} {{ person.lastName }}</h1>
    </header>

    <section class="card">
      <h2>Datos</h2>
      <div class="grid">
        <label>Nombre <input v-model="firstName" @change="save" /></label>
        <label>Apellidos <input v-model="lastName" @change="save" /></label>
        <label>Sexo
          <select v-model="sex" @change="save">
            <option value="X">Sin especificar</option>
            <option value="M">Hombre</option>
            <option value="F">Mujer</option>
          </select>
        </label>
        <label>Nacimiento <input v-model="birthDate" type="date" @change="save" /></label>
        <label>Fallecimiento <input v-model="deathDate" type="date" @change="save" /></label>
      </div>
      <label class="notes">Notas <textarea v-model="notes" @change="save" rows="2"></textarea></label>
    </section>

    <section class="card">
      <h2>Fotografías</h2>
      <div class="media-grid">
        <div v-for="(m, i) in photos" :key="m.id" class="media-item">
          <button class="photo-btn" @click="lightboxIndex = i">
            <img :src="urlFor(m.id)" :style="focusStyle(m)" />
          </button>
          <div class="media-actions">
            <button @click="makePrimary(m.id)" :disabled="person.photoId === m.id">
              {{ person.photoId === m.id ? '★ Principal' : 'Marcar principal' }}
            </button>
            <button @click="focusPickerMediaId = m.id">Ajustar posición</button>
            <button @click="removeMedia(m.id)" class="danger">Eliminar</button>
          </div>
        </div>
      </div>
      <label class="upload" :class="{ disabled: uploading }">
        {{ uploading ? 'Guardando...' : '+ Añadir fotos' }}
        <input type="file" accept="image/*" multiple hidden :disabled="uploading" @change="onFileChange($event, 'photo')" />
      </label>
    </section>

    <p v-if="mediaError" class="media-error">{{ mediaError }}</p>

    <section class="card">
      <h2>Vídeos</h2>
      <div class="media-grid">
        <div v-for="m in videos" :key="m.id" class="media-item">
          <video :src="urlFor(m.id)" controls></video>
          <button @click="removeMedia(m.id)" class="danger">Eliminar</button>
        </div>
      </div>
      <label class="upload" :class="{ disabled: uploading }">
        {{ uploading ? 'Guardando...' : '+ Añadir vídeos' }}
        <input type="file" accept="video/*" multiple hidden :disabled="uploading" @change="onFileChange($event, 'video')" />
      </label>
    </section>

    <section class="card">
      <h2>Relaciones familiares</h2>
      <ul class="rel-list">
        <li v-for="r in myRelationships" :key="r.relId">
          <span><strong>{{ r.label }}</strong> {{ r.otherName }}</span>
          <button @click="removeRelation(r.relId)" class="link-danger">quitar</button>
        </li>
      </ul>
      <li v-if="myRelationships.length === 0" class="empty-rel">Sin relaciones registradas todavía.</li>

      <form class="rel-form" @submit.prevent="addRelation">
        <select v-model="relIndex">
          <option v-for="(opt, i) in relationOptions" :key="i" :value="i">{{ opt.label }}</option>
        </select>

        <div class="mode-toggle">
          <label><input type="radio" value="new" v-model="relTargetMode" /> Persona nueva</label>
          <label><input type="radio" value="existing" v-model="relTargetMode" /> Persona existente</label>
        </div>

        <template v-if="relTargetMode === 'new'">
          <input v-model="newRelFirstName" placeholder="Nombre" required />
          <input v-model="newRelLastName" placeholder="Apellidos" />
          <select v-model="newRelSex">
            <option value="X">Sin especificar</option>
            <option value="M">Hombre</option>
            <option value="F">Mujer</option>
          </select>
        </template>
        <template v-else>
          <select v-model="relExistingId" required>
            <option value="" disabled>Selecciona persona</option>
            <option v-for="p in family.persons.filter((p) => p.id !== props.id)" :key="p.id" :value="p.id">
              {{ p.firstName }} {{ p.lastName }}
            </option>
          </select>
        </template>

        <button type="submit" class="cta">Añadir relación</button>
      </form>
    </section>

    <button class="delete-person" @click="remove">Eliminar a esta persona</button>

    <PhotoLightbox
      v-if="lightboxIndex !== null"
      :urls="photos.map((p) => urlFor(p.id)!).filter(Boolean)"
      :start-index="lightboxIndex"
      @close="lightboxIndex = null"
    />
    <FocalPointPicker
      v-if="focusPickerMedia"
      :image-url="urlFor(focusPickerMedia.id)!"
      :initial-x="focusPickerMedia.focusX"
      :initial-y="focusPickerMedia.focusY"
      @save="saveFocus"
      @cancel="focusPickerMediaId = null"
    />
  </div>
  <div v-else class="not-found">Persona no encontrada.</div>
</template>

<style scoped>
.edit {
  padding: 20px 20px 60px;
  max-width: 640px;
  margin: 0 auto;
}
.header {
  margin-bottom: 20px;
}
.back {
  background: none;
  border: none;
  color: var(--ink-soft);
  cursor: pointer;
  padding: 0 0 8px;
  font-size: 0.9rem;
}
.header h1 {
  font-size: 1.6rem;
}
.card {
  background: var(--paper-raised);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 16px;
  margin-bottom: 16px;
}
.card h2 {
  font-size: 1rem;
  margin-bottom: 12px;
  color: var(--forest);
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.grid label,
.notes {
  display: flex;
  flex-direction: column;
  font-size: 0.75rem;
  color: var(--ink-soft);
  gap: 4px;
  margin-top: 10px;
}
input,
select,
textarea {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  font-family: var(--font-body);
  font-size: 0.9rem;
}
.media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}
.media-item img,
.media-item video {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: var(--radius-sm);
}
.photo-btn {
  width: 100%;
  padding: 0;
  border: none;
  background: none;
  cursor: zoom-in;
  display: block;
}
.photo-btn img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: var(--radius-sm);
}
.media-actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
}
.media-actions button,
.media-item > button {
  font-size: 0.7rem;
  padding: 4px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: white;
  cursor: pointer;
}
.danger {
  color: #a3392c;
}
.upload {
  display: inline-block;
  background: var(--forest-soft);
  color: var(--forest);
  padding: 8px 14px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
  font-size: 0.85rem;
}
.upload.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.media-error {
  background: #f5e3df;
  color: #a3392c;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  font-size: 0.85rem;
  margin: -8px 0 16px;
}
.rel-list {
  list-style: none;
  padding: 0;
  margin: 0 0 8px;
}
.rel-list li,
.empty-rel {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
  font-size: 0.9rem;
}
.link-danger {
  background: none;
  border: none;
  color: #a3392c;
  cursor: pointer;
  font-size: 0.8rem;
}
.rel-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--line);
}
.mode-toggle {
  display: flex;
  gap: 16px;
  font-size: 0.85rem;
}
.cta {
  background: var(--ochre);
  color: white;
  border: none;
  padding: 10px;
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.delete-person {
  width: 100%;
  background: none;
  border: 1px solid #a3392c;
  color: #a3392c;
  padding: 10px;
  border-radius: var(--radius-md);
  cursor: pointer;
  margin-top: 8px;
}
.not-found {
  padding: 40px;
  text-align: center;
  color: var(--ink-soft);
}
</style>
