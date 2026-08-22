import { defineStore } from 'pinia'
import { v4 as uuidv4 } from 'uuid'
import { db } from '../db/db'
import type { Person, Relationship, Media, RelationshipType, Sex } from '../types/models'
import { getRelationship } from '../engine/RelationshipEngine'
import { compressImageIfNeeded } from '../utils/image'

const CURRENT_USER_KEY = 'arbol-genealogico:currentUserId'

export const useFamilyStore = defineStore('family', {
  state: () => ({
    persons: [] as Person[],
    relationships: [] as Relationship[],
    media: [] as Media[],
    currentUserId: localStorage.getItem(CURRENT_USER_KEY) as string | null,
    loaded: false,
  }),

  getters: {
    currentUser(state): Person | undefined {
      return state.persons.find((p) => p.id === state.currentUserId)
    },
    personById: (state) => (id: string) => state.persons.find((p) => p.id === id),
    mediaForPerson: (state) => (personId: string) => state.media.filter((m) => m.personId === personId),
    primaryPhotoFor: (state) => (personId: string) => {
      const person = state.persons.find((p) => p.id === personId)
      if (!person?.photoId) return undefined
      return state.media.find((m) => m.id === person.photoId)
    },
    parentIdsOf: (state) => (personId: string) =>
      state.relationships.filter((r) => r.type === 'parent' && r.personB === personId).map((r) => r.personA),
    childIdsOf: (state) => (personId: string) =>
      state.relationships.filter((r) => r.type === 'parent' && r.personA === personId).map((r) => r.personB),
    spouseIdsOf: (state) => (personId: string) =>
      state.relationships
        .filter((r) => (r.type === 'spouse' || r.type === 'partner') && (r.personA === personId || r.personB === personId))
        .map((r) => (r.personA === personId ? r.personB : r.personA)),
    siblingIdsOf: (state) => (personId: string) => {
      const explicit = state.relationships
        .filter((r) => r.type === 'sibling' && (r.personA === personId || r.personB === personId))
        .map((r) => (r.personA === personId ? r.personB : r.personA))
      const myParents = state.relationships.filter((r) => r.type === 'parent' && r.personB === personId).map((r) => r.personA)
      const derived = state.relationships
        .filter((r) => r.type === 'parent' && myParents.includes(r.personA) && r.personB !== personId)
        .map((r) => r.personB)
      return Array.from(new Set([...explicit, ...derived]))
    },
    friendIdsOf: (state) => (personId: string) =>
      state.relationships
        .filter((r) => r.type === 'friend' && (r.personA === personId || r.personB === personId))
        .map((r) => (r.personA === personId ? r.personB : r.personA)),
    totalMediaBytes: (state) => state.media.reduce((sum, m) => sum + (m.blob?.size ?? 0), 0),
  },

  actions: {
    async loadAll() {
      const [persons, relationships, media] = await Promise.all([
        db.persons.toArray(),
        db.relationships.toArray(),
        db.media.toArray(),
      ])
      this.persons = persons
      this.relationships = relationships
      this.media = media
      this.loaded = true
    },

    setCurrentUser(id: string) {
      this.currentUserId = id
      localStorage.setItem(CURRENT_USER_KEY, id)
    },

    async createPerson(input: { firstName: string; lastName: string; sex: Sex; birthDate?: string; deathDate?: string; notes?: string }) {
      const now = new Date().toISOString()
      const person: Person = {
        id: uuidv4(),
        firstName: input.firstName,
        lastName: input.lastName,
        sex: input.sex,
        birthDate: input.birthDate,
        deathDate: input.deathDate,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      }
      await db.persons.add(person)
      this.persons.push(person)
      return person
    },

    async updatePerson(id: string, changes: Partial<Person>) {
      const updated = { ...changes, updatedAt: new Date().toISOString() }
      await db.persons.update(id, updated)
      const idx = this.persons.findIndex((p) => p.id === id)
      if (idx !== -1) this.persons[idx] = { ...this.persons[idx], ...updated }
    },

    async deletePerson(id: string) {
      // Evitar archivos multimedia huérfanos: borrar su media también
      const orphanMedia = this.media.filter((m) => m.personId === id)
      await db.media.bulkDelete(orphanMedia.map((m) => m.id))
      const orphanRels = this.relationships.filter((r) => r.personA === id || r.personB === id)
      await db.relationships.bulkDelete(orphanRels.map((r) => r.id))
      await db.persons.delete(id)

      this.media = this.media.filter((m) => m.personId !== id)
      this.relationships = this.relationships.filter((r) => r.personA !== id && r.personB !== id)
      this.persons = this.persons.filter((p) => p.id !== id)
    },

    async addRelationship(personA: string, personB: string, type: RelationshipType) {
      const rel: Relationship = { id: uuidv4(), personA, personB, type, createdAt: new Date().toISOString() }
      await db.relationships.add(rel)
      this.relationships.push(rel)
      return rel
    },

    async removeRelationship(id: string) {
      await db.relationships.delete(id)
      this.relationships = this.relationships.filter((r) => r.id !== id)
    },

    async addMedia(personId: string, type: Media['type'], file: File, makesPrimary = false) {
      const blob = type === 'photo' ? await compressImageIfNeeded(file) : file
      const media: Media = {
        id: uuidv4(),
        personId,
        type,
        fileName: file.name,
        blob,
        isPrimary: makesPrimary,
        createdAt: new Date().toISOString(),
      }
      try {
        await db.media.add(media)
      } catch (err) {
        // Cuota de almacenamiento del navegador agotada (frecuente con vídeos grandes
        // o muchas fotos sin comprimir): avisamos con un mensaje claro en vez de
        // dejar que falle en silencio.
        if (err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'QuotaExceeded')) {
          throw new Error(
            'No hay espacio suficiente en este dispositivo para guardar el archivo. Prueba a liberar espacio o exporta la familia y continúa en otro dispositivo.',
          )
        }
        throw err
      }
      this.media.push(media)
      if (makesPrimary) {
        await this.updatePerson(personId, { photoId: media.id })
      }
      return media
    },

    async deleteMedia(id: string) {
      await db.media.delete(id)
      this.media = this.media.filter((m) => m.id !== id)
    },

    async setMediaFocus(mediaId: string, focusX: number, focusY: number) {
      await db.media.update(mediaId, { focusX, focusY })
      const idx = this.media.findIndex((m) => m.id === mediaId)
      if (idx !== -1) this.media[idx] = { ...this.media[idx], focusX, focusY }
    },

    /** Parentesco de `targetId` respecto al usuario actual (o a `fromId` si se indica) */
    relationshipLabel(targetId: string, fromId?: string) {
      const ego = fromId ?? this.currentUserId
      if (!ego) return null
      return getRelationship(ego, targetId, this.persons, this.relationships)
    },
  },
})
