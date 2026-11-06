/**
 * Event-driven local pointer coordinates for independently interactive surfaces.
 * No global listeners, animation loop, timer or canvas is created.
 */
export function updatePointerSurface(event: PointerEvent): void {
  if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return

  const surface = event.currentTarget
  if (!(surface instanceof HTMLElement)) return

  const bounds = surface.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) return

  const x = Math.min(bounds.width, Math.max(0, event.clientX - bounds.left))
  const y = Math.min(bounds.height, Math.max(0, event.clientY - bounds.top))
  const normalizedX = x / bounds.width
  const normalizedY = y / bounds.height

  surface.style.setProperty('--pointer-x', `${x}px`)
  surface.style.setProperty('--pointer-y', `${y}px`)
  surface.style.setProperty('--pointer-tilt-x', `${((0.5 - normalizedY) * 1.4).toFixed(2)}deg`)
  surface.style.setProperty('--pointer-tilt-y', `${((normalizedX - 0.5) * 1.4).toFixed(2)}deg`)
}

export function resetPointerSurface(event: PointerEvent): void {
  const surface = event.currentTarget
  if (!(surface instanceof HTMLElement)) return

  surface.style.removeProperty('--pointer-x')
  surface.style.removeProperty('--pointer-y')
  surface.style.removeProperty('--pointer-tilt-x')
  surface.style.removeProperty('--pointer-tilt-y')
}
