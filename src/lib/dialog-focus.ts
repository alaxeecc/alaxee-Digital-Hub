import { nextTick, onUnmounted, watch, type Ref } from 'vue'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Keep keyboard focus inside an open modal dialog, support Escape, and return
 * focus to the element that opened it. Dialogs should have tabindex="-1" as a
 * fallback target when no interactive controls are available.
 */
export function useDialogFocus(
  isOpen: Readonly<Ref<boolean>>,
  dialogRef: Readonly<Ref<HTMLElement | null>>,
  onEscape: () => void,
) {
  let previousFocus: HTMLElement | null = null
  let keydownHandler: ((event: KeyboardEvent) => void) | null = null

  function getFocusableElements() {
    const dialog = dialogRef.value
    if (!dialog) return []

    return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => {
      if (element.closest('[inert], [aria-hidden="true"]')) return false
      const style = window.getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0
    })
  }

  function removeKeydownHandler() {
    if (keydownHandler) document.removeEventListener('keydown', keydownHandler)
    keydownHandler = null
  }

  watch(isOpen, async (open) => {
    if (open) {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      const dialog = dialogRef.value
      if (!isOpen.value || !dialog) return

      const focusable = getFocusableElements()
      ;(focusable[0] ?? dialog).focus({ preventScroll: true })

      keydownHandler = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onEscape()
          return
        }
        if (event.key !== 'Tab') return

        const elements = getFocusableElements()
        const currentIndex = elements.findIndex((element) => element === document.activeElement)
        if (!elements.length) {
          event.preventDefault()
          dialogRef.value?.focus({ preventScroll: true })
        } else if (event.shiftKey && currentIndex <= 0) {
          event.preventDefault()
          elements[elements.length - 1].focus({ preventScroll: true })
        } else if (!event.shiftKey && currentIndex === elements.length - 1) {
          event.preventDefault()
          elements[0].focus({ preventScroll: true })
        } else if (currentIndex === -1) {
          event.preventDefault()
          elements[0].focus({ preventScroll: true })
        }
      }
      document.addEventListener('keydown', keydownHandler)
      return
    }

    removeKeydownHandler()
    await nextTick()
    const target = previousFocus
    previousFocus = null
    if (target?.isConnected) target.focus({ preventScroll: true })
  }, { flush: 'post' })

  onUnmounted(() => {
    removeKeydownHandler()
    const target = previousFocus
    previousFocus = null
    if (target?.isConnected) target.focus({ preventScroll: true })
  })
}
