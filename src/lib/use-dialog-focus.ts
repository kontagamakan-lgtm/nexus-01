import { useCallback, useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let inertHolders = 0;

export function dialogFocusables(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.getAttribute('aria-hidden') !== 'true' && !element.hasAttribute('hidden'),
  );
}

interface DialogFocusOptions {
  active: boolean;
  containerRef: { current: HTMLElement | null };
  initialFocusRef?: { current: HTMLElement | null };
  onEscape?: () => void;
  resetKey?: unknown;
}

export function useDialogFocus({
  active,
  containerRef,
  initialFocusRef,
  onEscape,
  resetKey,
}: DialogFocusOptions) {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const escapeRef = useRef(onEscape);

  useEffect(() => {
    escapeRef.current = onEscape;
  });

  const focusInitial = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const focusables = dialogFocusables(container);
    const preferred = initialFocusRef?.current;
    if (preferred && focusables.includes(preferred)) {
      preferred.focus();
      return;
    }
    if (focusables[0]) {
      focusables[0].focus();
      return;
    }
    container.tabIndex = -1;
    container.focus();
  }, [containerRef, initialFocusRef]);

  useEffect(() => {
    if (!active) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focusInitial();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!escapeRef.current) return;
        event.preventDefault();
        escapeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusables = dialogFocusables(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.tabIndex = -1;
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const index = current ? focusables.indexOf(current) : -1;
      if (index === -1) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && index === 0) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && index === focusables.length - 1) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const appContent = document.getElementById('app-content');
    inertHolders += 1;
    appContent?.setAttribute('inert', '');

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      inertHolders = Math.max(0, inertHolders - 1);
      if (inertHolders === 0) appContent?.removeAttribute('inert');
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && previous.isConnected) previous.focus();
    };
  }, [active, containerRef, focusInitial]);

  // Recentre le focus quand le rendu rend l'élément actif inutilisable (bouton désactivé).
  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const current = document.activeElement;
    if (current instanceof HTMLElement && container.contains(current)) {
      if (current === container || current.matches(FOCUSABLE_SELECTOR)) return;
    }
    focusInitial();
  });

  // Nouvelle demande dans la même session (file d'approbation) : retour au choix sûr.
  useEffect(() => {
    if (!active || resetKey === undefined) return;
    focusInitial();
  }, [active, resetKey, focusInitial]);
}
