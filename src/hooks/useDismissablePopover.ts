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
 */
export function shouldDismissOnEscape(isOpen: boolean, key: string): boolean {
  return isOpen && key === 'Escape';
}

/**
 * Dismisses floating menus and popovers on outside pointerdown or Escape key
 * (calling preventDefault in capture phase so global atlas hotkeys do not clear map selection).
 */
export function useDismissablePopover(
  isOpen: boolean,
  onClose: () => void,
  refs: readonly RefObject<HTMLElement | null>[]
): void {
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const nodes = refs.map((r) => r.current);
      if (shouldDismissOnPointerDown(true, nodes, e.target as Node | null)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldDismissOnEscape(true, e.key)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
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
