// Tipos de dato principales de la app de árbol genealógico

// 'parent': personA es padre/madre de personB (la relación "child" es la misma
// arista vista desde el otro lado, así que no se almacena por duplicado).
// 'friend': relación no familiar (amigo/amiga), no participa en el cálculo de parentesco de sangre.
export type RelationshipType = 'parent' | 'spouse' | 'partner' | 'sibling' | 'friend'

export type Sex = 'M' | 'F' | 'X' // X = no especificado; afecta solo al texto del parentesco

export interface Person {
  id: string // UUID
  firstName: string
  lastName: string
  sex: Sex // necesario para generar parentescos correctos en español (hijo/hija, tío/tía...)
  photoId?: string // id de Media (foto principal)
  birthDate?: string // ISO date, opcional
  deathDate?: string // ISO date, opcional
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface Relationship {
  id: string // UUID
  personA: string // id de Person
  personB: string // id de Person
  type: RelationshipType
  createdAt: string
}

export type MediaType = 'photo' | 'video'

export interface Media {
  id: string // UUID
  personId: string
  type: MediaType
  fileName: string
  title?: string
  blob: Blob
  isPrimary?: boolean
  createdAt: string
  // Punto focal para recortes en miniatura (avatar, mosaico...). 0-1, por defecto 0.5/0.5 (centro).
  focusX?: number
  focusY?: number
}

// Resultado del cálculo de parentesco
export interface RelationshipResult {
  label: string // ej. "abuelo", "primo segundo"
  distance: number // grados de separación
  path: PathStep[] // camino familiar completo
}

export interface PathStep {
  personId: string
  personName: string
  viaRelation: RelationshipType | null // relación con el paso anterior
  label: string // etiqueta descriptiva del paso, ej. "madre"
}
