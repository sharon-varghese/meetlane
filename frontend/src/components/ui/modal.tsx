"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/** Accessible dialog built on <dialog> (focus trap + Escape handled by the browser). */
export function Modal({ open, title, onClose, children, footer }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-ink-700 bg-ink-900 p-0 text-ink-200 backdrop:bg-black/60"
    >
      <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        <button aria-label="Close" onClick={onClose} className="text-ink-400 hover:text-white">
          <X size={18} />
        </button>
      </div>
      <div className="px-5 py-4">{children}</div>
      {footer && (
        <div className="flex justify-end gap-2 border-t border-ink-700 px-5 py-3">{footer}</div>
      )}
    </dialog>
  );
}
