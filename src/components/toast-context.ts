import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastApi {
  push: (message: string, tone?: ToastTone) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast doit être utilisé dans ToastProvider.');
  return value;
}

/** Variante tolérante pour les composants montés seuls (tests, en-tête). */
export function useOptionalToast(): ToastApi | null {
  return useContext(ToastContext);
}
