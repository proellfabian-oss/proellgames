import { type ReactNode, useEffect, useRef } from 'react';

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[85dvh] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-surface text-text backdrop:bg-black/50"
    >
      <div className="p-5">
        <h2 className="mb-3 text-xl">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
