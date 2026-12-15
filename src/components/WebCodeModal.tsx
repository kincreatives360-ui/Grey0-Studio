'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useWebStore } from '@/store/useWebStore';

// Web mode (SPIKE) — the source editor, fullscreen.
// It opens on first entry (there is nothing to do without source) and closes
// once the user is done, handing the whole window back to the stage. Code is
// entered rarely and tweaked constantly, so it earns a modal, not a column.
//
// SECURITY WARNING: This is a LOCAL-ONLY SPIKE. The iframe is same-origin and
// the evaluated code runs with FULL ACCESS to localStorage, IndexedDB, and cookies.
// NEVER paste untrusted code here. For production use, this would need an opaque-
// origin iframe with postMessage bridging.

export default function WebCodeModal() {
  const [tab, setTab] = useState<'source' | 'css'>('source');
  const source = useWebStore((s) => s.source);
  const css = useWebStore((s) => s.css);
  const setSource = useWebStore((s) => s.setSource);
  const setCss = useWebStore((s) => s.setCss);
  const setCodeOpen = useWebStore((s) => s.setCodeOpen);
  const compileError = useWebStore((s) => s.compileError);
  const [showWarning, setShowWarning] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCodeOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCodeOpen]);

  return (
    <div className="modal-backdrop" onClick={() => setCodeOpen(false)}>
      <div className="modal web-modal" role="dialog" aria-modal="true" aria-label="Web code editor" onClick={(e) => e.stopPropagation()}>
        <header className="web-modal-head">
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'source'}
              className={`tab tab-beta ${tab === 'source' ? 'active' : ''}`}
              onClick={() => setTab('source')}
            >
              JSX / TSX / HTML
              <span className="beta-tag">BETA</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'css'}
              className={`tab ${tab === 'css' ? 'active' : ''}`}
              onClick={() => setTab('css')}
            >
              CSS
            </button>
          </div>
          <button type="button" className="btn primary" onClick={() => setCodeOpen(false)}>Done</button>
        </header>

        {showWarning && (
          <div className="web-security-warning" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <strong>⚠️ Security Warning — Local-Only Spike</strong>
              <p>This Web mode runs pasted code in a same-origin iframe with FULL ACCESS to your projects, uploads, and browser storage. 
              <strong>NEVER paste untrusted code here.</strong> For production, this requires an opaque-origin iframe with postMessage bridging.</p>
            </div>
            <button type="button" className="web-warning-dismiss" onClick={() => setShowWarning(false)} aria-label="Dismiss warning">
              <X size={14} />
            </button>
          </div>
        )}

        <div className="web-modal-body">
          {tab === 'source' ? (
            <textarea
              className="web-editor-full"
              spellCheck={false}
              autoFocus
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder={'Paste a component, or a bare JSX element.\n\nexport default function MyComponent() {\n  return <div>hi</div>;\n}'}
            />
          ) : (
            <textarea
              className="web-editor-full"
              spellCheck={false}
              autoFocus
              value={css}
              onChange={(e) => setCss(e.target.value)}
              placeholder=".card { ... }"
            />
          )}
        </div>

        <footer className="web-modal-foot">
          {compileError ? (
            <span className="web-modal-err">{compileError}</span>
          ) : (
            <span className="web-modal-ok">
              Only <code>react</code> imports resolve. Editing the source clears the selection.
              Tailwind-like utilities are bundled (no CDN).
            </span>
          )}
        </footer>
      </div>
    </div>
  );
}
