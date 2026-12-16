'use client';

import { useMemo, useRef, useState } from 'react';
import { Bookmark, Search, Trash2, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { catalogTemplateList } from '@/templates';
import { deleteStudioMacro, listStudioMacros, type StudioMacro } from '@/lib/studio';
import { useStudioStore } from '@/store/useStudioStore';
import AppDropdown from '@/components/AppDropdown';

interface StudioTemplateModalProps {
  onClose: () => void;
}

export default function StudioTemplateModal({ onClose }: StudioTemplateModalProps) {
  const loadTemplateIntoActiveShot = useStudioStore((s) => s.loadTemplateIntoActiveShot);
  const loadMacroIntoActiveShot = useStudioStore((s) => s.loadMacroIntoActiveShot);
  const [macros, setMacros] = useState<StudioMacro[]>(() => listStudioMacros());
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, { onEscape: onClose, autoFocus: false });

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const t of catalogTemplateList) set.add(t.meta.group);
    return Array.from(set).sort();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalogTemplateList.filter((t) => {
      if (group !== 'all' && t.meta.group !== group) return false;
      if (!q) return true;
      return (
        t.meta.name.toLowerCase().includes(q) ||
        t.meta.group.toLowerCase().includes(q) ||
        t.meta.id.toLowerCase().includes(q)
      );
    });
  }, [query, group]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        tabIndex={-1}
        className="modal st-tpl-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="st-tpl-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <span id="st-tpl-modal-title">Deconstructed Templates ({filtered.length})</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close templates">
            <X size={15} />
          </button>
        </div>

        <div className="st-tpl-controls">
          <div className="st-beh-search" style={{ flex: 1 }}>
            <Search size={13} />
            <input
              type="text"
              autoFocus
              placeholder="Search 469 templates (Orbit, Paper, Parallax, Grid…)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div style={{ width: 170 }}>
            <AppDropdown
              ariaLabel="Template group"
              value={group}
              options={[
                { value: 'all', label: 'All Groups' },
                ...groups.map((g) => ({ value: g, label: g })),
              ]}
              onChange={setGroup}
            />
          </div>
        </div>

        {macros.length > 0 && (
          <div className="st-macro-section">
            <div className="st-macro-head">
              <Bookmark size={12} /> My Saved Macros ({macros.length})
            </div>
            <div className="st-macro-grid">
              {macros.map((m) => (
                <div key={m.id} className="st-macro-card">
                  <button
                    type="button"
                    className="st-macro-load"
                    onClick={() => {
                      loadMacroIntoActiveShot(m);
                      onClose();
                    }}
                  >
                    <span className="st-tpl-name">{m.name}</span>
                    <span className="st-tpl-group">
                      {m.layerSnapshot.kind} · {m.layerSnapshot.behaviors.length} behaviors
                    </span>
                  </button>
                  <button
                    type="button"
                    className="st-macro-del"
                    aria-label={`Delete macro ${m.name}`}
                    onClick={() => setMacros(deleteStudioMacro(m.id))}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="st-tpl-grid">
          {filtered.slice(0, 120).map((t) => (
            <button
              key={t.meta.id}
              type="button"
              className="st-tpl-card"
              onClick={() => {
                loadTemplateIntoActiveShot(t.meta.id);
                onClose();
              }}
            >
              <span className="st-tpl-name">{t.meta.name}</span>
              <span className="st-tpl-group">{t.meta.group}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
