<script setup lang="ts">
import { ref } from 'vue'
import JSZip from 'jszip'
import { useFamilyStore } from '../stores/family'
import { db } from '../db/db'
import type { Media, Person, Relationship } from '../types/models'

const family = useFamilyStore()
const status = ref('')
const importing = ref(false)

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
      media: (Media & { storedAs: string })[]
    }

    await db.persons.bulkPut(data.persons)
    await db.relationships.bulkPut(data.relationships)

    for (const mediaEntry of data.media) {
      const zipFile = zip.file(mediaEntry.storedAs)
      if (!zipFile) continue
      const blob = await zipFile.async('blob')
      const media: Media = {
        id: mediaEntry.id,
        personId: mediaEntry.personId,
        type: mediaEntry.type,
        fileName: mediaEntry.fileName,
        title: mediaEntry.title,
        isPrimary: mediaEntry.isPrimary,
        createdAt: mediaEntry.createdAt,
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
