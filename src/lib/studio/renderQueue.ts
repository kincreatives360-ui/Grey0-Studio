import { nextStudioId } from './defaults';
import type { StudioComposition } from './types';
import { resolveCompositionTimeline } from './shotSequencer';

export type StudioExportAspectId = '16:9' | '9:16' | '4:5' | '1:1';
export type StudioExportFormat = 'webm' | 'png-frame';
export type StudioExportScope = 'shot' | 'sequence';
export type RenderJobStatus = 'queued' | 'rendering' | 'done' | 'error';

export interface AspectPreset {
  id: StudioExportAspectId;
  label: string;
  width: number;
  height: number;
}

export const STUDIO_ASPECT_PRESETS: AspectPreset[] = [
  { id: '16:9', label: 'Landscape 16:9 (1920×1080)', width: 1920, height: 1080 },
  { id: '9:16', label: 'Vertical 9:16 (1080×1920)', width: 1080, height: 1920 },
  { id: '4:5', label: 'Portrait 4:5 (1080×1350)', width: 1080, height: 1350 },
  { id: '1:1', label: 'Square 1:1 (1080×1080)', width: 1080, height: 1080 },
];

export interface RenderQueueJob {
  id: string;
  label: string;
  aspect: StudioExportAspectId;
  width: number;
  height: number;
  fps: number;
  format: StudioExportFormat;
  scope: StudioExportScope;
  posterFrame?: number;
  shotId?: string;
  status: RenderJobStatus;
  progress: number; // 0..1
  outputUrl?: string;
  fileName?: string;
  error?: string;
}

export function getAspectPreset(id: StudioExportAspectId): AspectPreset {
  return STUDIO_ASPECT_PRESETS.find((p) => p.id === id) ?? STUDIO_ASPECT_PRESETS[2];
}

/** Clamp a playhead to the selected export scope without wrapping at its end. */
export function posterFrameIndex(comp: StudioComposition, scope: StudioExportScope, frame: number, shotId?: string): number {
  const shot = comp.shots.find((s) => s.id === shotId) ?? comp.shots.find((s) => s.id === comp.activeShotId) ?? comp.shots[0];
  const count = scope === 'sequence' ? resolveCompositionTimeline(comp).totalFrames
    : Math.max(1, Math.round((shot?.durationSec ?? 1) * Math.max(1, comp.fps)));
  return Math.max(0, Math.min(count - 1, Number.isFinite(frame) ? Math.round(frame) : 0));
}

export function createBatchRenderJobs(
  baseName: string,
  aspects: StudioExportAspectId[],
  format: StudioExportFormat,
  scope: StudioExportScope,
  fps = 30,
): RenderQueueJob[] {
  const safeBase = (baseName || 'grey0-render')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'grey0-render';

  return aspects.map((aspect) => {
    const preset = getAspectPreset(aspect);
    const ext = format === 'png-frame' ? 'png' : 'webm';
    return {
      id: nextStudioId('job'),
      label: `${baseName} · ${aspect}`,
      aspect,
      width: preset.width,
      height: preset.height,
      fps,
      format,
      scope,
      status: 'queued',
      progress: 0,
      fileName: `${safeBase}-${aspect.replace(':', 'x')}.${ext}`,
    };
  });
}

export function revokeJobOutputs(jobs: RenderQueueJob[]): void {
  for (const job of jobs) {
    if (job.outputUrl && job.outputUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(job.outputUrl); } catch { /* noop */ }
    }
  }
}
