const MAX_DIMENSION = 1600 // px, de lado más largo — de sobra para pantallas de móvil/tablet
const JPEG_QUALITY = 0.85
const SKIP_COMPRESSION_UNDER = 400 * 1024 // no merece la pena tocar fotos ya pequeñas

/**
 * Redimensiona/comprime una foto antes de guardarla en IndexedDB. Las fotos de cámara
 * de móvil actuales pesan 8-20MB cada una: sin esto, la base de datos local crece muy
 * rápido, el export ZIP se vuelve enorme y es fácil chocar con la cuota de
 * almacenamiento del navegador.
 *
 * Si el archivo ya es pequeño, o si el navegador no consigue decodificarlo (p. ej.
 * algunos .heic en navegadores sin soporte), se devuelve el archivo original sin tocar.
 */
export async function compressImageIfNeeded(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size <= SKIP_COMPRESSION_UNDER) {
    return file
  }

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) return file
    // Si por lo que sea el resultado comprimido saliera más pesado que el original, nos quedamos con el original
    return blob.size < file.size ? blob : file
  } catch {
    // Formato no decodificable por el navegador (p. ej. algunos HEIC): usar el original
    return file
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
