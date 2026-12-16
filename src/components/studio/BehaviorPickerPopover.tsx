'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Plus } from 'lucide-react';
import { searchBehaviors, type BehaviorCategory } from '@/lib/behaviors';

interface BehaviorPickerPopoverProps {
  anchorEl: HTMLElement | null;
  onSelect: (behaviorId: string) => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: BehaviorCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'motion', label: 'Motion' },
  { id: 'depth', label: 'Depth' },
  { id: 'deform', label: 'Deform' },
];

export default function BehaviorPickerPopover({
  anchorEl,
  onSelect,
  onClose,
}: BehaviorPickerPopoverProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<BehaviorCategory | 'all'>('all');
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const results = searchBehaviors(query, category === 'all' ? undefined : category);

  useLayoutEffect(() => {
    if (!anchorEl || typeof window === 'undefined') return;
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.min(284, window.innerWidth - 24);
    const popH = Math.min(360, window.innerHeight - 24);
    const left = Math.max(12, Math.min(rect.right - popW, window.innerWidth - popW - 12));
    const top =
      rect.bottom + 8 + popH <= window.innerHeight - 12
        ? rect.bottom + 8
        : Math.max(12, rect.top - popH - 8);
    setPos({ top, left });
  }, [anchorEl]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || anchorEl?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchorEl, onClose]);

  if (!pos || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popRef}
      className="st-beh-popover"
      role="dialog"
      aria-modal="true"
      aria-label="Add Behavior"
      style={{ position: 'fixed', top: pos.top, left: pos.left }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="st-beh-search">
        <Search size={13} />
        <input
          type="text"
          autoFocus
          placeholder="Search behaviors (rotate, wave, float…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="st-beh-cats">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={category === c.id ? 'is-active' : ''}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="st-beh-list">
        {results.length === 0 ? (
          <div className="st-beh-empty">No matching behaviors.</div>
        ) : (
          results.map((b) => (
            <button
              key={b.id}
              type="button"
              className="st-beh-item"
              onClick={() => {
                onSelect(b.id);
                onClose();
              }}
            >
              <div className="st-beh-item-main">
                <span className="st-beh-item-title">{b.label}</span>
                <span className="st-beh-item-desc">{b.description}</span>
              </div>
              <Plus size={13} className="st-beh-item-plus" />
            </button>
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}
