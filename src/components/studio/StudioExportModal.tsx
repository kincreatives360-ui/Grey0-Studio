'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Film, FolderArchive, Play, Trash2, Upload, X } from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';
import { posterFrameIndex } from '@/lib/studio/renderQueue';
import { useProjectStore } from '@/store/useProjectStore';
import { captureProjectDocument, createProjectBundle, downloadProjectBundle, importProjectBundle } from '@/lib/projectDocuments';
import {
  STUDIO_ASPECT_PRESETS,
  createBatchRenderJobs,
  hydrateArchiveExtras,
  parseGrey0Archive,
  resolveCompositionFrame,
  resolveCompositionTimeline,
  revokeJobOutputs,
  type RenderQueueJob,
  type StudioExportAspectId,
  type StudioExportFormat,
  type StudioExportScope,
} from '@/lib/studio';
import { Grey0StudioAdapter } from '@/engine/Grey0StageAdapter';
import { generateGrey0EmbedSnippet, serializeGrey0Recipe } from '@/engine/export/playerBundle';
import { encodeWebmWebCodecs } from '@/lib/webmExport';
import { supportsWebCodecs } from '@/lib/webcodecsExport';
import AppDropdown from '@/components/AppDropdown';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface StudioExportModalProps {
  onClose: () => void;
}

export default function StudioExportModal({ onClose }: StudioExportModalProps) {
  const composition = useStudioStore((s) => s.composition);
  const loadComposition = useStudioStore((s) => s.loadComposition);
  const assets = useSceneStore((s) => s.assets);
  const sceneFps = useSceneStore((s) => s.fps);
  const background = useSceneStore((s) => s.background);
  const effects = useSceneStore((s) => s.effects);
  const audioUrl = useSceneStore((s) => s.audioUrl);
  const bgColor = background.color || '#0c0c0f';

  const [selectedAspects, setSelectedAspects] = useState<StudioExportAspectId[]>(['4:5', '9:16']);
  const [format, setFormat] = useState<StudioExportFormat>('webm');
  const [scope, setScope] = useState<StudioExportScope>('sequence');
  const [renderPass, setRenderPass] = useState<'beauty' | 'alpha' | 'depth' | 'transparent'>('beauty');
  const [jobs, setJobs] = useState<RenderQueueJob[]>([]);
  const [running, setRunning] = useState(false);
  const [archiveMsg, setArchiveMsg] = useState<string | null>(null);

  const jobsRef = useRef<RenderQueueJob[]>([]);
  jobsRef.current = jobs;
  const cancelledRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, { onEscape: onClose });

  useEffect(() => {
    mountedRef.current = true;
    cancelledRef.current = false;
    return () => {
      mountedRef.current = false;
      cancelledRef.current = true;
      abortRef.current?.abort();
      revokeJobOutputs(jobsRef.current);
    };
  }, []);

  const toggleAspect = (id: StudioExportAspectId) => {
    setSelectedAspects((prev) =>
      prev.includes(id)
        ? prev.length > 1 ? prev.filter((a) => a !== id) : prev
        : [...prev, id],
    );
  };

  const enqueueBatch = () => {
    const next = createBatchRenderJobs(
      composition.name || 'Grey0 Studio',
      selectedAspects,
      format,
      scope,
      sceneFps || composition.fps || 30,
    );
    const frame = posterFrameIndex(composition, scope, useSceneStore.getState().frame, composition.activeShotId);
    setJobs((prev) => [...prev, ...next.map((job) => ({
      ...job, shotId: composition.activeShotId, ...(format === 'png-frame' ? { posterFrame: frame } : {}),
    }))]);
  };

  const updateJob = (jobId: string, patch: Partial<RenderQueueJob>) => {
    if (!mountedRef.current) {
      if (patch.outputUrl) {
        try { URL.revokeObjectURL(patch.outputUrl); } catch {}
      }
      return;
    }
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...patch } : j)));
  };

  const runQueue = async () => {
    if (running) return;
    const pending = jobsRef.current.filter((j) => j.status === 'queued');
    if (pending.length === 0) return;
    cancelledRef.current = false;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);

    const assetRefs = assets.map((a) => ({ id: a.id, name: a.name, url: a.url, visible: a.visible }));
    const useDeterministicWebCodecs = supportsWebCodecs();

    for (const job of pending) {
      if (cancelledRef.current) break;
      const activeShot = composition.shots.find((s) => s.id === job.shotId) ??
        composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
      updateJob(job.id, { status: 'rendering', progress: 0, error: undefined });
      const canvas = document.createElement('canvas');
      canvas.width = job.width;
      canvas.height = job.height;
      const renderer = new Grey0StudioAdapter();
      let stream: MediaStream | null = null;
      let recorder: MediaRecorder | null = null;

      try {
        renderer.init(canvas, job.width, job.height);
        renderer.renderPass = renderPass === 'alpha' || renderPass === 'depth' ? renderPass : 'beauty';
        const passBg = renderPass === 'transparent' ? { ...background, source: 'transparent' as const } : background;
        const scaledComp = { ...composition, width: job.width, height: job.height };

        const renderJobFrame = (f: number) => {
          if (job.scope === 'sequence') {
            const res = resolveCompositionFrame(scaledComp, f);
            if (res.kind === 'morph') {
              renderer.renderMorph(
                scaledComp,
                res.fromShot,
                res.toShot,
                res.bridge,
                res.progress,
                res.fromFrame,
                res.toFrame,
                assetRefs,
                'active',
                bgColor,
                effects,
                passBg,
              );
            } else {
              renderer.render(scaledComp, res.shot, res.localFrame, assetRefs, 'active', bgColor, effects, passBg);
            }
          } else if (activeShot) {
            renderer.render(scaledComp, activeShot, f, assetRefs, 'active', bgColor, effects, passBg);
          }
        };

        if (job.format === 'png-frame') {
          renderJobFrame(posterFrameIndex(scaledComp, job.scope, job.posterFrame ?? 0, job.shotId));
          const blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG capture failed'))), 'image/png'),
          );
          if (cancelledRef.current || !mountedRef.current) break;
          const url = URL.createObjectURL(blob);
          updateJob(job.id, { status: 'done', progress: 1, outputUrl: url });
        } else if (useDeterministicWebCodecs) {
          const tl = resolveCompositionTimeline(scaledComp);
          const totalFrames =
            job.scope === 'sequence'
              ? Math.max(1, tl.totalFrames)
              : Math.max(1, Math.round((activeShot?.durationSec ?? 4) * job.fps));
          const blob = await encodeWebmWebCodecs({
            width: job.width,
            height: job.height,
            fps: job.fps,
            totalFrames,
            renderFrame: async (f) => {
              renderJobFrame(f);
              return canvas;
            },
            onProgress: (done) => {
              if (done % 4 === 0 || done === totalFrames) {
                updateJob(job.id, { progress: done / totalFrames });
              }
            },
            audioUrl,
            signal: controller.signal,
          });
          if (cancelledRef.current || !mountedRef.current) break;
          const url = URL.createObjectURL(blob);
          updateJob(job.id, { status: 'done', progress: 1, outputUrl: url });
        } else {
          if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
            throw new Error('MediaRecorder / captureStream is not supported in this browser.');
          }
          const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : MediaRecorder.isTypeSupported('video/webm')
              ? 'video/webm'
              : '';
          if (!mime) {
            throw new Error('WebM recording is not supported in this browser.');
          }
          const tl = resolveCompositionTimeline(scaledComp);
          const totalFrames =
            job.scope === 'sequence'
              ? Math.max(1, tl.totalFrames)
              : Math.max(1, Math.round((activeShot?.durationSec ?? 4) * job.fps));

          stream = canvas.captureStream(job.fps);
          recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
          const chunks: Blob[] = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunks.push(ev.data);
          };
          const finished = new Promise<Blob>((resolve, reject) => {
            recorder!.onstop = () => resolve(new Blob(chunks, { type: mime }));
            recorder!.onerror = () => reject(new Error('MediaRecorder failed during export.'));
          });

          recorder.start();
          const frameMs = Math.max(8, Math.round(1000 / job.fps));
          for (let f = 0; f < totalFrames; f++) {
            if (cancelledRef.current) break;
            renderJobFrame(f);
            if (f % 4 === 0 || f === totalFrames - 1) {
              updateJob(job.id, { progress: (f + 1) / totalFrames });
            }
            await new Promise((r) => window.setTimeout(r, frameMs));
          }

          if (recorder.state !== 'inactive') recorder.stop();
          const blob = await finished;
          if (cancelledRef.current || !mountedRef.current) break;
          const url = URL.createObjectURL(blob);
          updateJob(job.id, { status: 'done', progress: 1, outputUrl: url });
        }
      } catch (err: any) {
        updateJob(job.id, { status: 'error', error: err?.message ?? 'Render failed' });
      } finally {
        if (recorder && recorder.state !== 'inactive') {
          try { recorder.stop(); } catch {}
        }
        if (stream) {
          stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        }
        renderer.destroy();
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    if (mountedRef.current) setRunning(false);
  };

  const handleImportArchive = async (file: File) => {
    try {
      const text = await file.text();
      if (JSON.parse(text)?.format === 'grey0-project') {
        const doc = await importProjectBundle(text);
        if (!useProjectStore.getState().importDocument(doc)) throw new Error('Could not import project.');
        setArchiveMsg('Project imported as a new project.');
        onClose();
        return;
      }
      const archive = parseGrey0Archive(text);
      hydrateArchiveExtras(archive);
      loadComposition(archive.composition);
      setArchiveMsg(`Loaded "${archive.composition.name}" (${archive.composition.shots.length} shots).`);
    } catch (err: any) {
      setArchiveMsg(err?.message ?? 'Failed to import .grey0 archive.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        tabIndex={-1}
        className="modal st-exp-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="st-exp-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <span id="st-exp-title">Studio Render Queue &amp; .grey0 Archive</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close export dialog">
            <X size={15} />
          </button>
        </div>

        <div className="st-exp-body">
          {/* Portable .grey0 Project Archive */}
          <div className="st-exp-card">
            <div className="st-exp-card-head">
              <FolderArchive size={13} />
              <span>Portable Project Archive (.grey0)</span>
            </div>
            <div className="st-exp-row">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const state = useProjectStore.getState();
                  const name = state.projects.find((p) => p.id === state.activeId)?.name ?? composition.name;
                  void createProjectBundle(captureProjectDocument(name)).then((bundle) => {
                    downloadProjectBundle(bundle);
                    if (mountedRef.current) setArchiveMsg('Exported .grey0 archive.');
                  }).catch((error: Error) => {
                    if (mountedRef.current) setArchiveMsg(error.message);
                  });
                }}
              >
                <Download size={13} /> Export .grey0
              </button>
              <label className="btn" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> Import .grey0
                <input
                  type="file"
                  accept=".grey0,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportArchive(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {archiveMsg && <div className="st-exp-note">{archiveMsg}</div>}
          </div>

          {/* Batch Multi-Aspect Render Queue */}
          <div className="st-exp-card">
            <div className="st-exp-card-head">
              <Film size={13} />
              <span>Batch Multi-Aspect Render Queue</span>
            </div>

            <div className="st-exp-aspects">
              {STUDIO_ASPECT_PRESETS.map((p) => {
                const active = selectedAspects.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={running}
                    className={`st-exp-aspect-btn ${active ? 'is-active' : ''}`}
                    onClick={() => toggleAspect(p.id)}
                  >
                    <strong>{p.id}</strong>
                    <span>{p.width}×{p.height}</span>
                  </button>
                );
              })}
            </div>

            <div className="st-exp-row">
              <div style={{ flex: 1 }}>
                <AppDropdown
                  ariaLabel="Export format"
                  disabled={running}
                  value={format}
                  options={[
                    { value: 'webm', label: 'WebM Video (VP9)' },
                    { value: 'png-frame', label: 'PNG Poster Frame' },
                  ]}
                  onChange={(v) => setFormat(v as StudioExportFormat)}
                />
              </div>
              <div style={{ flex: 1 }}>
                <AppDropdown
                  ariaLabel="Export scope"
                  disabled={running}
                  value={scope}
                  options={[
                    { value: 'sequence', label: 'Full Sequence + Morphs' },
                    { value: 'shot', label: 'Active Shot Only' },
                  ]}
                  onChange={(v) => setScope(v as StudioExportScope)}
                />
              </div>
              <div style={{ flex: 1 }}>
                <AppDropdown
                  ariaLabel="Render pass"
                  disabled={running}
                  value={renderPass}
                  options={[
                    { value: 'beauty', label: 'Beauty Pass' },
                    { value: 'transparent', label: 'Transparent BG' },
                    { value: 'alpha', label: 'Alpha Matte' },
                    { value: 'depth', label: 'Z-Depth Pass' },
                  ]}
                  onChange={(v) => setRenderPass(v as any)}
                />
              </div>
              <button type="button" className="btn" onClick={enqueueBatch} disabled={running}>
                + Queue ({selectedAspects.length})
              </button>
            </div>

            {format === 'png-frame' && <p className="st-exp-note">
              PNG captures the playhead frame when queued. Sequence includes morphs. Active Shot uses the frame within the selected shot.
            </p>}
            {jobs.length > 0 && (
              <div className="st-exp-queue">
                {jobs.map((job) => (
                  <div key={job.id} className="st-exp-job">
                    <div className="st-exp-job-info">
                      <span className="st-exp-job-name">{job.label}</span>
                      <span className="st-exp-job-meta">
                        {job.width}×{job.height} · {job.format} · {job.status}
                        {job.format === 'png-frame' && job.posterFrame !== undefined ? ` · Frame ${job.posterFrame}` : ''}
                        {job.status === 'rendering' ? ` (${Math.round(job.progress * 100)}%)` : ''}
                        {job.error ? ` — ${job.error}` : ''}
                      </span>
                    </div>
                    <div className="st-exp-job-acts">
                      {job.status === 'done' && job.outputUrl && (
                        <a className="btn primary" href={job.outputUrl} download={job.fileName}>
                          <Download size={12} /> Save
                        </a>
                      )}
                      {!running && (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Remove ${job.label}`}
                          onClick={() => {
                            revokeJobOutputs([job]);
                            setJobs((prev) => prev.filter((j) => j.id !== job.id));
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="st-cmat-foot">
          <button
            type="button"
            className="btn"
            disabled={running || jobs.length === 0}
            onClick={() => {
              revokeJobOutputs(jobs);
              setJobs([]);
            }}
          >
            Clear Queue
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const recipe = {
                version: 1 as const,
                kind: 'studio' as const,
                templateId: composition.id || 'grey0-studio',
                durationSec: resolveCompositionTimeline(composition).totalSec,
                width: composition.width,
                height: composition.height,
                interactive: { pointerTilt: true, dragOrbit: true, scrollScrub: true, clickUrls: true },
              };
              const blob = new Blob([serializeGrey0Recipe(recipe)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${composition.name || 'grey0-recipe'}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Recipe JSON
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const snippet = generateGrey0EmbedSnippet({
                version: 1,
                kind: 'studio',
                templateId: composition.id || 'grey0-studio',
                durationSec: resolveCompositionTimeline(composition).totalSec,
                width: composition.width,
                height: composition.height,
                interactive: { pointerTilt: true, dragOrbit: true, scrollScrub: true, clickUrls: true },
              });
              void navigator.clipboard?.writeText(snippet);
            }}
          >
            Copy Embed
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={running || !jobs.some((j) => j.status === 'queued')}
            onClick={() => void runQueue()}
          >
            <Play size={12} /> {running ? 'Rendering…' : 'Start Render Queue'}
          </button>
        </div>
      </div>
    </div>
  );
}
