// Comprime fotos a JPG antes de guardarlas, para ocupar mucho menos espacio en el dispositivo
// (las cámaras de móvil suelen generar fotos de varios MB en 4000x3000px, mucho más de lo que
// hace falta para verlas en esta app).
//
// IMPORTANTE: la decodificación/recodificación de imágenes en el navegador (Image.onload,
// canvas.toBlob) puede, en algunos dispositivos y formatos (fotos HEIC mal etiquetadas, ciertas
// versiones de Safari/iOS con canvas muy grandes, etc.), quedarse colgada sin disparar ni el
// evento de éxito ni el de error. Por eso TODO el proceso va protegido con un tiempo máximo: si
// no termina a tiempo, se aborta y se usa el archivo original, para que subir una foto nunca se
// quede bloqueado indefinidamente.

const MAX_DIMENSION = 1600 // lado más largo del resultado, de sobra para pantalla y para imprimir en tamaño normal
const JPEG_QUALITY = 0.82
const TIMEOUT_MS = 12000 // si la compresión no termina en 12s, nos quedamos con el original

export interface CompressImageResult {
  file: File
  changed: boolean
  originalSize: number
  finalSize: number
}

function passthrough(file: File): CompressImageResult {
  return { file, changed: false, originalSize: file.size, finalSize: file.size }
}

/**
 * Intenta convertir/reducir una imagen a JPG comprimido. Si la imagen no es un tipo compatible
 * (gif animado, svg, heic/heif), si algo falla, o si tarda demasiado, devuelve el archivo
 * original sin tocar: esta función NUNCA lanza y NUNCA se queda colgada más de TIMEOUT_MS.
 */
export async function compressImageFile(file: File): Promise<CompressImageResult> {
  if (!file.type.startsWith('image/')) return passthrough(file)
  // Los GIF pueden ser animados: convertirlos a JPG les quitaría la animación
  if (file.type === 'image/gif') return passthrough(file)
  // Los SVG son vectoriales; rasterizarlos no tiene sentido aquí
  if (file.type === 'image/svg+xml') return passthrough(file)
  // HEIC/HEIF (fotos de iPhone): casi ningún navegador salvo Safari puede decodificarlas en
  // <img>/canvas, y donde sí puede, el intento se ha visto quedarse colgado en algunos
  // dispositivos. Además ya vienen bastante comprimidas de por sí, así que las dejamos tal cual.
  const lowerName = file.name.toLowerCase()
  const isHeic = file.type === 'image/heic' || file.type === 'image/heif' || lowerName.endsWith('.heic') || lowerName.endsWith('.heif')
  if (isHeic) return passthrough(file)

  try {
    return await withTimeout(doCompress(file), TIMEOUT_MS)
  } catch (err) {
    console.error('No se pudo comprimir la imagen (o tardó demasiado), se guardará el archivo original:', err)
    return passthrough(file)
  }
}

async function doCompress(file: File): Promise<CompressImageResult> {
  const originalSize = file.size
  const img = await loadImage(file)
  const width = img.naturalWidth || img.width
  const height = img.naturalHeight || img.height
  if (!width || !height) return passthrough(file)

  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height))
  const targetW = Math.max(1, Math.round(width * scale))
  const targetH = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return passthrough(file)

  // Fondo blanco: si la imagen original tenía transparencia (PNG/WebP), el JPG no admite
  // canal alfa y sin esto las zonas transparentes saldrían negras.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetW, targetH)
  ctx.drawImage(img, 0, 0, targetW, targetH)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
  if (!blob) return passthrough(file)

  // Si por lo que sea el resultado pesa igual o más que el original (fotos ya muy comprimidas
  // y pequeñas), nos quedamos con el archivo original
  if (blob.size >= originalSize) return passthrough(file)

  const newName = file.name.replace(/\.[^./\\]+$/, '') + '.jpg'
  const compressed = new File([blob], newName, { type: 'image/jpeg', lastModified: file.lastModified })
  return { file: compressed, changed: true, originalSize, finalSize: compressed.size }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No se pudo decodificar la imagen'))
    }
    img.src = url
  })
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Tiempo de espera agotado tras ${ms}ms`))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}
