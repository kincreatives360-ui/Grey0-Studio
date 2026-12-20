'use client';

import { useRef } from 'react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export default function MobileSheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLElement>(null);
  useFocusTrap(sheetRef, { onEscape: onClose });

  return (
    <div className="mobile-sheet-backdrop" onPointerDown={(event) => { event.stopPropagation(); onClose(); }}>
      <section
        ref={sheetRef}
        tabIndex={-1}
        className="mobile-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="mobile-sheet-grip" aria-hidden="true" />
        <header className="mobile-sheet-head">
          <strong>{title}</strong>
          <button type="button" className="mobile-sheet-close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="mobile-sheet-body">{children}</div>
      </section>
    </div>
  );
}
