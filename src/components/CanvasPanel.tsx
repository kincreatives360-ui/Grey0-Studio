'use client';

import { useEffect, useState } from 'react';
import { useSceneStore, ASPECTS } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';
import { ControlRow, controlVisible } from './Controls';
import { swapBlobUrl } from '@/lib/blobUrl';
import CollapsibleSection from './CollapsibleSection';
import { ColorPickerTrigger } from './color-picker';
import { createGradientSpec } from '@/lib/gradient';
import { reactBitsEffectList } from '@/effects/reactbits';
import { getEffect, effectDefaults } from '@/effects';

const FPS_OPTIONS = [15, 25, 30, 60] as const;
const BG_SOURCES: { id: 'color' | 'image' | 'shader' | 'transparent'; label: string }[] = [
  { id: 'color', label: 'Color' },
  { id: 'image', label: 'Image' },
  { id: 'shader', label: 'Shader' },
  { id: 'transparent', label: 'Transparent' },
];

// Pixel input that commits on blur/Enter so half-typed values don't
// resize the canvas mid-keystroke.
export function DimInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (Number.isFinite(n) && n > 0) onCommit(Math.max(16, Math.min(8192, Math.round(n))));
    else setText(String(value));
  };
  return (
    <input
      className="field dim-field"
      type="number"
      min={16}
      max={8192}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}

// `is3DMode` drops Safe area and the Background/Logo/Audio collapsibles — 3D
// mode has its own BackgroundFill panel and no overlay concept.
export default function CanvasPanel({ is3DMode = false }: { is3DMode?: boolean } = {}) {
  const aspect = useSceneStore((s) => s.aspect);
  const activeTemplateId = useSceneStore((s) => s.activeTemplateId);
  const setAspect = useSceneStore((s) => s.setAspect);
  const customW = useSceneStore((s) => s.customW);
  const customH = useSceneStore((s) => s.customH);
  const setCustomDims = useSceneStore((s) => s.setCustomDims);
  const fps = useSceneStore((s) => s.fps);
  const setFps = useSceneStore((s) => s.setFps);
  const safeArea = useSceneStore((s) => s.safeArea);
  const toggleSafeArea = useSceneStore((s) => s.toggleSafeArea);
  const safeZoneMode = useSceneStore((s) => s.safeZoneMode);
  const setSafeZoneMode = useSceneStore((s) => s.setSafeZoneMode);
  const studioLighting = useSceneStore((s) => s.studioLighting);
  const setStudioLighting = useSceneStore((s) => s.setStudioLighting);
  const background = useSceneStore((s) => s.background);
  const setBackground = useSceneStore((s) => s.setBackground);
  const logo = useSceneStore((s) => s.logo);
  const setLogo = useSceneStore((s) => s.setLogo);
  const setAudioUrl = useSceneStore((s) => s.setAudioUrl);
  const audioVolume = useUIStore((s) => s.audioVolume);
  const audioMuted = useUIStore((s) => s.audioMuted);
  const setAudioVolume = useUIStore((s) => s.setAudioVolume);
  const setAudioMuted = useUIStore((s) => s.setAudioMuted);
  const audioUrl = useSceneStore((s) => s.audioUrl);
  const isStickerCanvas = activeTemplateId.startsWith('stickers-')
    || activeTemplateId.startsWith('poster-')
    || activeTemplateId.startsWith('spinner-')
    || activeTemplateId.startsWith('hinge-')
    || activeTemplateId.startsWith('fan-');

  return (
    <>
      <CollapsibleSection title="Canvas">
        <div className="ctl-row">
          <label className="ctl-label">Aspect</label>
          <div className="pills aspect-pills">
            {Object.keys(ASPECTS).map((a) => (
              <button key={a} className={`pill ${aspect === a ? 'active' : ''}`} onClick={() => setAspect(a)}>{a}</button>
            ))}
            <button className={`pill pill-span-2 ${aspect === 'custom' ? 'active' : ''}`} onClick={() => setCustomDims(customW, customH)}>Custom</button>
          </div>
        </div>

        {/* Social Format Presets */}
        <div className="ctl-row">
          <label className="ctl-label">Social</label>
          <div className="pills social-pills">
            <button
              className={`pill ${aspect === '9:16' ? 'active' : ''}`}
              onClick={() => { setAspect('9:16'); setSafeZoneMode('social'); }}
              title="TikTok, Instagram Reels, YouTube Shorts (1080×1920)"
            >
              9:16 Reels
            </button>
            <button
              className={`pill ${aspect === '1:1' ? 'active' : ''}`}
              onClick={() => setAspect('1:1')}
              title="Instagram Square Post (1080×1080)"
            >
              1:1 Post
            </button>
            <button
              className={`pill ${aspect === '4:5' ? 'active' : ''}`}
              onClick={() => setAspect('4:5')}
              title="Instagram Portrait Feed (1080×1350)"
            >
              4:5 Feed
            </button>
            <button
              className={`pill ${aspect === '16:9' ? 'active' : ''}`}
              onClick={() => setAspect('16:9')}
              title="YouTube Landscape (1920×1080)"
            >
              16:9 YT
            </button>
          </div>
        </div>

        {aspect === 'custom' && (
          <>
            <div className="ctl-row">
              <label className="ctl-label">Size px</label>
              <div className="dim-inputs">
                <DimInput value={customW} onCommit={(v) => setCustomDims(v, customH)} />
                <span className="dim-x">×</span>
                <DimInput value={customH} onCommit={(v) => setCustomDims(customW, v)} />
              </div>
            </div>
            <div className="ctl-hint">Preview scales to fit — the exact size applies on export.</div>
          </>
        )}

        <div className="ctl-row">
          <label className="ctl-label">FPS</label>
          <div className="pills pills-fit">
            {FPS_OPTIONS.map((f) => (
              <button
                key={f}
                type="button"
                className={`pill ${fps === f ? 'active' : ''}`}
                aria-pressed={fps === f}
                onClick={() => setFps(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {!is3DMode && (
          <>
            <div className="ctl-row">
              <label className="ctl-label">Safe area</label>
              <div className="segmented">
                <button className={`seg ${!safeArea ? 'active' : ''}`} onClick={() => safeArea && toggleSafeArea()}>Off</button>
                <button className={`seg ${safeArea ? 'active' : ''}`} onClick={() => !safeArea && toggleSafeArea()}>On</button>
              </div>
            </div>
            {safeArea && (
              <div className="ctl-row">
                <label className="ctl-label">Guide</label>
                <div className="pills pills-fit">
                  <button className={`pill ${safeZoneMode === 'social' ? 'active' : ''}`} onClick={() => setSafeZoneMode('social')}>Social UI</button>
                  <button className={`pill ${safeZoneMode === 'broadcast' ? 'active' : ''}`} onClick={() => setSafeZoneMode('broadcast')}>Broadcast</button>
                  <button className={`pill ${safeZoneMode === 'grid' ? 'active' : ''}`} onClick={() => setSafeZoneMode('grid')}>3×3 Grid</button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="ctl-row">
          <label className="ctl-label" title="Studio lighting presets & HDR environment reflections for card edges">Lighting</label>
          <div className="pills pills-fit">
            <button
              className={`pill ${studioLighting === 'softbox' ? 'active' : ''}`}
              onClick={() => setStudioLighting('softbox')}
              title="Studio Softbox: Clean studio lighting with balanced reflections"
            >
              Softbox
            </button>
            <button
              className={`pill ${studioLighting === 'twilight' ? 'active' : ''}`}
              onClick={() => setStudioLighting('twilight')}
              title="Neon Twilight: Cyan key light with vivid magenta rim reflections"
            >
              Twilight
            </button>
            <button
              className={`pill ${studioLighting === 'warm' ? 'active' : ''}`}
              onClick={() => setStudioLighting('warm')}
              title="Clean Warm: Golden daylight with soft skylight fill"
            >
              Warm
            </button>
          </div>
        </div>
      </CollapsibleSection>

      {!is3DMode && (
      <>
      <div className="hairline" />
      <CollapsibleSection title="Background" defaultOpen={isStickerCanvas || background.source === 'shader' || background.source === 'image'}>
          {isStickerCanvas && (
            <div className="ctl-hint">The template starts on white. Your background choice is kept when switching Spinner, Sticker or Poster presets.</div>
          )}
          <div className="ctl-row">
            <label className="ctl-label">Source</label>
            <div className="pills">
              {BG_SOURCES.map((src) => (
                <button key={src.id} className={`pill ${background.source === src.id ? 'active' : ''}`} onClick={() => setBackground({ source: src.id })}>{src.label}</button>
              ))}
            </div>
          </div>

          {background.source === 'color' && (
            <div className="ctl-row">
              <label className="ctl-label">Colour</label>
              <div className="ctl-input">
                <div className="color">
                  <ColorPickerTrigger
                    value={background.color || '#ffffff'}
                    gradient={
                      background.gradient
                        ? {
                            g: true,
                            c1: background.color || '#ffffff',
                            c2: background.color2 || '#1a1a1e',
                            ang: background.gradientSpec?.angle ?? 90,
                            shape: background.gradientSpec?.shape ?? 'linear',
                            noise: background.gradientSpec?.noise ?? 0,
                            stops: background.gradientSpec?.stops?.map((s) => ({
                              id: s.id,
                              color: s.color,
                              position: s.position,
                              opacity: s.opacity ?? 1,
                            })),
                          }
                        : null
                    }
                    allowGradient
                    noise={background.noise ?? 0}
                    title="Pick solid colour or gradient"
                    onChangeSolid={(hex) => setBackground({ color: hex, gradient: false })}
                    onChangeNoise={(noise) => setBackground({ noise, gradient: false })}
                    onChangeGradient={(grad) => {
                      const base = background.gradientSpec ?? createGradientSpec(grad.c1, grad.c2);
                      const nextStops = grad.stops && grad.stops.length >= 2
                        ? grad.stops.map((s) => ({ id: s.id, color: s.color, position: s.position, opacity: s.opacity ?? 1 }))
                        : [
                            { ...(base.stops[0] ?? { id: 'stop-0', position: 0, opacity: 1 }), color: grad.c1 },
                            { ...(base.stops[1] ?? { id: 'stop-1', position: 1, opacity: 1 }), color: grad.c2 },
                          ];
                      setBackground({
                        gradientSpec: {
                          ...base,
                          shape: grad.shape ?? base.shape,
                          noise: grad.noise ?? base.noise ?? 0,
                          angle: grad.ang,
                          stops: nextStops,
                        },
                      });
                    }}
                  />
                  {background.gradient ? (
                    <span className="field" style={{ display: 'flex', alignItems: 'center', fontSize: 11, color: 'var(--fg-muted)', textTransform: 'capitalize' }}>
                      {background.gradientSpec?.shape ?? 'linear'} · {background.gradientSpec?.stops?.length ?? 2} stops
                    </span>
                  ) : (
                    <input
                      className="field"
                      type="text"
                      value={background.color ?? ''}
                      placeholder="#ffffff"
                      onChange={(e) => setBackground({ color: e.target.value })}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {background.source === 'image' && (
            <>
              <div className="ctl-row">
                <label className="ctl-label">Image</label>
                <label className="upload">
                  <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setBackground({ imageUrl: swapBlobUrl(background.imageUrl, URL.createObjectURL(f)) }); e.target.value = ''; }} />
                  <span>{background.imageUrl ? 'Replace…' : 'Upload…'}</span>
                </label>
              </div>
              <div className="ctl-row">
                <label className="ctl-label">Fit Mode</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg ${(!background.imageFit || background.imageFit === 'fit' || background.imageFit === 'cover') ? 'active' : ''}`}
                    onClick={() => setBackground({ imageFit: 'fit' })}
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    className={`seg ${background.imageFit === 'fill' ? 'active' : ''}`}
                    onClick={() => setBackground({ imageFit: 'fill' })}
                  >
                    Fill
                  </button>
                  <button
                    type="button"
                    className={`seg ${background.imageFit === 'contain' ? 'active' : ''}`}
                    onClick={() => setBackground({ imageFit: 'contain' })}
                  >
                    Contain
                  </button>
                </div>
              </div>
              <ControlRow def={{ key: 'bgblur', label: 'Blur', type: 'slider', min: 0, max: 100, step: 1, default: 28 }} value={background.blur} onChange={(v) => setBackground({ blur: Number(v) })} />
            </>
          )}

          {background.source === 'shader' && (() => {
            const activeShaderId = background.shaderId || reactBitsEffectList[0]?.meta.id || 'rb-aurora';
            const shaderDef = getEffect(activeShaderId) ?? reactBitsEffectList[0];
            const shaderVals = { ...effectDefaults(shaderDef.meta.id), ...(background.shaderValues ?? {}) };
            return (
              <>
                <div className="ctl-row">
                  <label className="ctl-label">Shader</label>
                  <div className="ctl-input">
                    <select
                      className="field"
                      value={shaderDef.meta.id}
                      onChange={(e) => setBackground({ shaderId: e.target.value, shaderValues: effectDefaults(e.target.value) })}
                    >
                      {reactBitsEffectList.map((fx) => (
                        <option key={fx.meta.id} value={fx.meta.id}>{fx.meta.name.replace('RB · ', '')}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {shaderDef.controls
                  .filter((c) => c.key !== 'area' && c.key !== 'reach' && c.key !== 'blend' && c.key !== 'mix' && controlVisible(c, shaderVals, shaderDef.controls))
                  .map((c) => (
                    <ControlRow
                      key={c.key}
                      def={c}
                      value={shaderVals[c.key]}
                      noKeyframe
                      onChange={(val) => setBackground({
                        shaderId: shaderDef.meta.id,
                        shaderValues: { ...shaderVals, [c.key]: val },
                      })}
                    />
                  ))}
              </>
            );
          })()}

          {background.source === 'transparent' && (
            <div className="ctl-hint">Renders on a transparent canvas — ideal for video overlays, lower thirds, stickers, and compositing.</div>
          )}
      </CollapsibleSection>

      <div className="hairline" />
      <CollapsibleSection title="Logo" defaultOpen={Boolean(logo.url)}>
          <div className="ctl-row">
            <label className="ctl-label">Image</label>
            <div className="flex items-center gap-1.5 flex-1 justify-end">
              <label className="upload">
                <input
                  type="file"
                  accept="image/*,image/svg+xml,.svg,.png"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setLogo({ url: swapBlobUrl(logo.url, URL.createObjectURL(f)) });
                    e.target.value = '';
                  }}
                />
                <span>{logo.url ? 'Replace…' : 'Upload…'}</span>
              </label>
              {logo.url && (
                <button
                  type="button"
                  className="btn-icon"
                  title="Remove logo"
                  onClick={() => setLogo({ url: swapBlobUrl(logo.url, null) })}
                  style={{ width: 26, height: 26, padding: 0 }}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          <div className="ctl-row">
            <label className="ctl-label">Corner</label>
            <div className="pills">
              {(['tl', 'tr', 'bl', 'br'] as const).map((p) => (
                <button type="button" key={p} className={`pill ${logo.position === p ? 'active' : ''}`} onClick={() => setLogo({ position: p })}>{p.toUpperCase()}</button>
              ))}
            </div>
          </div>
          <div className="ctl-hint">Upload PNG or SVG. In 3D Tube templates, this also forms the refractive 3D glass crystal centerpiece.</div>
      </CollapsibleSection>

      <div className="hairline" />
      <CollapsibleSection title="Audio" defaultOpen={Boolean(audioUrl)}>
          <div className="ctl-row">
            <label className="ctl-label">Track</label>
            <div className="flex items-center gap-1.5 flex-1 justify-end">
              <label className="upload">
                <input type="file" accept="audio/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setAudioUrl(swapBlobUrl(audioUrl, URL.createObjectURL(f))); e.target.value = ''; }} />
                <span>{audioUrl ? 'Replace…' : 'Upload…'}</span>
              </label>
              {audioUrl && (
                <button
                  type="button"
                  className="pill text-xs px-2.5 py-1 text-[#ff6b6b] hover:bg-[#ff6b6b]/10 transition"
                  onClick={() => setAudioUrl(swapBlobUrl(audioUrl, null))}
                  title="Remove audio track"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          {audioUrl && (
            <>
              <ControlRow
                def={{ key: '_audVol', label: 'Volume', type: 'slider', min: 0, max: 100, step: 1, default: 100, unit: '%', noKeyframe: true }}
                value={Math.round(audioVolume * 100)}
                onChange={(v) => setAudioVolume(Number(v) / 100)}
              />
              <div className="ctl-row">
                <label className="ctl-label">Mute</label>
                <div className="segmented">
                  <button type="button" className={`seg ${!audioMuted ? 'active' : ''}`} onClick={() => setAudioMuted(false)}>Off</button>
                  <button type="button" className={`seg ${audioMuted ? 'active' : ''}`} onClick={() => setAudioMuted(true)}>Muted</button>
                </div>
              </div>
              <div className="ctl-hint">Synced with timeline &amp; export</div>
            </>
          )}
      </CollapsibleSection>
      </>
      )}
    </>
  );
}
