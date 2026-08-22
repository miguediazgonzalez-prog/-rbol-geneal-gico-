<script setup lang="ts">
import { ref } from 'vue'
import JSZip from 'jszip'
import { useFamilyStore } from '../stores/family'
import { db } from '../db/db'
import { freshBlob, guessMimeType } from '../utils/photo'
import type { Media, Person, Relationship } from '../types/models'

const family = useFamilyStore()
const status = ref('')
const importing = ref(false)

async function exportFamily() {
  status.value = 'Generando archivo...'
  try {
    await exportFamilyInner()
    status.value = 'Familia exportada correctamente.'
  } catch (err) {
    console.error('Error al exportar familia:', err)
    status.value = `Error al exportar: ${(err as Error).message ?? err}`
  }
}

async function exportFamilyInner() {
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
      // guardamos el mimeType real para poder reconstruir el Blob correctamente al importar
      mimeType: m.blob.type || guessMimeType(m.fileName),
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
}

async function importFamily(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importing.value = true
  status.value = 'Importando...'

  try {
    // 1) Abrir el ZIP. Un archivo que no sea un ZIP válido (o que esté dañado) falla aquí.
    let zip: JSZip
    try {
      zip = await JSZip.loadAsync(file)
    } catch (zipErr) {
      throw new Error(`El archivo no es un ZIP válido o está dañado (${(zipErr as Error).message}).`)
    }

    // 2) Leer y parsear family.json. Si falta o el JSON está corrupto, avisamos con detalle.
    const jsonEntry = zip.file('family.json')
    if (!jsonEntry) {
      throw new Error('El ZIP no contiene "family.json": no es un archivo exportado por esta app.')
    }
    const jsonText = await jsonEntry.async('string')
    let data: { persons: Person[]; relationships: Relationship[]; media: (Media & { storedAs: string; mimeType?: string })[] }
    try {
      data = JSON.parse(jsonText)
    } catch (parseErr) {
      throw new Error(`"family.json" no se pudo interpretar como JSON válido (${(parseErr as Error).message}).`)
    }

    // 3) Validar la forma mínima esperada antes de tocar la base de datos
    if (!Array.isArray(data.persons) || !Array.isArray(data.relationships) || !Array.isArray(data.media)) {
      throw new Error('"family.json" no tiene el formato esperado (faltan personas, relaciones o archivos).')
    }

    // 4) Reunir los blobs de fotos/vídeos desde el ZIP antes de escribir nada en la base de datos,
    // así detectamos archivos que faltan sin dejar la base de datos a medio importar.
    const mediaToStore: Media[] = []
    const missing: string[] = []
    for (const mediaEntry of data.media) {
      const zipFile = zip.file(mediaEntry.storedAs)
      if (!zipFile) {
        missing.push(mediaEntry.fileName ?? mediaEntry.storedAs)
        continue
      }
      // Leemos como ArrayBuffer (no 'blob') y reconstruimos el Blob nosotros mismos.
      // El Blob que devuelve JSZip directamente puede disparar un bug conocido de
      // Safari/WebKit en IndexedDB ("Error preparing Blob/File data to be stored
      // in object store"); reconstruirlo desde el ArrayBuffer lo evita.
      const arrayBuffer = await zipFile.async('arraybuffer')
      const blob = freshBlob(arrayBuffer, mediaEntry.mimeType || guessMimeType(mediaEntry.fileName))
      mediaToStore.push({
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
      })
    }

    // 5) Escribir todo en una única transacción: si algo falla (p. ej. cuota de almacenamiento
    // agotada por vídeos grandes), no queda una importación a medias en la base de datos.
    try {
      await db.transaction('rw', db.persons, db.relationships, db.media, async () => {
        await db.persons.bulkPut(data.persons)
        await db.relationships.bulkPut(data.relationships)
        // Guardamos los archivos multimedia de uno en uno (en vez de bulkPut) para poder
        // señalar exactamente qué archivo falla si el bug de Safari/IndexedDB reaparece.
        for (const m of mediaToStore) {
          try {
            await db.media.put(m)
          } catch (mediaErr) {
            throw new Error(`al guardar "${m.fileName}" (${(mediaErr as Error).message ?? mediaErr})`)
          }
        }
      })
    } catch (dbErr) {
      const name = (dbErr as { name?: string })?.name
      if (name === 'QuotaExceededError') {
        throw new Error('No hay suficiente espacio de almacenamiento en el dispositivo para importar todos los archivos (fotos/vídeos). Libera espacio e inténtalo de nuevo.')
      }
      throw new Error(`Fallo al guardar en la base de datos (${(dbErr as Error).message ?? dbErr}).`)
    }

    await family.loadAll()
    status.value = `Importados ${data.persons.length} personas, ${data.relationships.length} relaciones y ${mediaToStore.length} archivos.`
    if (missing.length) {
      status.value += ` Aviso: ${missing.length} archivo(s) referenciados en family.json no se encontraron dentro del ZIP (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}).`
    }
  } catch (err) {
    // Mostramos el motivo real del error en vez de un mensaje genérico, para poder diagnosticarlo
    console.error('Error al importar familia:', err)
    status.value = `Error al importar: ${(err as Error).message ?? err}`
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
