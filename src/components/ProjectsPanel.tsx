'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { loadPoster, subscribePosters } from '@/lib/projectPoster';
import { ago } from '@/lib/relativeTime';
import { captureProjectDocument, createProjectBundle, downloadProjectBundle, importProjectBundle } from '@/lib/projectDocuments';
import { listRecovery, readRecovery, type RecoveryEntry } from '@/lib/projectRecovery';

function ProjectPoster({ projectId, name }: { projectId: string; name: string }) {
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => subscribePosters(() => setTick((n) => n + 1)), []);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    loadPoster(projectId)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setPosterUrl(null);
          return;
        }
        url = URL.createObjectURL(blob);
        setPosterUrl(url);
      })
      .catch(() => {
        if (active) setPosterUrl(null);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [projectId, tick]);

  if (posterUrl) {
    return (
      <span className="pj-frame">
        <img className="pj-shot-img" src={posterUrl} alt={name} />
      </span>
    );
  }

  return (
    <span className="pj-frame sketch">
      <span className="pj-noshot">No preview yet</span>
    </span>
  );
}

export default function ProjectsPanel({ onProjectOpen }: { onProjectOpen?: () => void } = {}) {
  const projects = useProjectStore((s) => s.projects);
  const activeId = useProjectStore((s) => s.activeId);
  const open = useProjectStore((s) => s.open);
  const create = useProjectStore((s) => s.create);
  const duplicate = useProjectStore((s) => s.duplicate);
  const rename = useProjectStore((s) => s.rename);
  const remove = useProjectStore((s) => s.remove);
  const lastError = useProjectStore((s) => s.lastError);
  const clearError = useProjectStore((s) => s.clearError);

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [naming, setNaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [recoveryId, setRecoveryId] = useState<string | null>(null);
  const [recoveries, setRecoveries] = useState<RecoveryEntry[]>([]);
  const [transferMessage, setTransferMessage] = useState('');
  const [transferring, setTransferring] = useState(false);

  const transfer = async (action: () => Promise<void>) => {
    setTransferring(true);
    setTransferMessage('');
    try { await action(); }
    catch (error) { setTransferMessage(error instanceof Error ? error.message : 'Project transfer failed.'); }
    finally { setTransferring(false); }
  };
  const exportProject = () => transfer(async () => {
    const project = projects.find((p) => p.id === activeId);
    if (!project) return;
    downloadProjectBundle(await createProjectBundle(captureProjectDocument(project.name)));
    setTransferMessage('Project archive exported.');
  });
  const importProject = (file: File) => transfer(async () => {
    const doc = await importProjectBundle(await file.text());
    if (!useProjectStore.getState().importDocument(doc)) throw new Error(useProjectStore.getState().lastError ?? 'Import failed.');
    setTransferMessage('Project imported.');
    onProjectOpen?.();
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? projects.filter((p) => p.name.toLowerCase().includes(q))
      : projects;
    return [...base].sort((a, b) =>
      sortBy === 'name'
        ? a.name.localeCompare(b.name)
        : b.updatedAt - a.updatedAt,
    );
  }, [projects, query, sortBy]);

  const commitNew = () => {
    create(newName.trim() || `Project ${projects.length + 1}`);
    if (!useProjectStore.getState().lastError) {
      setNaming(false);
      setNewName('');
      onProjectOpen?.();
    }
  };

  const commitRename = (id: string) => {
    if (editName.trim()) rename(id, editName.trim());
    setEditingId(null);
    setEditName('');
  };

  return (
    <section className="pj">
      <div className="pj-inner">
        <header className="pj-head">
          <div className="pj-head-titles">
            <h1 className="pj-title">Projects</h1>
            <p className="pj-sub">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'} saved in this browser · autosaved as you work
              {query.trim() ? ` · ${filtered.length} shown` : ''}
            </p>
          </div>

          <div className="pj-tools">
            <button type="button" className="btn" disabled={!activeId || transferring} onClick={() => void exportProject()}>Export project</button>
            <label className="btn" style={{ cursor: 'pointer' }}>
              Import project
              <input type="file" accept=".grey0,.json" disabled={transferring} style={{ display: 'none' }} onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void importProject(file);
              }} />
            </label>
            <label className="pj-search-wrap">
              <Search size={13} className="pj-search-icon" />
              <input
                type="search"
                className="field pj-search"
                placeholder="Search projects"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>

            {projects.length >= 2 && (
              <div className="segmented pj-sort" role="group" aria-label="Sort projects">
                <button
                  type="button"
                  className={`seg ${sortBy === 'recent' ? 'active' : ''}`}
                  onClick={() => setSortBy('recent')}
                >
                  Recent
                </button>
                <button
                  type="button"
                  className={`seg ${sortBy === 'name' ? 'active' : ''}`}
                  onClick={() => setSortBy('name')}
                >
                  Name
                </button>
              </div>
            )}

            {naming ? (
              <div className="pj-new-actions">
                <input
                  className="field pj-rename"
                  autoFocus
                  aria-label="New project name"
                  placeholder={`Project ${projects.length + 1}`}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitNew();
                    if (e.key === 'Escape') { setNaming(false); setNewName(''); }
                  }}
                />
                <button type="button" className="btn solid" onClick={commitNew}>Create</button>
                <button type="button" className="btn" onClick={() => { setNaming(false); setNewName(''); }}>Cancel</button>
              </div>
            ) : (
              <button type="button" className="btn solid pj-new-cta" onClick={() => setNaming(true)}>
                <Plus size={14} />
                <span>New project</span>
              </button>
            )}

            {onProjectOpen && (
              <button
                type="button"
                className="icon-btn pj-close-btn"
                onClick={onProjectOpen}
                title="Back to editor"
                aria-label="Back to editor"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </header>

        {transferMessage && <p role="status">{transferMessage}</p>}
        {recoveryId && <section className="pj-recovery" aria-label="Project recovery">
          <h2>Recovery snapshots</h2>
          {recoveries.length === 0 && <p>No snapshots available yet.</p>}
          {recoveries.map((entry) => <button key={entry.id} className="btn" disabled={transferring} onClick={() => void transfer(async () => {
            const doc = await readRecovery(entry);
            if (!useProjectStore.getState().importDocument({ ...doc, name: doc.name + ' (recovered)' })) throw new Error('Could not restore snapshot.');
            setRecoveryId(null);
            setTransferMessage('Recovery opened as a new project.');
            onProjectOpen?.();
          })}>{new Date(entry.createdAt).toLocaleString()} · Restore</button>)}
          <button className="btn" onClick={() => setRecoveryId(null)}>Close</button>
        </section>}

        {lastError && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 14px',
              marginBottom: 14,
              borderRadius: 10,
              border: '1px solid rgba(239, 68, 68, 0.35)',
              background: 'rgba(239, 68, 68, 0.12)',
              color: 'var(--fg)',
              fontSize: 12,
            }}
          >
            <span>{lastError}</span>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="btn solid"
                onClick={() => {
                  clearError();
                  try { create(`Project ${projects.length + 1}`); onProjectOpen?.(); } catch { /* handled by store */ }
                }}
              >
                Retry
              </button>
              <button type="button" className="btn" onClick={clearError} aria-label="Dismiss error">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {query.trim() && filtered.length === 0 ? (
          <div className="pj-empty">Nothing matches &ldquo;{query.trim()}&rdquo;.</div>
        ) : (
          <div className="pj-grid">
            {filtered.map((p) => {
              const isActive = p.id === activeId;
              const isEditing = editingId === p.id;
              const isConfirming = confirmId === p.id;

              return (
                <article key={p.id} className={`pj-card ${isActive ? 'active' : ''}`}>
                  <div className="pj-shot-wrap">
                    <button
                      type="button"
                      className="pj-shot"
                      onClick={() => {
                        open(p.id);
                        onProjectOpen?.();
                      }}
                      title={isActive ? 'Open in editor' : `Open ${p.name}`}
                    >
                      <ProjectPoster projectId={p.id} name={p.name} />
                      {isActive && <span className="pj-flag">OPEN</span>}
                    </button>

                    {!isEditing && !isConfirming && (
                      <div className="pj-actions">
                        <button
                          type="button"
                          className="pj-act"
                          title="Rename"
                          aria-label={`Rename ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(p.id);
                            setEditName(p.name);
                            setConfirmId(null);
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="pj-act"
                          title="Duplicate"
                          aria-label={`Duplicate ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicate(p.id);
                          }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="pj-act danger"
                          title="Delete"
                          aria-label={`Delete ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmId(p.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}

                    {isConfirming && (
                      <div className="pj-confirm">
                        <p className="pj-confirm-text">Delete &ldquo;{p.name}&rdquo;?</p>
                        <div className="pj-confirm-btns">
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setConfirmId(null)}
                          >
                            Keep
                          </button>
                          <button
                            type="button"
                            className="btn solid danger"
                            onClick={() => {
                              remove(p.id);
                              setConfirmId(null);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pj-foot">
                    {isEditing ? (
                      <input
                        className="field pj-rename"
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={() => commitRename(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(p.id);
                          if (e.key === 'Escape') {
                            setEditingId(null);
                            setEditName('');
                          }
                        }}
                      />
                    ) : (
                      <span className="pj-name" title={p.name}>{p.name}</span>
                    )}

                    <span className="pj-meta">
                      {isActive ? 'open now · ' : ''}edited {ago(p.updatedAt)}
                    </span>

                    <div className="pj-facts">
                      <span className="pj-fact">2D</span>
                      <span className="pj-fact">Autosaved</span>
                      <button className="btn" type="button" onClick={() => { setRecoveryId(p.id); setRecoveries(listRecovery(p.id)); }}>Recovery</button>
                    </div>
                  </div>
                </article>
              );
            })}

          </div>
        )}
      </div>
    </section>
  );
}
