import { useEffect, useState } from 'react';

export interface KeyboardViewportState {
  /** Current visible viewport height in CSS px (shrinks when the soft keyboard opens). */
  viewportHeight: number;
  /** True when the on-screen soft keyboard is likely open on mobile/tablet. */
  isKeyboardOpen: boolean;
}

const KEYBOARD_THRESHOLD_PX = 120;

function isTextEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return (
      type === 'text' ||
      type === 'search' ||
      type === 'email' ||
      type === 'url' ||
      type === 'tel' ||
      type === 'password' ||
      type === 'number'
    );
  }
  return false;
}

/**
 * Tracks the real visible viewport height using `window.visualViewport`
 * so chat composers and mobile layouts stay fully visible above the Android/iOS soft keyboard.
 */
export function useKeyboardViewport(): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>(() => ({
    viewportHeight:
      typeof window !== 'undefined'
        ? Math.round(window.visualViewport?.height ?? window.innerHeight)
        : 800,
    isKeyboardOpen: false,
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const vv = window.visualViewport;
    let maxHeight = Math.round(Math.max(window.innerHeight, vv?.height ?? 0));
    let lastOrientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';

    const update = () => {
      const orientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
      const currentHeight = Math.round(vv?.height ?? window.innerHeight);

      if (orientation !== lastOrientation) {
        lastOrientation = orientation;
        maxHeight = Math.round(Math.max(window.innerHeight, currentHeight));
      } else if (!isTextEditableElement(document.activeElement) && currentHeight > maxHeight - 40) {
        maxHeight = Math.max(maxHeight, currentHeight);
      } else if (currentHeight > maxHeight) {
        maxHeight = currentHeight;
      }

      const shrunkBy = maxHeight - currentHeight;
      const focusedEditable = isTextEditableElement(document.activeElement);
      const isNarrowViewport = window.innerWidth < 1024;
      const isKeyboardOpen = isNarrowViewport && shrunkBy > KEYBOARD_THRESHOLD_PX && focusedEditable;

      document.body.dataset.keyboardOpen = isKeyboardOpen ? 'true' : 'false';
      document.documentElement.style.setProperty('--lu-vv-height', `${currentHeight}px`);

      setState((prev) => {
        if (prev.viewportHeight === currentHeight && prev.isKeyboardOpen === isKeyboardOpen) {
          return prev;
        }
        return { viewportHeight: currentHeight, isKeyboardOpen };
      });
    };

    const handleFocusChange = () => {
      // Delay briefly so Android/iOS finishes adjusting visualViewport
      window.setTimeout(update, 60);
      window.setTimeout(update, 220);
    };

    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', handleFocusChange);
    document.addEventListener('focusin', handleFocusChange);
    document.addEventListener('focusout', handleFocusChange);

    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', handleFocusChange);
      document.removeEventListener('focusin', handleFocusChange);
      document.removeEventListener('focusout', handleFocusChange);
      delete document.body.dataset.keyboardOpen;
    };
  }, []);

  return state;
}
