"use client";
import { useEffect, useRef, type ReactNode } from "react";

export default function AccessibleDialog({ children, label, onClose, className }: { children: ReactNode; label: string; onClose: () => void; className: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} aria-label={label}
    onCancel={event=>{event.preventDefault();close.current();}}
    onClick={event=>{if(event.target===event.currentTarget)close.current();}}
    className={`m-0 h-full max-h-none w-full max-w-none border-0 ${className}`}>{children}</dialog>;
}
