'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Trash2, ChevronDown, Upload, Image as ImageIcon, Check } from 'lucide-react';
import { useSceneStore, type AssetItem } from '@/store/useSceneStore';
import { BLEND_MODE_GROUPS, type BlendMode } from '@/lib/tracks';
import { swapBlobUrl } from '@/lib/blobUrl';

export default function AdjustMediaPanel({ presentation = 'overlay' }: { presentation?: 'overlay' | 'inline' }) {
  const selectedCardId = useSceneStore((s) => s.selectedCardId);
  const setSelectedCardId = useSceneStore((s) => s.setSelectedCardId);
  const assets = useSceneStore((s) => s.assets);
  const tracks = useSceneStore((s) => s.tracks);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const updateAssetSettings = useSceneStore((s) => s.updateAssetSettings);
  const replaceAssetAt = useSceneStore((s) => s.replaceAssetAt);
  const removeAsset = useSceneStore((s) => s.removeAsset);
  const setCaptions = useSceneStore((s) => s.setCaptions);

  const [tab, setTab] = useState<'media' | 'layout'>('media');
  const [geometryOpen, setGeometryOpen] = useState(true);
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [isMediaLoading, setIsMediaLoading] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // If no card is selected, or if a text layer is selected, do not render panel
  if (!selectedCardId || selectedCardId.startsWith('text_')) {
    return null;
  }

  // 1. Direct asset match
  let selectedIndex = assets.findIndex((a) => a.id === selectedCardId);
  let slotIndex = -1;
  let trackId = activeTrackId;

  // 2. Parse slot pattern: slot_<trackId>_<slotIndex> or slot_<slotIndex>
  if (selectedIndex === -1) {
    const match = selectedCardId.match(/^slot_(?:(.*)_)?(\d+)$/);
    if (match) {
      if (match[1]) trackId = match[1];
      slotIndex = parseInt(match[2], 10);
      if (slotIndex >= 0 && slotIndex < assets.length && assets[slotIndex]?.id) {
        selectedIndex = slotIndex;
      }
    }
  } else {
    slotIndex = selectedIndex;
  }

  const existingAsset: AssetItem | undefined = selectedIndex !== -1 ? assets[selectedIndex] : undefined;

  const currentTrack = tracks.find((t) => t.id === trackId) || tracks.find((t) => t.id === activeTrackId) || tracks[0];
  const trackCount = currentTrack?.values?.count ? Number(currentTrack.values.count) : 6;
  const totalCards = Math.max(assets.length, trackCount, slotIndex + 1);

  const displayIndex = slotIndex >= 0 ? slotIndex : (selectedIndex >= 0 ? selectedIndex : 0);
  const displayName = existingAsset?.name || `Card ${displayIndex + 1}`;

  const asset: AssetItem = existingAsset ?? {
    id: selectedCardId || `slot_${trackId}_${displayIndex}`,
    name: displayName,
    url: '',
    kind: 'image',
    visible: true,
    origin: 'remote',
    cardRatio: 'auto',
    cornerRadius: 10,
    scale: 100,
    clip: true,
    blendMode: 'normal',
    opacity: 100,
  };

  const handlePrev = () => {
    if (totalCards <= 0) return;
    const curIdx = displayIndex;
    const prevIdx = (curIdx - 1 + totalCards) % totalCards;
    if (assets[prevIdx]?.id) {
      setSelectedCardId(assets[prevIdx].id);
    } else {
      setSelectedCardId(`slot_${trackId}_${prevIdx}`);
    }
  };

  const handleNext = () => {
    if (totalCards <= 0) return;
    const curIdx = displayIndex;
    const nextIdx = (curIdx + 1) % totalCards;
    if (assets[nextIdx]?.id) {
      setSelectedCardId(assets[nextIdx].id);
    } else {
      setSelectedCardId(`slot_${trackId}_${nextIdx}`);
    }
  };

  const handleUpdate = (patch: Partial<AssetItem>) => {
    if (Object.prototype.hasOwnProperty.call(patch, 'name')) setCaptions({ enabled: true });
    if (existingAsset) {
      updateAssetSettings(existingAsset.id, patch);
    } else {
      updateAssetSettings(selectedCardId, patch);
    }
  };

  const handleDelete = () => {
    if (existingAsset) {
      removeAsset(existingAsset.id);
    }
    setSelectedCardId(null);
  };

  const handleFilePicked = (file: File) => {
    const isVideo = file.type.startsWith('video/');
    const prevUrl = existingAsset?.url;
    const url = swapBlobUrl(prevUrl, URL.createObjectURL(file));
    const targetIdx = displayIndex;

    replaceAssetAt(targetIdx, {
      name: file.name.replace(/\.[^/.]+$/, ''),
      url,
      kind: isVideo ? 'video' : 'image',
      blob: file,
      origin: 'upload',
      cardRatio: asset.cardRatio,
      cornerRadius: asset.cornerRadius,
      scale: asset.scale,
      clip: asset.clip,
      blendMode: asset.blendMode,
      opacity: asset.opacity,
    });

    setTimeout(() => {
      const curAssets = useSceneStore.getState().assets;
      if (curAssets[targetIdx]) {
        setSelectedCardId(curAssets[targetIdx].id);
      }
    }, 50);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFilePicked(file);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  };

  const handleDragLeave = () => {
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
      handleFilePicked(file);
    }
  };

  const cardRatios = [
    { id: '1:1', label: '1:1', icon: '■' },
    { id: '9:16', label: '9:16', icon: '❚' },
    { id: '16:9', label: '16:9', icon: '▬' },
    { id: '4:5', label: '4:5', icon: '▮' },
    { id: '3:4', label: '3:4', icon: '▯' },
    { id: 'auto', label: 'Auto', icon: '◌' },
  ];

  const currentRatio = asset.cardRatio ?? 'auto';
  const currentCorner = asset.cornerRadius ?? 10;
  const currentScale = asset.scale ?? 100;
  const currentOffsetX = asset.offsetX ?? 0;
  const currentOffsetY = asset.offsetY ?? 0;
  const currentRotation = asset.rotation ?? 0;
  const currentClip = asset.clip ?? true;
  const currentBlend = asset.blendMode ?? 'normal';
  const currentOpacity = asset.opacity ?? 100;

  return (
    <div
      className={`adjust-media-container ${presentation === 'inline' ? 'adjust-media-inline' : ''}`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Hidden File Input for Image/Video Selection */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
      />

      {/* Top Tab Bar */}
      <div className="adjust-tab-bar">
        <button
          type="button"
          className={`adjust-tab-btn ${tab === 'media' ? 'active' : ''}`}
          onClick={() => setTab('media')}
        >
          Media
        </button>
        <button
          type="button"
          className={`adjust-tab-btn ${tab === 'layout' ? 'active' : ''}`}
          onClick={() => setTab('layout')}
        >
          Layout
        </button>
      </div>

      {/* Header */}
      <div className="adjust-header">
        <div className="adjust-header-info">
          <h3 className="adjust-title">Card Settings</h3>
          <span className="adjust-card-badge">
            {displayIndex + 1} of {totalCards}
          </span>
        </div>
        <button
          type="button"
          className="adjust-close-btn"
          onClick={() => setSelectedCardId(null)}
          title="Close dialog"
        >
          <X size={16} />
        </button>
      </div>

      <div className="adjust-content">
        {/* Media Preview Box & Quick Upload */}
        <div className="adjust-preview-wrapper">
          <div
            className={`adjust-preview-box ${isDraggingOver ? 'dragging-over' : ''} ${!asset.url ? 'is-placeholder' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            title={asset.url ? 'Click to replace media' : 'Click or drop media to upload'}
          >
            {isMediaLoading && (
              <div className="adjust-preview-loading">
                <div className="skeleton-spinner" />
              </div>
            )}
            {asset.url ? (
              <>
                {asset.kind === 'video' ? (
                  <video
                    src={asset.url}
                    className="adjust-preview-img"
                    autoPlay
                    loop
                    muted
                    playsInline
                    onLoadedData={() => setIsMediaLoading(false)}
                  />
                ) : (
                  <img
                    src={asset.url}
                    alt={asset.name}
                    className="adjust-preview-img"
                    onLoad={() => setIsMediaLoading(false)}
                    onError={() => setIsMediaLoading(false)}
                  />
                )}
                <div className="adjust-preview-hover-overlay">
                  <Upload size={16} />
                  <span>Replace</span>
                </div>
              </>
            ) : (
              <div className="adjust-preview-placeholder">
                <ImageIcon size={28} className="placeholder-icon" />
                <span className="placeholder-title">{displayName}</span>
                <span className="placeholder-subtitle">Click or drop image / video</span>
              </div>
            )}
          </div>

          {/* Navigation Arrows & Action */}
          <div className="adjust-nav-row">
            <button
              type="button"
              className="adjust-nav-btn"
              onClick={handlePrev}
              title="Previous card"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="btn btn-secondary adjust-upload-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} style={{ marginRight: 6 }} />
              {asset.url ? 'Replace Media' : 'Upload Media'}
            </button>
            <button
              type="button"
              className="adjust-nav-btn"
              onClick={handleNext}
              title="Next card"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {tab === 'media' ? (
          <>
            {/* Caption Section */}
            <div className="adjust-section">
              <div className="adjust-section-header">
                <span className="adjust-label">Caption / Label</span>
              </div>
              <input
                type="text"
                className="adjust-input"
                value={asset.name}
                onChange={(e) => handleUpdate({ name: e.target.value })}
                placeholder="Card caption..."
              />
            </div>

            <div className="adjust-divider" />

            {/* Effects Section */}
            <div className="adjust-section">
              <button
                type="button"
                className="adjust-section-header clickable"
                onClick={() => setEffectsOpen(!effectsOpen)}
              >
                <span className="adjust-section-title">Effects & Blending</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {currentBlend !== 'normal' && (
                    <span className="adjust-value-badge" style={{ textTransform: 'capitalize', fontSize: 10, padding: '2px 6px' }}>
                      {currentBlend}
                    </span>
                  )}
                  <ChevronDown size={14} className={`adjust-chevron ${effectsOpen ? 'open' : ''}`} />
                </div>
              </button>

              {effectsOpen && (
                <div className="adjust-group-content">
                  {/* Blend Mode */}
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Blend Mode</span>
                    <select
                      className="adjust-select"
                      value={currentBlend}
                      onChange={(e) => handleUpdate({ blendMode: e.target.value as BlendMode })}
                    >
                      {BLEND_MODE_GROUPS.map((g) => (
                        <optgroup key={g.group} label={g.group}>
                          {g.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  {/* Opacity */}
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Opacity</span>
                    <div className="adjust-slider-wrap">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={currentOpacity}
                        onChange={(e) => handleUpdate({ opacity: Number(e.target.value) })}
                        className="adjust-slider"
                      />
                      <span className="adjust-value-badge">{currentOpacity}%</span>
                    </div>
                  </div>

                  {/* Reset Effects Button if customized */}
                  {(currentBlend !== 'normal' || currentOpacity !== 100) && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                      <button
                        type="button"
                        className="link-btn"
                        style={{ fontSize: 11, color: '#38bdf8' }}
                        onClick={() => handleUpdate({ blendMode: 'normal', opacity: 100 })}
                      >
                        Reset effects
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Geometry Section */}
            <div className="adjust-section">
              <button
                type="button"
                className="adjust-section-header clickable"
                onClick={() => setGeometryOpen(!geometryOpen)}
              >
                <span className="adjust-section-title">Geometry & Scale</span>
                <ChevronDown size={14} className={`adjust-chevron ${geometryOpen ? 'open' : ''}`} />
              </button>

              {geometryOpen && (
                <div className="adjust-group-content">
                  {/* Card Ratio */}
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Card Ratio</span>
                    <div className="adjust-pill-group">
                      {cardRatios.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className={`adjust-pill-btn ${currentRatio === r.id ? 'active' : ''}`}
                          onClick={() => handleUpdate({ cardRatio: r.id })}
                          title={r.label}
                        >
                          <span className="adjust-pill-icon">{r.icon}</span>
                          <span style={{ fontSize: 10, marginLeft: 2 }}>{r.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Corner Radius */}
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Corner Radius</span>
                    <div className="adjust-slider-wrap">
                      <input
                        type="range"
                        min="0"
                        max="50"
                        value={currentCorner}
                        onChange={(e) => handleUpdate({ cornerRadius: Number(e.target.value) })}
                        className="adjust-slider"
                      />
                      <span className="adjust-value-badge">{currentCorner}%</span>
                    </div>
                  </div>

                  {/* Scale */}
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Scale</span>
                    <div className="adjust-slider-wrap">
                      <input
                        type="range"
                        min="20"
                        max="200"
                        value={currentScale}
                        onChange={(e) => handleUpdate({ scale: Number(e.target.value) })}
                        className="adjust-slider"
                      />
                      <span className="adjust-value-badge">{currentScale}%</span>
                    </div>
                  </div>

                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Position X</span>
                    <div className="adjust-slider-wrap"><input type="range" min="-540" max="540" value={currentOffsetX} onChange={(e) => handleUpdate({ offsetX: Number(e.target.value) })} className="adjust-slider" /><span className="adjust-value-badge">{currentOffsetX}px</span></div>
                  </div>
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Position Y</span>
                    <div className="adjust-slider-wrap"><input type="range" min="-540" max="540" value={currentOffsetY} onChange={(e) => handleUpdate({ offsetY: Number(e.target.value) })} className="adjust-slider" /><span className="adjust-value-badge">{currentOffsetY}px</span></div>
                  </div>
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Rotation</span>
                    <div className="adjust-slider-wrap"><input type="range" min="-180" max="180" value={currentRotation} onChange={(e) => handleUpdate({ rotation: Number(e.target.value) })} className="adjust-slider" /><span className="adjust-value-badge">{currentRotation}°</span></div>
                  </div>

                  {/* Clip */}
                  <div className="adjust-field-row">
                    <span className="adjust-field-label">Clip Content</span>
                    <div className="adjust-toggle-pills">
                      <button
                        type="button"
                        className={`adjust-toggle-btn ${currentClip ? 'active' : ''}`}
                        onClick={() => handleUpdate({ clip: true })}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        className={`adjust-toggle-btn ${!currentClip ? 'active' : ''}`}
                        onClick={() => handleUpdate({ clip: false })}
                      >
                        No
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Footer Actions */}
      <div className="adjust-footer">
        <button
          type="button"
          className="adjust-trash-btn"
          onClick={handleDelete}
          title={existingAsset ? 'Delete media' : 'Clear selection'}
        >
          <Trash2 size={16} />
        </button>
        <button
          type="button"
          className="adjust-save-btn"
          onClick={() => setSelectedCardId(null)}
        >
          <Check size={14} style={{ marginRight: 4 }} />
          Done
        </button>
      </div>
    </div>
  );
}
