import Dexie, { type Table } from 'dexie'
import type { Person, Relationship, Media } from '../types/models'

export class FamilyDatabase extends Dexie {
  persons!: Table<Person, string>
  relationships!: Table<Relationship, string>
  media!: Table<Media, string>

  constructor() {
    super('arbol-genealogico-db')
    this.version(1).stores({
      // id es la clave primaria; el resto son índices para búsquedas rápidas
      persons: 'id, lastName, firstName',
      relationships: 'id, personA, personB, type',
      media: 'id, personId, type',
    })
  }
}

export const db = new FamilyDatabase()
