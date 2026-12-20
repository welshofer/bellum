import { RefObject, useEffect } from 'react';

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Pure Tab-wrap index resolver for accessible modal focus traps.
 * Returns the index to focus when wrapping across modal boundaries or recovering
 * focus from outside the container, or `null` when native Tab can proceed normally.
 */
export function resolveFocusTrapWrapTarget(
  currentIndex: number,
  count: number,
  shiftKey: boolean
): number | null {
  if (count <= 0) return null;
  if (currentIndex < 0) {
    return shiftKey ? count - 1 : 0;
  }
  if (shiftKey) {
    return currentIndex === 0 ? count - 1 : null;
  }
  return currentIndex >= count - 1 ? 0 : null;
}

export interface FocusableElementLike {
  parentElement: FocusableElementLike | null;
  hidden?: boolean;
  inert?: boolean;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  style?: { display?: string; visibility?: string };
}

/**
 * Checks whether an element is genuinely focusable inside `container`,
 * walking ancestors up to `container` and rejecting elements inside
 * `display: none`, `visibility: hidden`, `[hidden]`, `[inert]`, or `[aria-hidden="true"]` subtrees.
 */
export function isElementFocusableInTree(
  el: FocusableElementLike | null | undefined,
  container: FocusableElementLike | null | undefined,
  getComputedStyleFn?: (
    node: FocusableElementLike
  ) => { display?: string; visibility?: string } | null
): boolean {
  if (!el) return false;
  if (el.hasAttribute('disabled')) return false;
  const resolveStyle =
    getComputedStyleFn ??
    (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? (node: FocusableElementLike) =>
          typeof Element !== 'undefined' && node instanceof Element
            ? window.getComputedStyle(node)
            : (node.style ?? null)
      : (node: FocusableElementLike) => node.style ?? null);

  let cur: FocusableElementLike | null = el;
  let depth = 0;
  while (cur && depth < 128) {
    if (cur.getAttribute('aria-hidden') === 'true') return false;
    if (cur.hidden === true || cur.hasAttribute('hidden')) return false;
    if (cur.inert === true || cur.hasAttribute('inert')) return false;
    const style = resolveStyle(cur);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    if (cur === container) break;
    cur = cur.parentElement;
    depth += 1;
  }
  return true;
}

function getVisibleFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  // Allow sr-only inputs (e.g. file upload input styled with sr-only) while skipping hidden/inert subtrees
  return nodes.filter((el) => isElementFocusableInTree(el, container));
}

/**
 * Traps Tab / Shift+Tab focus inside an open modal dialog container, moves focus
 * into the dialog on open, and restores focus to the triggering element on close.
 */
export function useFocusTrap(
  active: boolean,
  containerRef: RefObject<HTMLElement | null>,
  initialFocusRef?: RefObject<HTMLElement | null>
): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const rafId = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      const explicitTarget = initialFocusRef?.current;
      if (explicitTarget && container.contains(explicitTarget)) {
        explicitTarget.focus();
        return;
      }
      if (!container.contains(document.activeElement)) {
        const focusables = getVisibleFocusableElements(container);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          container.focus();
        }
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusables = getVisibleFocusableElements(container);
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const currentIdx = activeEl ? focusables.indexOf(activeEl) : -1;
      const wrapIdx = resolveFocusTrapWrapTarget(currentIdx, focusables.length, e.shiftKey);
      if (wrapIdx !== null) {
        e.preventDefault();
        focusables[wrapIdx]?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [active, containerRef, initialFocusRef]);
}
