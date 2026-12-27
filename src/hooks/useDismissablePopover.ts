import { RefObject, useEffect } from 'react';

export interface ContainsNodeLike<T = Node | null> {
  contains: (target: T) => boolean;
}

/**
 * Determines whether an outside pointer event should dismiss an open popover.
 */
export function shouldDismissOnPointerDown<T>(
  isOpen: boolean,
  containers: readonly (ContainsNodeLike<T> | null | undefined)[],
  target: T | null | undefined
): boolean {
  if (!isOpen || !target) return false;
  for (const c of containers) {
    if (c && c.contains(target)) return false;
  }
  return true;
}

/**
 * Determines whether a keydown event should dismiss an open popover.
 * Ignores IME composition and yields when a foreground [aria-modal="true"] dialog sits above.
 */
export function shouldDismissOnEscape(
  isOpen: boolean,
  key: string,
  opts?: { isComposing?: boolean; hasForegroundModal?: boolean }
): boolean {
  if (!isOpen || key !== 'Escape') return false;
  if (opts?.isComposing) return false;
  if (opts?.hasForegroundModal) return false;
  return true;
}

export type PopoverDismissReason = 'escape' | 'pointerdown';

/**
 * Keyboard Escape dismissal returns focus to the popover's trigger button;
 * outside pointerdown clicks must NOT steal focus away from the newly clicked element.
 */
export function shouldRestoreFocusOnDismiss(reason: PopoverDismissReason): boolean {
  return reason === 'escape';
}

/**
 * Dismisses floating menus and popovers on outside pointerdown or Escape key
 * (calling preventDefault in capture phase so global atlas hotkeys do not clear map selection).
 */
export function useDismissablePopover(
  isOpen: boolean,
  onClose: (reason: PopoverDismissReason) => void,
  refs: readonly RefObject<HTMLElement | null>[]
): void {
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const nodes = refs.map((r) => r.current);
      if (shouldDismissOnPointerDown(true, nodes, e.target as Node | null)) {
        onClose('pointerdown');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const popoverInsideModal = refs.some((r) => Boolean(r.current?.closest('[aria-modal="true"]')));
      const hasForegroundModal =
        !popoverInsideModal &&
        typeof document !== 'undefined' &&
        Boolean(document.querySelector('[aria-modal="true"]'));
      if (
        shouldDismissOnEscape(true, e.key, {
          isComposing: e.isComposing || e.key === 'Process' || e.keyCode === 229,
          hasForegroundModal,
        })
      ) {
        e.preventDefault();
        e.stopPropagation();
        onClose('escape');
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onClose, refs]);
}
