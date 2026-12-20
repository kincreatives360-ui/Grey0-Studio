'use client';

import { useEffect, useRef, useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { getRendererInstance } from '@/lib/rendererInstance';
import { supportsWebCodecs, encodeMp4WebCodecs, encodeMovWebCodecs } from '@/lib/webcodecsExport';
import { encodeGifInBrowser, gifEffectiveFps } from '@/lib/gifExport';
import { encodeWebmWebCodecs } from '@/lib/webmExport';
import { countDemoSlotsInUse } from '@/lib/demoUsage';
import { BackIcon, ExportIcon, PauseIcon, PlayIcon } from '@/components/EditorIcons';
import {
  formatExportTime as formatTime,
  RES_LABEL,
  RES_MAX,
  saveOutputsToDirectory,
  targetFor,
  type ExportRes as Res,
  type OutputFile,
} from '@/lib/exportSave';
import { MOBILE_QUERY } from '@/lib/viewport';

type Fmt = 'mp4' | 'webm' | 'mov' | 'png' | 'gif';
type Phase = 'idle' | 'preparing' | 'capturing' | 'encoding' | 'done' | 'error';
type FpsOption = 24 | 30 | 60;
type LoopOption = 1 | 2 | 3 | 5 | 10;

export default function ExportDialog({ onClose }: { onClose: () => void }) {
  const store = useSceneStore;
  const aspect = useSceneStore((s) => s.aspect);
  const width = useSceneStore((s) => s.width);
  const height = useSceneStore((s) => s.height);
  const customW = useSceneStore((s) => s.customW);
  const customH = useSceneStore((s) => s.customH);
  const frame = useSceneStore((s) => s.frame);
  const fps = useSceneStore((s) => s.fps);
  const duration = useSceneStore((s) => s.duration);
  const audioUrl = useSceneStore((s) => s.audioUrl);
  const playing = useSceneStore((s) => s.playing);
  const setPlaying = useSceneStore((s) => s.setPlaying);
  const demoSlots = useSceneStore(countDemoSlotsInUse);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [exportTab, setExportTab] = useState<'video' | 'image'>('video');
  const [imgFmt, setImgFmt] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [imgScale, setImgScale] = useState<1 | 2 | 3>(1);
  const [imgAlpha, setImgAlpha] = useState(false);
  const [format, setFormat] = useState<Fmt>('mp4');
  const [movCodec, setMovCodec] = useState<'prores' | 'hevc' | 'avc'>('prores');
  const [keepAlpha, setKeepAlpha] = useState(false);
  const [res, setRes] = useState<Res>('1080p');
  const [targetFps, setTargetFps] = useState<FpsOption>(30);
  const [loops, setLoops] = useState<LoopOption>(1);
  const [phase, setPhase] = useState<Phase>('idle');
  const [captured, setCaptured] = useState(0);
  const [total, setTotal] = useState(0);
  const [outputs, setOutputs] = useState<OutputFile[]>([]);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedTo, setSavedTo] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState('');
  const [confirmDemo, setConfirmDemo] = useState(false);

  // Computed summary values for display
  const totalDuration = duration * loops;
  const totalFrames = Math.max(1, Math.round(totalDuration * targetFps));
  const targetRes = targetFor(res, { width, height, customW, customH, aspect });
  // Probed after mount: WebCodecs is absent during SSR, and branching the first
  // render on it would desync hydration.
  const [hasWebCodecs, setHasWebCodecs] = useState(false);
  useEffect(() => { setHasWebCodecs(supportsWebCodecs()); }, []);

  const webCodecsRequired = format !== 'gif' && format !== 'png' && !hasWebCodecs;

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // The mobile export page mirrors the existing renderer instead of creating
  // a second Pixi/Three instance. Desktop hides this canvas completely.
  useEffect(() => {
    // same bound as MOBILE_QUERY in app/page.tsx — see the note there
    if (!window.matchMedia(MOBILE_QUERY).matches) return;
    let raf = 0;
    const draw = () => {
      if (phaseRef.current === 'done' || phaseRef.current === 'error') {
        raf = 0;
        return;
      }
      if (phaseRef.current === 'preparing' || phaseRef.current === 'capturing' || phaseRef.current === 'encoding') {
        raf = requestAnimationFrame(draw);
        return;
      }
      const target = previewCanvasRef.current;
      const source = getRendererInstance()?.extractCanvas();
      if (target && source && source.width > 0 && source.height > 0) {
        const scale = Math.min(1, 1200 / Math.max(source.width, source.height));
        const nextWidth = Math.max(1, Math.round(source.width * scale));
        const nextHeight = Math.max(1, Math.round(source.height * scale));
        if (target.width !== nextWidth || target.height !== nextHeight) {
          target.width = nextWidth;
          target.height = nextHeight;
        }
        target.getContext('2d')?.drawImage(source, 0, 0, nextWidth, nextHeight);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const outputsRef = useRef<OutputFile[]>(outputs);
  outputsRef.current = outputs;
  const abortRef = useRef<AbortController | null>(null);
  const visibilityAbortedRef = useRef(false);
  const [doneLabel, setDoneLabel] = useState('');
  const modalRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  const cancelExport = () => {
    abortRef.current?.abort();
  };

  // Focus trap for modal accessibility (opener capture/restore is mount-only;
  // document-level Tab handling keeps focus contained even if focus escapes).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const getModalFocusables = () => {
    const modal = modalRef.current;
    if (!modal) return [];
    return Array.from(
      modal.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
  };

  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;

    previousActiveElement.current = document.activeElement as HTMLElement;
    getModalFocusables()[0]?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const focusableElements = getModalFocusables();
        if (focusableElements.length === 0) {
          e.preventDefault();
          modal.focus();
          return;
        }
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === firstElement || !modal.contains(active)) {
            e.preventDefault();
            lastElement?.focus();
          }
        } else {
          if (active === lastElement || !modal.contains(active)) {
            e.preventDefault();
            firstElement?.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousActiveElement.current?.focus();
    };
  }, []);

  // Recover focus only if a phase transition removed or disabled the currently focused control.
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const active = document.activeElement as HTMLElement | null;
    const stillValid =
      active !== null &&
      modal.contains(active) &&
      !(active as HTMLButtonElement).disabled;
    if (!stillValid) {
      (getModalFocusables()[0] ?? modal).focus();
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'capturing') return;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        visibilityAbortedRef.current = true;
        abortRef.current?.abort();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [phase]);

  // Mount-only cleanup: abort any active export and revoke created blob URLs on unmount.
  // (Escape is already handled in the focus-trap effect above.)
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      outputsRef.current.forEach((p) => {
        if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    };
  }, []);

  // File System Access API — Chromium (Edge/Chrome) only. Lets the user pick a
  // destination folder; falls back to the download links when unavailable.
  const canPickDir = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  const saveToFolder = async () => {
    setSaveErr('');
    setSaving(true);
    try {
      const saved = await saveOutputsToDirectory(outputs);
      if (saved) setSavedTo(saved);
    } catch (e: any) {
      if (e?.name !== 'AbortError') setSaveErr(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const exportImageFrame = async () => {
    const renderer = getRendererInstance();
    if (!renderer) { setErr('Renderer not ready'); setPhase('error'); return; }
    const s = store.getState();
    s.setPlaying(false);
    const prevBg = s.background;
    const prevBgUserSet = s.background.userSet;
    const prevSelectedCardId = s.selectedCardId;
    const prevHoveredCardId = s.hoveredCardId;
    const wasSafeArea = s.safeArea;
    setPhase('capturing');
    setErr('');
    const useAlpha = imgAlpha && imgFmt !== 'jpeg';
    try {
      if (wasSafeArea) s.toggleSafeArea();
      if (prevSelectedCardId || prevHoveredCardId) {
        store.setState({ selectedCardId: null, hoveredCardId: null });
      }
      if (useAlpha && prevBg.source !== 'transparent') {
        s.setBackground({ source: 'transparent' });
      }
      (renderer as any).setExporting?.(true);
      renderer.setCaptureScale(imgScale);
      await renderer.seekVideos?.(s.frame);
      renderer.renderFrame(s.frame);
      const mime = imgFmt === 'png' ? 'image/png' : imgFmt === 'webp' ? 'image/webp' : 'image/jpeg';
      const canvas = renderer.extractCanvas();
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image capture failed'))), mime, 0.94);
      });
      const ext = imgFmt === 'jpeg' ? 'jpg' : imgFmt;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const file: OutputFile = {
        name: `grey0_frame_${s.frame}_${stamp}.${ext}`,
        url: URL.createObjectURL(blob),
        blob,
      };
      setOutputs((prev) => {
        prev.forEach((p) => { if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url); });
        return [file];
      });
      setDoneLabel(`Done — exported ${ext.toUpperCase()} frame.`);
      setPhase('done');
    } catch (e: any) {
      setErr(String(e?.message ?? e));
      setPhase('error');
    } finally {
      if (wasSafeArea && !store.getState().safeArea) {
        s.toggleSafeArea();
      }
      if (useAlpha && prevBg.source !== 'transparent') {
        store.setState((st) => ({
          background: { ...st.background, source: prevBg.source, userSet: prevBgUserSet },
        }));
      }
      if (prevSelectedCardId || prevHoveredCardId) {
        store.setState({ selectedCardId: prevSelectedCardId, hoveredCardId: prevHoveredCardId });
      }
      (renderer as any).setExporting?.(false);
      renderer.setCaptureScale(1);
      renderer.renderFrame(s.frame);
    }
  };

  const run = async () => {
    // Clean up previous blob URLs before creating new ones
    outputsRef.current.forEach((p) => {
      if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
    });
    setOutputs([]);
    outputsRef.current = [];

    setConfirmDemo(false);
    const s = store.getState();
    const renderer = getRendererInstance();
    if (!renderer) { setErr('Renderer not ready'); setPhase('error'); return; }

    const totalDurationSec = s.duration * loops;
    const totalExportFrames = Math.max(1, Math.round(totalDurationSec * targetFps));
    const target = targetFor(res, s);
    const wasPlaying = s.playing;
    s.setPlaying(false);
    setTotal(totalExportFrames);
    setPhase('capturing');
    setErr('');

    const wantsMp4 = format === 'mp4';
    const wantsMov = format === 'mov';
    const wantsGif = format === 'gif';
    const wantsWebm = format === 'webm';
    const wantsPng = format === 'png';
    const canEncodeInBrowser = wantsGif || wantsPng || supportsWebCodecs();

    const origFps = s.fps;
    const capturePass = async <T,>(encode: () => Promise<T>, useAlpha = false): Promise<T> => {
      const origFrame = s.frame;
      const prevBgSource = s.background.source;
      const prevBgUserSet = s.background.userSet;
      const prevSelectedCardId = s.selectedCardId;
      const prevHoveredCardId = s.hoveredCardId;
      const wasSafeArea = s.safeArea;
      setCaptured(0);
      setPhase('preparing');
      try {
        if (wasSafeArea) s.toggleSafeArea();
        if (prevSelectedCardId || prevHoveredCardId) {
          store.setState({ selectedCardId: null, hoveredCardId: null });
        }
        if (useAlpha && prevBgSource !== 'transparent') {
          s.setBackground({ source: 'transparent' });
        }
        (renderer as any).setExporting?.(true);
        await renderer.beginVideoExport?.();
        setPhase('capturing');
        renderer.setCaptureScale(target.k);
        return await encode();
      } finally {
        if (wasSafeArea && !store.getState().safeArea) {
          s.toggleSafeArea();
        }
        if (useAlpha && prevBgSource !== 'transparent') {
          store.setState((st) => ({
            background: { ...st.background, source: prevBgSource, userSet: prevBgUserSet },
          }));
        }
        if (prevSelectedCardId || prevHoveredCardId) {
          store.setState({ selectedCardId: prevSelectedCardId, hoveredCardId: prevHoveredCardId });
        }
        s.setFrame(origFrame);
        (renderer as any).setExporting?.(false);
        renderer.endVideoExport?.();
        renderer.setCaptureScale(1);
        renderer.resumeVideos?.();
        if (!wasPlaying) renderer.pauseVideos?.();
      }
    };

    const drawFrame = async (f: number) => {
      const loopFrames = Math.max(1, Math.round(s.duration * targetFps));
      const baseFrame = ((f % loopFrames) / Math.max(1, targetFps)) * origFps;
      await renderer.seekVideos?.(baseFrame);
      renderer.renderFrame(baseFrame);
      return renderer.extractCanvas();
    };

    if (canEncodeInBrowser) {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;
      // Track all blob URLs created during this run for guaranteed cleanup on error/cancel
      const createdBlobUrls: string[] = [];
      let succeeded = false;
      const revokeCreatedBlobs = () => {
        createdBlobUrls.forEach((url) => URL.revokeObjectURL(url));
        createdBlobUrls.length = 0;
      };
      try {
        const stamp = Date.now().toString(36);
        const files: OutputFile[] = [];
        const pushFile = (name: string, blob: Blob) => {
          const url = URL.createObjectURL(blob);
          createdBlobUrls.push(url);
          files.push({ name, url, blob });
        };
        if (wantsWebm) {
          const blob = await capturePass(() => encodeWebmWebCodecs({
            width: target.width,
            height: target.height,
            fps: targetFps,
            totalFrames: totalExportFrames,
            renderFrame: drawFrame,
            onProgress: setCaptured,
            audioUrl: s.audioUrl,
            signal,
          }));
          pushFile(`grey0_${stamp}.webm`, blob);
        }
        if (wantsMp4) {
          try {
            const blob = await capturePass(() => encodeMp4WebCodecs({
              width: target.width,
              height: target.height,
              fps: targetFps,
              totalFrames: totalExportFrames,
              renderFrame: drawFrame,
              onProgress: setCaptured,
              audioUrl: s.audioUrl,
              signal,
            }), keepAlpha);
            pushFile(`grey0_${stamp}.mp4`, blob);
            setDoneLabel('Done — encoded in-browser (WebCodecs H.264 MP4).');
          } catch (mp4Err: any) {
            if (mp4Err?.name === 'AbortError' || signal.aborted) throw mp4Err;
            console.warn('MP4 encoding unavailable, falling back to WebM (VP9):', mp4Err);
            const blob = await capturePass(() => encodeWebmWebCodecs({
              width: target.width,
              height: target.height,
              fps: targetFps,
              totalFrames: totalExportFrames,
              renderFrame: drawFrame,
              onProgress: setCaptured,
              audioUrl: s.audioUrl,
              signal,
            }), keepAlpha);
            pushFile(`grey0_${stamp}.webm`, blob);
            setDoneLabel('Done — H.264 unavailable in this browser; exported as WebM (VP9).');
          }
        }
        if (wantsMov) {
          try {
            const movBlob = await capturePass(() => encodeMovWebCodecs({
              width: target.width,
              height: target.height,
              fps: targetFps,
              totalFrames: totalExportFrames,
              renderFrame: drawFrame,
              onProgress: setCaptured,
              audioUrl: s.audioUrl,
              codec: movCodec,
              transparent: keepAlpha,
              signal,
            }), keepAlpha);
            pushFile(`grey0_${stamp}.mov`, movBlob);
            setDoneLabel(`Done — encoded in-browser (QuickTime MOV ${movCodec.toUpperCase()}).`);
          } catch (movErr: any) {
            if (movErr?.name === 'AbortError' || signal.aborted) throw movErr;
            console.warn('MOV encoding unavailable, falling back to WebM (VP9):', movErr);
            const blob = await capturePass(() => encodeWebmWebCodecs({
              width: target.width,
              height: target.height,
              fps: targetFps,
              totalFrames: totalExportFrames,
              renderFrame: drawFrame,
              onProgress: setCaptured,
              audioUrl: s.audioUrl,
              signal,
            }), keepAlpha);
            pushFile(`grey0_${stamp}.webm`, blob);
            setDoneLabel('Done — QuickTime MOV unavailable in this browser; exported as WebM (VP9).');
          }
        }
        if (wantsGif) {
          const blob = await capturePass(() => encodeGifInBrowser({
            width: target.width,
            height: target.height,
            fps: targetFps,
            totalFrames: totalExportFrames,
            renderFrame: drawFrame,
            onProgress: setCaptured,
            signal,
          }));
          pushFile(`grey0_${stamp}.gif`, blob);
          setDoneLabel(`Done — encoded in-browser (GIF @ ${Math.round(gifEffectiveFps(targetFps))}fps effective).`);
        }
        if (wantsPng) {
          const JSZip = (await import('jszip')).default;
          const zip = new JSZip();
          await capturePass(async () => {
            const loopFrames = Math.max(1, Math.round(s.duration * targetFps));
            for (let f = 0; f < totalExportFrames; f++) {
              if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
              const baseFrame = f % loopFrames;
              await renderer.seekVideos?.(baseFrame);
              renderer.renderFrame(baseFrame);
              const canvas = renderer.extractCanvas();
              const pngBlob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Captured frame returned empty PNG data'))), 'image/png');
              });
              const num = String(f + 1).padStart(4, '0');
              zip.file(`frame_${num}.png`, pngBlob);
              setCaptured(f + 1);
              if (f % 5 === 0) await new Promise((r) => setTimeout(r, 0));
            }
          });
          setPhase('encoding');
          const blob = await zip.generateAsync({ type: 'blob' });
          pushFile(`grey0_sequence_${stamp}.zip`, blob);
          setDoneLabel(`Done — packaged ${totalExportFrames} PNG frames.`);
        }
        if (wantsWebm) {
          setDoneLabel('Done — encoded in-browser (WebCodecs VP9 WebM).');
        }
        succeeded = true;
        setOutputs((prev) => {
          prev.forEach((p) => { if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url); });
          return files;
        });
        setPhase('done');
        if (wasPlaying) s.setPlaying(true);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal.aborted) {
          const wasHidden = visibilityAbortedRef.current;
          visibilityAbortedRef.current = false;
          setPhase(wasHidden ? 'error' : 'idle');
          setErr(wasHidden ? 'Export paused/cancelled because the browser tab was backgrounded. Keep this tab active during export.' : '');
          if (wasPlaying) s.setPlaying(true);
          return;
        }
        console.error('In-browser export failed:', err);
        setErr(err?.message || 'Export failed during capture or encoding');
        setPhase('error');
        if (wasPlaying) s.setPlaying(true);
        return;
      } finally {
        if (!succeeded) revokeCreatedBlobs();
        if (abortRef.current === controller) abortRef.current = null;
      }
    }

    setErr(
      wantsWebm
        ? 'WebM requires browser WebCodecs support, which this browser did not provide. Try GIF or PNG sequence.'
        : 'In-browser video export (MP4, WebM, MOV) requires browser WebCodecs support. GIF and PNG sequence export work in any browser.',
    );
    setPhase('error');
    if (wasPlaying) s.setPlaying(true);
  };

  return (
    <div className="modal-backdrop export-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        className="modal export-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <button type="button" className="icon-btn export-mobile-back" onClick={onClose} aria-label="Back to editor"><BackIcon /></button>
          <span id="export-dialog-title">Export</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close export dialog">✕</button>
        </div>

        <div className="export-mobile-preview" aria-label="Export preview">
          <canvas ref={previewCanvasRef} />
        </div>

        <div className="export-mobile-transport">
          <button
            className="export-mobile-play"
            onClick={() => setPlaying(!playing)}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <span><b>{formatTime(frame / Math.max(1, fps))}</b> / {formatTime(duration)}</span>
        </div>

        <div className="modal-body export-modal-body">
          <div className="segmented" style={{ marginBottom: 4 }}>
            <button
              type="button"
              className={`seg ${exportTab === 'video' ? 'active' : ''}`}
              disabled={phase === 'preparing' || phase === 'capturing' || phase === 'encoding'}
              onClick={() => { cancelExport(); setExportTab('video'); setPhase('idle'); }}
            >
              Video / Sequence
            </button>
            <button
              type="button"
              className={`seg ${exportTab === 'image' ? 'active' : ''}`}
              disabled={phase === 'preparing' || phase === 'capturing' || phase === 'encoding'}
              onClick={() => { cancelExport(); setExportTab('image'); setPhase('idle'); }}
            >
              Image (Current Frame)
            </button>
          </div>

          {exportTab === 'image' ? (
            <>
              <div className="ctl-row">
                <label className="ctl-label">Format</label>
                <div className="ctl-input">
                  <div className="pills pills-fit">
                    {(['png', 'jpeg', 'webp'] as const).map((f) => (
                      <button type="button" key={f} className={`pill ${imgFmt === f ? 'active' : ''}`} onClick={() => setImgFmt(f)}>
                        {f === 'jpeg' ? 'JPG' : f.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <details className="export-more-options">
                <summary>More options</summary>
                <div className="ctl-row">
                  <label className="ctl-label">Scale</label>
                  <div className="ctl-input">
                    <div className="pills pills-fit">
                      {([1, 2, 3] as const).map((sc) => (
                        <button type="button" key={sc} className={`pill ${imgScale === sc ? 'active' : ''}`} onClick={() => setImgScale(sc)}>
                          {sc}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {imgFmt !== 'jpeg' && (
                  <div className="ctl-row">
                    <label className="ctl-label">Background</label>
                    <div className="ctl-input">
                      <div className="segmented">
                        <button type="button" className={`seg ${!imgAlpha ? 'active' : ''}`} onClick={() => setImgAlpha(false)}>Opaque</button>
                        <button type="button" className={`seg ${imgAlpha ? 'active' : ''}`} onClick={() => setImgAlpha(true)}>Transparent</button>
                      </div>
                    </div>
                  </div>
                )}
              </details>

              <div className="export-stats-panel">
                <div className="export-stat-row">
                  <span className="export-stat-label">Dimensions</span>
                  <span className="export-stat-value">{width * imgScale}×{height * imgScale}</span>
                </div>
                <div className="export-stat-row">
                  <span className="export-stat-label">Frame</span>
                  <span className="export-stat-value">F{frame}</span>
                </div>
              </div>

              {phase === 'idle' && (
                <button type="button" className="btn primary full export-primary-action" onClick={exportImageFrame}>
                  Export {imgFmt === 'jpeg' ? 'JPG' : imgFmt.toUpperCase()} ({imgScale}x)
                </button>
              )}
            </>
          ) : (
          <>
          <div className="ctl-row">
            <label className="ctl-label">
              <span className="export-label-desktop">Format</span>
              <span className="export-label-mobile">Output</span>
            </label>
            <div className="ctl-input">
              <div className="pills pills-fit">
                {(['mp4', 'gif', 'png'] as Fmt[]).map((f) => (
                  <button key={f} className={`pill ${format === f ? 'active' : ''}`} onClick={() => setFormat(f)}>
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
              <details className="export-format-options">
                <summary>{format === 'mov' || format === 'webm' ? format.toUpperCase() : 'Other formats'}</summary>
                <div className="pills pills-fit">
                  {(['webm', 'mov'] as Fmt[]).map((f) => (
                    <button key={f} type="button" className={`pill ${format === f ? 'active' : ''}`} onClick={() => setFormat(f)}>
                      {f.toUpperCase()}
                    </button>
                  ))}
                </div>
              </details>
            </div>
          </div>

          <details className="export-more-options">
            <summary>More options</summary>
          {format === 'mov' && (
            <>
              <div className="ctl-row">
                <label className="ctl-label">MOV Codec</label>
                <div className="ctl-input">
                  <div className="pills pills-fit">
                    <button className={`pill ${movCodec === 'prores' ? 'active' : ''}`} onClick={() => setMovCodec('prores')} title="Apple ProRes (Final Cut / Premiere / AE)">ProRes</button>
                    <button className={`pill ${movCodec === 'hevc' ? 'active' : ''}`} onClick={() => setMovCodec('hevc')} title="HEVC / H.265">HEVC</button>
                    <button className={`pill ${movCodec === 'avc' ? 'active' : ''}`} onClick={() => setMovCodec('avc')} title="H.264 AVC">H.264</button>
                  </div>
                </div>
              </div>
              <div className="ctl-row">
                <label className="ctl-label">Background</label>
                <div className="ctl-input">
                  <div className="segmented">
                    <button className={`seg ${!keepAlpha ? 'active' : ''}`} onClick={() => setKeepAlpha(false)}>Opaque</button>
                    <button className={`seg ${keepAlpha ? 'active' : ''}`} onClick={() => setKeepAlpha(true)} title="Preserve transparent background alpha channel">Transparent Alpha</button>
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="ctl-row">
            <label className="ctl-label">Resolution</label>
            <div className="ctl-input">
              <div className="pills pills-fit">
                {(Object.keys(RES_MAX) as Exclude<Res, 'exact'>[]).map((r) => (
                  <button key={r} className={`pill ${res === r ? 'active' : ''}`} onClick={() => setRes(r)}>{RES_LABEL[r]}</button>
                ))}
                {aspect === 'custom' && (
                  <button className={`pill ${res === 'exact' ? 'active' : ''}`} onClick={() => setRes('exact')} title={`Exact canvas size ${customW}×${customH}`}>
                    {customW}×{customH}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="ctl-row">
            <label className="ctl-label">Frame rate</label>
            <div className="ctl-input">
              <div className="pills pills-fit">
                {([24, 30, 60] as FpsOption[]).map((f) => (
                  <button key={f} className={`pill ${targetFps === f ? 'active' : ''}`} onClick={() => setTargetFps(f)}>
                    {f}fps
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="ctl-row">
            <label className="ctl-label">Loops</label>
            <div className="ctl-input">
              <div className="pills pills-fit">
                {([1, 2, 3, 5, 10] as LoopOption[]).map((l) => (
                  <button key={l} className={`pill ${loops === l ? 'active' : ''}`} onClick={() => setLoops(l)}>
                    {l}x
                  </button>
                ))}
              </div>
            </div>
          </div>
          </details>

          <div className="export-stats-panel">
            <div className="export-stat-row">
              <span className="export-stat-label">Resolution</span>
              <span className="export-stat-value">{targetRes.width}×{targetRes.height}</span>
            </div>
            <div className="export-stat-row">
              <span className="export-stat-label">Duration</span>
              <span className="export-stat-value">{totalDuration.toFixed(1)}s</span>
            </div>
            <div className="export-stat-row">
              <span className="export-stat-label">Frames</span>
              <span className="export-stat-value">{totalFrames}</span>
            </div>
          </div>

          {phase === 'idle' && !confirmDemo && !webCodecsRequired && (
            <button className="btn primary full export-primary-action" onClick={() => demoSlots > 0 ? setConfirmDemo(true) : run()}>
              Export {format.toUpperCase()}
            </button>
          )}

          {phase === 'idle' && webCodecsRequired && (
            <div className="export-error" role="alert">
              <span>{format.toUpperCase()} video export requires browser WebCodecs support.</span>
              <div className="ctl-hint" style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                Switch format to <strong>GIF</strong> or <strong>PNG</strong> for universal in-browser export, or use a browser with WebCodecs support (Chrome, Edge, Safari).
              </div>
            </div>
          )}

          {phase === 'idle' && confirmDemo && (
            <div className="export-demo-warning" role="alert">
              <strong>{demoSlots} demo {demoSlots === 1 ? 'slot is' : 'slots are'} still in use</strong>
              <p>Demo images will appear in the exported file unless you replace them in Media.</p>
              <div className="export-demo-actions">
                <button className="btn" onClick={() => setConfirmDemo(false)}>Cancel</button>
                <button className="btn primary" onClick={run}>Export anyway</button>
              </div>
            </div>
          )}
          </>
          )}

          {phase === 'preparing' && <div className="progress"><span>Preparing videos…</span></div>}

          {phase === 'capturing' && (
            <div className="progress">
              <div className="progress-bar"><div style={{ width: `${(captured / Math.max(1, total)) * 100}%` }} /></div>
              <div className="flex items-center justify-between gap-2">
                <span>Capturing frames {captured}/{total}</span>
                <button type="button" className="btn" onClick={cancelExport}>Cancel</button>
              </div>
            </div>
          )}

          {phase === 'encoding' && <div className="progress"><span>Packaging export…</span></div>}

          {phase === 'done' && (
            <div className="export-done">
              <p>{doneLabel || 'Done — export ready.'}</p>
              <ul>
                {outputs.map((f) => (
                  <li key={f.name}><a href={f.url} download={f.name}>{f.name}</a></li>
                ))}
              </ul>
              {canPickDir && (
                <>
                  <button className="btn primary full" onClick={saveToFolder} disabled={saving}>
                    {saving ? 'Saving…' : savedTo ? 'Save to another folder…' : 'Choose folder & save'}
                  </button>
                  {savedTo && <p className="ctl-hint">Saved to <code>{savedTo}</code>.</p>}
                  {saveErr && <div className="export-error">Save failed: {saveErr}</div>}
                </>
              )}
            </div>
          )}

          {phase === 'error' && (
            <div className="export-error">
              Export failed: {err}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
