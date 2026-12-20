'use client';

import { useMemo } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import CollapsibleSection from './CollapsibleSection';
import { ColorPickerTrigger } from './color-picker';

function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s.startsWith('#')) return null;
  s = s.slice(1);
  if (s.length === 3 && /^[0-9a-fA-F]{3}$/.test(s)) {
    s = s.split('').map((c) => c + c).join('');
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return `#${s.toLowerCase()}`;
  }
  return null;
}

export default function SceneColorsPanel() {
  const background = useSceneStore((s) => s.background);
  const tracks = useSceneStore((s) => s.tracks);
  const effects = useSceneStore((s) => s.effects);

  const colorEntries = useMemo(() => {
    const counts = new Map<string, number>();
    const bump = (raw: unknown) => {
      const hex = normalizeHex(raw);
      if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
    };

    if (background.source === 'color') {
      bump(background.color);
      if (background.gradient) {
        bump(background.color2);
        for (const stop of background.gradientSpec?.stops ?? []) bump(stop.color);
      }
    }
    for (const tr of tracks) {
      if (tr.color) bump(tr.color.startsWith('#') ? tr.color : `#${tr.color}`);
      if (tr.kinetic?.sweepColor) bump(tr.kinetic.sweepColor.startsWith('#') ? tr.kinetic.sweepColor : `#${tr.kinetic.sweepColor}`);
      if (tr.values) {
        for (const v of Object.values(tr.values)) bump(v);
      }
    }
    for (const fx of effects) {
      for (const v of Object.values(fx.values ?? {})) bump(v);
    }

    return Array.from(counts.entries())
      .map(([hex, count]) => ({ hex, count }))
      .sort((a, b) => b.count - a.count);
  }, [background, tracks, effects]);

  const replaceColor = (fromHex: string, toHex: string) => {
    const target = fromHex.toLowerCase();
    const nextHex = toHex.toLowerCase();
    if (target === nextHex) return;

    useSceneStore.setState((s) => {
      const nextBg = { ...s.background };
      if (normalizeHex(nextBg.color) === target) nextBg.color = nextHex;
      if (normalizeHex(nextBg.color2) === target) nextBg.color2 = nextHex;
      if (nextBg.gradientSpec?.stops) {
        nextBg.gradientSpec = {
          ...nextBg.gradientSpec,
          stops: nextBg.gradientSpec.stops.map((st) =>
            normalizeHex(st.color) === target ? { ...st, color: nextHex } : st,
          ),
        };
      }

      const nextTracks = s.tracks.map((tr) => {
        let changed = false;
        let nextColor = tr.color;
        if (tr.color) {
          const h = normalizeHex(tr.color.startsWith('#') ? tr.color : `#${tr.color}`);
          if (h === target) {
            nextColor = tr.color.startsWith('#') ? nextHex : nextHex.slice(1);
            changed = true;
          }
        }
        let nextKinetic = tr.kinetic;
        if (tr.kinetic?.sweepColor) {
          const h = normalizeHex(tr.kinetic.sweepColor.startsWith('#') ? tr.kinetic.sweepColor : `#${tr.kinetic.sweepColor}`);
          if (h === target) {
            nextKinetic = { ...tr.kinetic, sweepColor: tr.kinetic.sweepColor.startsWith('#') ? nextHex : nextHex.slice(1) };
            changed = true;
          }
        }
        let nextValues = tr.values;
        if (tr.values) {
          for (const [k, v] of Object.entries(tr.values)) {
            if (normalizeHex(v) === target) {
              if (nextValues === tr.values) nextValues = { ...tr.values };
              nextValues[k] = nextHex;
              changed = true;
            }
          }
        }
        return changed ? { ...tr, color: nextColor, kinetic: nextKinetic, values: nextValues } : tr;
      });

      const activeTrack = nextTracks.find((t) => t.id === s.activeTrackId);

      const nextEffects = s.effects.map((fx) => {
        let nextVals = fx.values;
        for (const [k, v] of Object.entries(fx.values ?? {})) {
          if (normalizeHex(v) === target) {
            if (nextVals === fx.values) nextVals = { ...fx.values };
            nextVals[k] = nextHex;
          }
        }
        return nextVals === fx.values ? fx : { ...fx, values: nextVals };
      });

      return {
        background: nextBg,
        tracks: nextTracks,
        values: activeTrack ? activeTrack.values : s.values,
        effects: nextEffects,
      };
    });
  };

  if (colorEntries.length === 0) return null;

  return (
    <CollapsibleSection
      title="Selection Colors"
      badge={<span className="badge">{colorEntries.length}</span>}
      defaultOpen={false}
    >
      <div className="flex flex-col gap-1.5">
        {colorEntries.map(({ hex, count }) => (
          <div key={hex} className="ctl-row">
            <div className="color flex-1">
              <ColorPickerTrigger
                value={hex}
                onChangeSolid={(nextHex) => replaceColor(hex, nextHex)}
                title={`Replace ${hex} across scene`}
              />
              <span className="text-xs font-mono uppercase">{hex}</span>
            </div>
            <span className="text-[11px] opacity-60 tabular-nums">
              {count} {count === 1 ? 'use' : 'uses'}
            </span>
          </div>
        ))}
      </div>
    </CollapsibleSection>
  );
}
