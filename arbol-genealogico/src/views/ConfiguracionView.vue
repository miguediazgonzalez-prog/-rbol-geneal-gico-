<script setup lang="ts">
import { onMounted, ref } from 'vue'
import JSZip from 'jszip'
import { useFamilyStore } from '../stores/family'
import { db } from '../db/db'
import type { Media, Person, Relationship } from '../types/models'
import { formatBytes } from '../utils/image'

const family = useFamilyStore()
const status = ref('')
const importing = ref(false)

// --- Espacio ocupado en este dispositivo ---
const quotaBytes = ref<number | null>(null)
onMounted(async () => {
  if (navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate()
      quotaBytes.value = estimate.quota ?? null
    } catch {
      quotaBytes.value = null
    }
  }
})

/** Copias de seguridad hechas antes de esta corrección no llevan mimeType: lo deducimos por extensión */
function guessMimeType(fileName: string, type: 'photo' | 'video'): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    heic: 'image/heic',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/mp4',
  }
  return map[ext] ?? (type === 'photo' ? 'image/jpeg' : 'video/mp4')
}

async function exportFamily() {
  status.value = 'Generando archivo...'
  const zip = new JSZip()

  const familyJson = {
    version: 1,
    exportedAt: new Date().toISOString(),
    persons: family.persons,
    relationships: family.relationships,
    media: family.media.map((m) => ({
      id: m.id,
      personId: m.personId,
      type: m.type,
      fileName: m.fileName,
      title: m.title,
      isPrimary: m.isPrimary,
      createdAt: m.createdAt,
      focusX: m.focusX,
      focusY: m.focusY,
      // El tipo MIME hay que guardarlo aparte: el ZIP solo conserva los bytes,
      // así que sin esto el Blob se reconstruye "en blanco" al importar y
      // algunos navegadores no consiguen renderizar la imagen/vídeo.
      mimeType: m.blob.type,
      // el propio archivo va en photos/ o videos/, referenciado por id + fileName
      storedAs: `${m.type === 'photo' ? 'photos' : 'videos'}/${m.id}_${m.fileName}`,
    })),
  }
  zip.file('family.json', JSON.stringify(familyJson, null, 2))

  const photos = zip.folder('photos')!
  const videos = zip.folder('videos')!
  for (const m of family.media) {
    const folder = m.type === 'photo' ? photos : videos
    folder.file(`${m.id}_${m.fileName}`, m.blob)
  }

  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Familia_${new Date().toISOString().slice(0, 10)}.zip`
  a.click()
  URL.revokeObjectURL(url)
  status.value = 'Familia exportada correctamente.'
}

async function importFamily(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importing.value = true
  status.value = 'Importando...'

  try {
    const zip = await JSZip.loadAsync(file)
    const jsonText = await zip.file('family.json')?.async('string')
    if (!jsonText) throw new Error('El archivo no contiene family.json')
    const data = JSON.parse(jsonText) as {
      persons: Person[]
      relationships: Relationship[]
      media: (Media & { storedAs: string; mimeType?: string })[]
    }

    await db.persons.bulkPut(data.persons)
    await db.relationships.bulkPut(data.relationships)

    for (const mediaEntry of data.media) {
      const zipFile = zip.file(mediaEntry.storedAs)
      if (!zipFile) continue
      // Reconstruimos el Blob a partir de los bytes crudos, indicando el tipo
      // MIME explícitamente: si se pierde, algunos navegadores no renderizan
      // la imagen/vídeo aunque el archivo esté bien.
      const arrayBuffer = await zipFile.async('arraybuffer')
      const mimeType = mediaEntry.mimeType || guessMimeType(mediaEntry.fileName, mediaEntry.type)
      const blob = new Blob([arrayBuffer], { type: mimeType })
      const media: Media = {
        id: mediaEntry.id,
        personId: mediaEntry.personId,
        type: mediaEntry.type,
        fileName: mediaEntry.fileName,
        title: mediaEntry.title,
        isPrimary: mediaEntry.isPrimary,
        createdAt: mediaEntry.createdAt,
        focusX: mediaEntry.focusX,
        focusY: mediaEntry.focusY,
        blob,
      }
      await db.media.put(media)
    }

    await family.loadAll()
    status.value = `Importados ${data.persons.length} personas, ${data.relationships.length} relaciones y ${data.media.length} archivos.`
  } catch (err) {
    console.error(err)
    status.value = 'Error al importar: revisa que el archivo sea un ZIP exportado por esta app.'
  } finally {
    importing.value = false
    input.value = ''
  }
}
</script>

<template>
  <div class="config">
    <header class="header">
      <h1 class="display">Ajustes</h1>
    </header>

    <section class="card">
      <h2>Familia</h2>
      <p class="meta">{{ family.persons.length }} personas · {{ family.relationships.length }} relaciones · {{ family.media.length }} archivos</p>
      <p class="meta storage">
        {{ formatBytes(family.totalMediaBytes) }} ocupados en este dispositivo
        <span v-if="quotaBytes"> de un máximo aproximado de {{ formatBytes(quotaBytes) }}</span>
      </p>
      <div v-if="quotaBytes" class="storage-bar">
        <div class="storage-bar-fill" :style="{ width: Math.min(100, (family.totalMediaBytes / quotaBytes) * 100) + '%' }"></div>
      </div>
      <p class="hint small">Las fotos se comprimen automáticamente al añadirlas para ocupar menos espacio. Los vídeos se guardan tal cual.</p>
    </section>

    <section class="card">
      <h2>Exportar familia</h2>
      <p class="hint">Genera un ZIP con todas las personas, relaciones, fotos y vídeos. Puedes usarlo para hacer una copia de seguridad o pasar la familia a otro dispositivo.</p>
      <button class="cta" @click="exportFamily">Exportar familia</button>
    </section>

    <section class="card">
      <h2>Importar familia</h2>
      <p class="hint">Selecciona un ZIP exportado previamente para restaurar o combinar una familia.</p>
      <label class="upload" :class="{ disabled: importing }">
        {{ importing ? 'Importando...' : 'Elegir archivo ZIP' }}
        <input type="file" accept=".zip" hidden :disabled="importing" @change="importFamily" />
      </label>
    </section>

    <p v-if="status" class="status">{{ status }}</p>
  </div>
</template>

<style scoped>
.config {
  padding: 20px 20px 40px;
  max-width: 640px;
  margin: 0 auto;
}
.header {
  margin-bottom: 16px;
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
  color: var(--forest);
  margin-bottom: 8px;
}
.meta {
  font-family: var(--font-mono);
  font-size: 0.85rem;
  color: var(--ink-soft);
}
.storage {
  margin-top: 6px;
}
.storage-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
  margin-top: 8px;
}
.storage-bar-fill {
  height: 100%;
  background: var(--ochre);
  border-radius: 999px;
}
.hint.small {
  font-size: 0.75rem;
  margin: 8px 0 0;
}
.hint {
  font-size: 0.85rem;
  color: var(--ink-soft);
  margin-bottom: 12px;
}
.cta {
  background: var(--ochre);
  color: white;
  border: none;
  padding: 10px 18px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}
.upload {
  display: inline-block;
  background: var(--forest-soft);
  color: var(--forest);
  padding: 10px 18px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}
.upload.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.status {
  text-align: center;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
</style>
