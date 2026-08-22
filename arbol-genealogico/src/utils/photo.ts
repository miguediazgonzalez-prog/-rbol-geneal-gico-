import type { Media } from '../types/models'

/** Devuelve el estilo CSS object-position a partir del punto focal guardado (0-1). Centro por defecto. */
export function focusStyle(media: Media | undefined | null) {
  const x = media?.focusX ?? 0.5
  const y = media?.focusY ?? 0.5
  return { objectPosition: `${x * 100}% ${y * 100}%` }
}

/**
 * Deduce un mime type a partir de la extensión del archivo. Se usa como último recurso cuando
 * no tenemos el mimeType original (p. ej. ZIPs exportados antes de guardar ese dato).
 */
export function guessMimeType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    heic: 'image/heic',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
  }
  return map[ext] ?? 'application/octet-stream'
}

/**
 * Reconstruye un Blob "limpio" a partir de un ArrayBuffer.
 *
 * Esto evita un bug conocido de WebKit/Safari en IndexedDB
 * ("UnknownError: Error preparing Blob/File data to be stored in object store"),
 * que salta al intentar guardar Blobs no nativos (p. ej. los que devuelve JSZip
 * al leer un archivo dentro de un ZIP) directamente en una object store.
 * Reconstruir el Blob desde su ArrayBuffer antes de guardarlo evita el problema.
 */
export function freshBlob(arrayBuffer: ArrayBuffer, mimeType: string): Blob {
  return new Blob([arrayBuffer], { type: mimeType })
}
