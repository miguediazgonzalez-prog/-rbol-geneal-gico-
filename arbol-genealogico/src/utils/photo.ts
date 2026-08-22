import type { Media } from '../types/models'

/** Devuelve el estilo CSS object-position a partir del punto focal guardado (0-1). Centro por defecto. */
export function focusStyle(media: Media | undefined | null) {
  const x = media?.focusX ?? 0.5
  const y = media?.focusY ?? 0.5
  return { objectPosition: `${x * 100}% ${y * 100}%` }
}
