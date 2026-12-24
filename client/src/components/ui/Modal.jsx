import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function Modal({ title, onClose, children }) {
  const dialogRef = useRef(null);

  // Close on Escape: a document-level keydown listener, removed again on cleanup.
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const previous = document.activeElement;
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.(); // give focus back to the button that opened the dialog
    };
  }, [onClose]);

  // Rendered into <body> through a portal, so no transformed or clipped ancestor on the page can
  // move it or hide it, and it always stacks above the tab bar.
  return createPortal(
    <div className="fade-in fixed inset-0 z-40 grid items-end bg-scrim sm:place-items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="modal-title"
        className="sheet-up max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-t-[24px] bg-surface-2 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_24px_64px_var(--color-pop-shadow)] sm:max-w-lg sm:rounded-[20px] sm:pb-6"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="modal-title" className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="btn btn-icon -mr-2" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
