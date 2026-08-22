<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import JSZip from 'jszip'
import { useFamilyStore } from '../stores/family'
import { db } from '../db/db'
import type { Media, Person, Relationship } from '../types/models'

const family = useFamilyStore()
const router = useRouter()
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
    let data: { persons: Person[]; relationships: Relationship[]; media: (Media & { storedAs: string })[] }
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
      const blob = await zipFile.async('blob')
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

    // 5) Personas y relaciones no llevan blobs: van juntas en una transacción ligera y segura.
    try {
      await db.transaction('rw', db.persons, db.relationships, async () => {
        await db.persons.bulkPut(data.persons)
        await db.relationships.bulkPut(data.relationships)
      })
    } catch (dbErr) {
      throw new Error(`Fallo al guardar personas/relaciones (${(dbErr as Error).message ?? dbErr}).`)
    }

    // 6) Las fotos/vídeos (Blobs) se guardan de uno en uno, cada uno en su propia transacción.
    // IMPORTANTE: meter muchos Blobs en una sola transacción/bulkPut dispara un bug conocido
    // de IndexedDB en Chromium ("Error preparing Blob/File data to be stored in object store"),
    // así que aquí evitamos deliberadamente bulkPut para la tabla de media.
    let storedCount = 0
    const failed: string[] = []
    for (const media of mediaToStore) {
      try {
        await db.media.put(media)
        storedCount++
      } catch (mediaErr) {
        const name = (mediaErr as { name?: string })?.name
        console.error('Error al guardar media:', media.fileName, mediaErr)
        if (name === 'QuotaExceededError') {
          failed.push(`${media.fileName} (sin espacio de almacenamiento)`)
        } else {
          failed.push(media.fileName)
        }
      }
    }

    await family.loadAll()
    status.value = `Importados ${data.persons.length} personas, ${data.relationships.length} relaciones y ${storedCount} de ${mediaToStore.length} archivos.`
    if (missing.length) {
      status.value += ` Aviso: ${missing.length} archivo(s) referenciados en family.json no se encontraron dentro del ZIP (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}).`
    }
    if (failed.length) {
      status.value += ` No se pudieron guardar ${failed.length} archivo(s): ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}.`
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

// --- Borrado total, con opción de copia de seguridad primero ---
type DeleteStage = 'closed' | 'ask-backup' | 'confirm'
const deleteStage = ref<DeleteStage>('closed')
const backupMade = ref(false)
const deletingAll = ref(false)
const confirmText = ref('')
const hasData = computed(() => family.persons.length > 0 || family.relationships.length > 0 || family.media.length > 0)

function openDeleteDialog() {
  deleteStage.value = 'ask-backup'
  backupMade.value = false
  confirmText.value = ''
  status.value = ''
}

function closeDeleteDialog() {
  deleteStage.value = 'closed'
  confirmText.value = ''
}

async function backupThenConfirm() {
  try {
    await exportFamilyInner()
    backupMade.value = true
    deleteStage.value = 'confirm'
  } catch (err) {
    console.error('Error al generar la copia de seguridad:', err)
    status.value = `No se pudo generar la copia de seguridad: ${(err as Error).message ?? err}. No se ha borrado nada.`
    deleteStage.value = 'closed'
  }
}

function skipBackupAndConfirm() {
  backupMade.value = false
  confirmText.value = ''
  deleteStage.value = 'confirm'
}

async function confirmDeleteAll() {
  deletingAll.value = true
  try {
    await family.deleteAllData()
    status.value = 'Se han borrado todos los datos.'
    deleteStage.value = 'closed'
    router.push('/')
  } catch (err) {
    console.error('Error al borrar todos los datos:', err)
    status.value = `Error al borrar: ${(err as Error).message ?? err}`
  } finally {
    deletingAll.value = false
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

    <section class="card danger-card">
      <h2>Zona de peligro</h2>
      <p class="hint">Borra todas las personas, relaciones, fotos y vídeos de este dispositivo. Esta acción no se puede deshacer.</p>
      <button class="danger-btn" :disabled="!hasData" @click="openDeleteDialog">Borrar todo</button>
      <p v-if="!hasData" class="hint">No hay datos que borrar.</p>
    </section>

    <p v-if="status" class="status">{{ status }}</p>

    <!-- Paso 1: preguntar si quiere copia de seguridad antes de borrar -->
    <div v-if="deleteStage === 'ask-backup'" class="overlay" @click.self="closeDeleteDialog">
      <div class="dialog">
        <h3>¿Hacer una copia de seguridad antes?</h3>
        <p>Vas a borrar todas las personas, relaciones, fotos y vídeos guardados en este dispositivo. Te recomendamos exportar primero una copia de seguridad por si la necesitas más adelante.</p>
        <div class="dialog-actions">
          <button class="cta" @click="backupThenConfirm">Hacer copia de seguridad y continuar</button>
          <button class="secondary" @click="skipBackupAndConfirm">Borrar sin copia de seguridad</button>
          <button class="text-btn" @click="closeDeleteDialog">Cancelar</button>
        </div>
      </div>
    </div>

    <!-- Paso 2: confirmación final -->
    <div v-else-if="deleteStage === 'confirm'" class="overlay" @click.self="closeDeleteDialog">
      <div class="dialog">
        <h3>Confirmar borrado total</h3>
        <p v-if="backupMade">
          Se ha descargado la copia de seguridad. Ahora se borrarán <strong>todas</strong> las personas, relaciones, fotos y vídeos de este dispositivo. Esta acción no se puede deshacer.
        </p>
        <p v-else>
          <strong>No se ha hecho copia de seguridad.</strong> Se borrarán <strong>todas</strong> las personas, relaciones, fotos y vídeos de este dispositivo, sin posibilidad de recuperarlos. Esta acción no se puede deshacer.
        </p>
        <template v-if="!backupMade">
          <label class="confirm-label">
            Escribe <strong>BORRAR</strong> para confirmar
            <input v-model="confirmText" type="text" autocomplete="off" class="confirm-input" placeholder="BORRAR" />
          </label>
        </template>
        <div class="dialog-actions">
          <button
            class="danger-btn"
            :disabled="deletingAll || (!backupMade && confirmText.trim().toUpperCase() !== 'BORRAR')"
            @click="confirmDeleteAll"
          >
            {{ deletingAll ? 'Borrando...' : 'Sí, borrar todo' }}
          </button>
          <button class="text-btn" :disabled="deletingAll" @click="closeDeleteDialog">Cancelar</button>
        </div>
      </div>
    </div>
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
.danger-card {
  border-color: #d8b4a8;
  background: #fdf5f2;
}
.danger-card h2 {
  color: #a3392c;
}
.danger-btn {
  background: #a3392c;
  color: white;
  border: none;
  padding: 10px 18px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}
.danger-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(35, 34, 32, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 100;
}
.dialog {
  background: var(--paper-raised, white);
  border-radius: var(--radius-md);
  padding: 22px;
  max-width: 420px;
  width: 100%;
  box-shadow: 0 8px 30px rgba(35, 34, 32, 0.25);
}
.dialog h3 {
  font-family: var(--font-display);
  font-size: 1.15rem;
  margin-bottom: 10px;
}
.dialog p {
  font-size: 0.88rem;
  color: var(--ink);
  line-height: 1.4;
  margin-bottom: 12px;
}
.confirm-label {
  display: block;
  font-size: 0.85rem;
  color: var(--ink-soft);
  margin-bottom: 14px;
}
.confirm-input {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  font-family: var(--font-body);
  box-sizing: border-box;
}
.dialog-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.secondary {
  background: none;
  border: 1px solid var(--line);
  color: var(--ink);
  padding: 10px 18px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}
.text-btn {
  background: none;
  border: none;
  color: var(--ink-soft);
  padding: 8px;
  cursor: pointer;
  font-size: 0.85rem;
}
.text-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
