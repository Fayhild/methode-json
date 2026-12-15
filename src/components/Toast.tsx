import type { ToastMessage } from '../types';

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  const toneClasses =
    toast.tone === 'error'
      ? 'border-[#f14c4c] bg-[#2d1a1a] text-[#f8b4b4]'
      : toast.tone === 'success'
        ? 'border-[#388a34] bg-[#1d2a1d] text-[#a6e3a1]'
        : 'border-[#3794ff] bg-[#252526] text-[#e4e4e4]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-1/2 z-50 -translate-x-1/2 border px-4 py-2 text-sm shadow-lg transition-opacity sm:left-auto sm:right-5 sm:translate-x-0 ${toneClasses}`}
    >
      {toast.text}
    </div>
  );
}
