import { createContext, useCallback, useContext, useState } from 'react';
import { Check, CircleAlert } from 'lucide-react';

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, tone = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="fixed inset-x-4 bottom-[calc(max(env(safe-area-inset-bottom),8px)+5.5rem)] z-50 flex flex-col items-center gap-2 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:items-end" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="flex max-w-sm items-center gap-2.5 rounded-2xl bg-raised px-4 py-3 text-sm shadow-[0_12px_32px_var(--color-pop-shadow)]">
            {t.tone === 'success' && <Check size={16} className="shrink-0 text-accent" aria-hidden />}
            {t.tone === 'error' && <CircleAlert size={16} className="shrink-0 text-danger" aria-hidden />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
