'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSceneStore } from '@/store/useSceneStore';
import { useStudioStore } from '@/store/useStudioStore';
import { findKeyframeAtFrame } from '@/lib/tracks';
import type { StudioKeyframeTarget } from './controls/types';

interface KeyframeToggleBtnProps {
  trackId?: string;
  property: string;
  currentValue?: any;
  studioTarget?: StudioKeyframeTarget;
  className?: string;
  size?: number;
  title?: string;
}

export default function KeyframeToggleBtn({
  trackId,
  property,
  currentValue,
  studioTarget,
  className = '',
  size = 12,
  title: customTitle,
}: KeyframeToggleBtnProps) {
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const targetTrackId = trackId ?? activeTrackId;
  const frame = useSceneStore((s) => s.frame);
  const tracks = useSceneStore((s) => s.tracks);
  const addKeyframe = useSceneStore((s) => s.addKeyframe);
  const removeKeyframe = useSceneStore((s) => s.removeKeyframe);
  const setFrame = useSceneStore((s) => s.setFrame);
  const setPlaying = useSceneStore((s) => s.setPlaying);

  const studioComp = useStudioStore((s) => (studioTarget ? s.composition : null));
  const setLayerKeyframe = useStudioStore((s) => s.setLayerKeyframe);
  const removeLayerKeyframe = useStudioStore((s) => s.removeLayerKeyframe);
  const setShotCameraKeyframe = useStudioStore((s) => s.setShotCameraKeyframe);
  const removeShotCameraKeyframe = useStudioStore((s) => s.removeShotCameraKeyframe);

  if (studioTarget && studioComp) {
    const shot = studioComp.shots.find((sh) => sh.id === studioComp.activeShotId) ?? studioComp.shots[0];
    const channel = studioTarget.kind === 'camera'
      ? (studioComp.shots.find((sh) => sh.id === studioTarget.id)?.cameraKeyframes?.[studioTarget.prop] ?? [])
      : (shot?.layers.find((l) => l.id === studioTarget.id)?.keyframes?.[studioTarget.prop] ?? []);
    const isAnimated = channel.length > 0;
    const existingKf = findKeyframeAtFrame(channel, frame, 0.5);
    const hasKeyframeAtCurrentFrame = !!existingKf;

    const handleStudioClick = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (hasKeyframeAtCurrentFrame && existingKf) {
        if (studioTarget.kind === 'camera') {
          removeShotCameraKeyframe(studioTarget.id, studioTarget.prop, existingKf.id);
        } else {
          removeLayerKeyframe(studioTarget.id, studioTarget.prop, existingKf.id);
        }
      } else {
        const val = Number.isFinite(Number(currentValue)) ? Number(currentValue) : 0;
        if (studioTarget.kind === 'camera') {
          setShotCameraKeyframe(studioTarget.id, studioTarget.prop, frame, val, 'easeInOut');
        } else {
          setLayerKeyframe(studioTarget.id, studioTarget.prop, frame, val, 'easeInOut');
        }
      }
    };

    const stTitle = customTitle ?? (hasKeyframeAtCurrentFrame
      ? `Remove keyframe at frame ${frame} (${studioTarget.prop})`
      : isAnimated
      ? `Add keyframe at frame ${frame} (${studioTarget.prop})`
      : `Enable keyframing for ${studioTarget.prop}`);
    const prevKf = isAnimated ? [...channel].reverse().find((k) => k.frame < frame - 0.5) : undefined;
    const nextKf = isAnimated ? channel.find((k) => k.frame > frame + 0.5) : undefined;

    return (
      <span className="kf-stepper-group inline-flex items-center gap-0.5">
        {isAnimated && (
          <button
            type="button"
            className="kf-step-mini"
            disabled={!prevKf}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (prevKf) { setPlaying(false); setFrame(prevKf.frame); }
            }}
            title={prevKf ? `Previous keyframe (F${prevKf.frame})` : 'No previous keyframe'}
            aria-label="Previous keyframe"
          >
            <ChevronLeft size={10} />
          </button>
        )}
        <button
          type="button"
          className={`kf-toggle-btn ${hasKeyframeAtCurrentFrame ? 'is-keyed' : isAnimated ? 'is-channel-animated' : 'is-idle'} ${className}`}
          onClick={handleStudioClick}
          title={stTitle}
          aria-label={stTitle}
        >
          <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className="kf-diamond-icon">
            {hasKeyframeAtCurrentFrame ? (
              <path d="M8 1.5L14.5 8L8 14.5L1.5 8L8 1.5Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            ) : isAnimated ? (
              <>
                <path d="M8 1.5L14.5 8L8 14.5L1.5 8L8 1.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                <circle cx="8" cy="8" r="2" fill="currentColor" />
              </>
            ) : (
              <path d="M8 2L14 8L8 14L2 8L8 2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
            )}
          </svg>
        </button>
        {isAnimated && (
          <button
            type="button"
            className="kf-step-mini"
            disabled={!nextKf}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (nextKf) { setPlaying(false); setFrame(nextKf.frame); }
            }}
            title={nextKf ? `Next keyframe (F${nextKf.frame})` : 'No next keyframe'}
            aria-label="Next keyframe"
          >
            <ChevronRight size={10} />
          </button>
        )}
      </span>
    );
  }

  const track = tracks.find((t) => t.id === targetTrackId);
  if (!track) return null;

  const keyframes = track.keyframes ?? {};
  const channel = keyframes[property] ?? [];
  const isAnimated = channel.length > 0;
  const existingKf = findKeyframeAtFrame(channel, frame, 0.5);
  const hasKeyframeAtCurrentFrame = !!existingKf;

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (hasKeyframeAtCurrentFrame && existingKf) {
      removeKeyframe(targetTrackId, property, existingKf.id);
    } else {
      let val = currentValue;
      if (val === undefined) {
        if (property === 'opacity') val = track.opacity ?? 1;
        else if (property === 'transform.x') val = track.transform?.x ?? 0;
        else if (property === 'transform.y') val = track.transform?.y ?? 0;
        else if (property === 'transform.scale') val = track.transform?.scale ?? 1;
        else if (property === 'transform.rotation') val = track.transform?.rotation ?? 0;
        else if (property === 'fontSize') val = track.fontSize ?? 48;
        else if (property === 'lineHeight') val = track.lineHeight ?? 1.15;
        else if (property === 'letterSpacing') val = track.letterSpacing ?? 0;
        else if (property === 'cornerRadius') val = track.cornerRadius ?? 0;
        else if (property === 'color') val = track.color ?? '#ffffff';
        else if (property.startsWith('values.')) {
          const k = property.replace('values.', '');
          val = track.values?.[k] ?? 0;
        } else {
          val = 0;
        }
      }
      addKeyframe(targetTrackId, property, frame, val, 'easeInOut');
    }
  };

  const title = customTitle ?? (hasKeyframeAtCurrentFrame
    ? `Remove keyframe at frame ${frame} (${property})`
    : isAnimated
    ? `Add keyframe at frame ${frame} (${property})`
    : `Enable keyframing for ${property}`);

  const prevKf = isAnimated ? [...channel].reverse().find((k) => k.frame < frame - 0.5) : undefined;
  const nextKf = isAnimated ? channel.find((k) => k.frame > frame + 0.5) : undefined;

  return (
    <span className="kf-stepper-group inline-flex items-center gap-0.5">
      {isAnimated && (
        <button
          type="button"
          className="kf-step-mini"
          disabled={!prevKf}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (prevKf) { setPlaying(false); setFrame(prevKf.frame); }
          }}
          title={prevKf ? `Previous keyframe (F${prevKf.frame})` : 'No previous keyframe'}
          aria-label="Previous keyframe"
        >
          <ChevronLeft size={10} />
        </button>
      )}
      <button
        type="button"
        className={`kf-toggle-btn ${hasKeyframeAtCurrentFrame ? 'is-keyed' : isAnimated ? 'is-channel-animated' : 'is-idle'} ${className}`}
        onClick={handleClick}
        title={title}
        aria-label={title}
      >
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className="kf-diamond-icon">
          {hasKeyframeAtCurrentFrame ? (
            <path
              d="M8 1.5L14.5 8L8 14.5L1.5 8L8 1.5Z"
              fill="currentColor"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          ) : isAnimated ? (
            <>
              <path
                d="M8 1.5L14.5 8L8 14.5L1.5 8L8 1.5Z"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
              <circle cx="8" cy="8" r="2" fill="currentColor" />
            </>
          ) : (
            <path
              d="M8 2L14 8L8 14L2 8L8 2Z"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </button>
      {isAnimated && (
        <button
          type="button"
          className="kf-step-mini"
          disabled={!nextKf}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (nextKf) { setPlaying(false); setFrame(nextKf.frame); }
          }}
          title={nextKf ? `Next keyframe (F${nextKf.frame})` : 'No next keyframe'}
          aria-label="Next keyframe"
        >
          <ChevronRight size={10} />
        </button>
      )}
    </span>
  );
}
