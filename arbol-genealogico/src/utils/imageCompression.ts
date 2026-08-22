// Comprime fotos a JPG antes de guardarlas, para ocupar mucho menos espacio en el dispositivo
// (las cámaras de móvil suelen generar fotos de varios MB en 4000x3000px, mucho más de lo que
// hace falta para verlas en esta app).

const MAX_DIMENSION = 1600 // lado más largo del resultado, de sobra para pantalla y para imprimir en tamaño normal
const JPEG_QUALITY = 0.82

export interface CompressImageResult {
  file: File
  changed: boolean
  originalSize: number
  finalSize: number
}

/**
 * Intenta convertir/reducir una imagen a JPG comprimido. Si la imagen no es un tipo compatible
 * (gif animado, svg) o si por algún motivo la versión comprimida no es más pequeña, devuelve el
 * archivo original sin tocar.
 */
export async function compressImageFile(file: File): Promise<CompressImageResult> {
  const originalSize = file.size

  if (!file.type.startsWith('image/')) {
    return { file, changed: false, originalSize, finalSize: originalSize }
  }
  // Los GIF pueden ser animados: convertirlos a JPG les quitaría la animación
  if (file.type === 'image/gif') {
    return { file, changed: false, originalSize, finalSize: originalSize }
  }
  // Los SVG son vectoriales; rasterizarlos no tiene sentido aquí
  if (file.type === 'image/svg+xml') {
    return { file, changed: false, originalSize, finalSize: originalSize }
  }

  try {
    const img = await loadImage(file)
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
    const targetW = Math.max(1, Math.round(img.width * scale))
    const targetH = Math.max(1, Math.round(img.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return { file, changed: false, originalSize, finalSize: originalSize }

    // Fondo blanco: si la imagen original tenía transparencia (PNG/WebP), el JPG no admite
    // canal alfa y sin esto las zonas transparentes saldrían negras.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) return { file, changed: false, originalSize, finalSize: originalSize }

    // Si por lo que sea el resultado pesa igual o más que el original (fotos ya muy comprimidas
    // y pequeñas), nos quedamos con el archivo original
    if (blob.size >= originalSize) {
      return { file, changed: false, originalSize, finalSize: originalSize }
    }

    const newName = file.name.replace(/\.[^./\\]+$/, '') + '.jpg'
    const compressed = new File([blob], newName, { type: 'image/jpeg', lastModified: file.lastModified })
    return { file: compressed, changed: true, originalSize, finalSize: compressed.size }
  } catch (err) {
    console.error('No se pudo comprimir la imagen, se guardará el archivo original:', err)
    return { file, changed: false, originalSize, finalSize: originalSize }
  }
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
