'use client';

import { useRef, useState } from 'react';
import {
  Layers,
  Image as ImageIcon,
  Type,
  Shapes,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ChevronRight,
  ChevronDown,
  Upload,
  Sparkles,
  Box,
  SlidersHorizontal,
} from 'lucide-react';
import { useStudioStore } from '@/store/useStudioStore';
import { useSceneStore } from '@/store/useSceneStore';

export default function StudioOutliner() {
  const composition = useStudioStore((s) => s.composition);
  const selectedLayerId = useStudioStore((s) => s.selectedLayerId);
  const selectedCardIndex = useStudioStore((s) => s.selectedCardIndex);
  const addLayer = useStudioStore((s) => s.addLayer);
  const removeLayer = useStudioStore((s) => s.removeLayer);
  const selectLayer = useStudioStore((s) => s.selectLayer);
  const updateLayer = useStudioStore((s) => s.updateLayer);

  const assets = useSceneStore((s) => s.assets);
  const addAssets = useSceneStore((s) => s.addAssets);

  const [expandedArrays, setExpandedArrays] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeShot = composition.shots.find((s) => s.id === composition.activeShotId) ?? composition.shots[0];
  const realAssets = assets.filter((a) => a.origin !== 'demo' && a.url);

  const toggleExpand = (id: string) => {
    setExpandedArrays((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleUploadFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const inputs = Array.from(files).map((file) => ({
      name: file.name,
      url: URL.createObjectURL(file),
      kind: file.type.startsWith('video/') ? ('video' as const) : ('image' as const),
      origin: 'upload' as const,
      blob: file,
    }));
    addAssets(inputs);
  };

  return (
    <aside className="st-outliner" aria-label="Shot Scene Outliner">
      <div className="st-outliner-head">
        <span className="st-panel-title">{activeShot?.name ?? 'Shot'} Layers</span>
        <span className="st-count-pill">{activeShot?.layers.length ?? 0}</span>
      </div>

      {/* Quick Add Toolbar */}
      <div className="st-add-grid">
        <button
          type="button"
          className="st-add-chip"
          onClick={() => addLayer('card-array', 'Card Array')}
          title="Add Card Array"
        >
          <Layers size={13} />
          <span>+ Card</span>
        </button>
        <button
          type="button"
          className="st-add-chip"
          onClick={() => addLayer('media', 'Media', { mediaAssetId: realAssets[0]?.id })}
          title="Add Standalone Media (no card wrapper)"
        >
          <ImageIcon size={13} />
          <span>+ Media</span>
        </button>
        <button
          type="button"
          className="st-add-chip"
          onClick={() => addLayer('text', 'Heading')}
          title="Add 3D Text Layer"
        >
          <Type size={13} />
          <span>+ Text</span>
        </button>
        <button
          type="button"
          className="st-add-chip"
          onClick={() => addLayer('shape', 'Shape')}
          title="Add 3D Shape"
        >
          <Shapes size={13} />
          <span>+ Shape</span>
        </button>
        <button
          type="button"
          className="st-add-chip"
          onClick={() => addLayer('model3d', '3D Prop', { propUrl: '/3d/saturn.glb' })}
          title="Add 3D .glb Prop"
        >
          <Box size={13} />
          <span>+ 3D Prop</span>
        </button>
        <button
          type="button"
          className="st-add-chip"
          onClick={() => addLayer('adjustment', 'Effect Layer')}
          title="Add Effect Layer"
        >
          <Sparkles size={13} />
          <span>+ Effect</span>
        </button>
      </div>

      {/* Layer Tree */}
      <div className="st-tree" role="tree">
        {!activeShot || activeShot.layers.length === 0 ? (
          <div className="st-empty-tree">
            <Sparkles size={16} />
            <p>Empty Shot</p>
            <span>Add a Card, Media, Text, Shape, or load a deconstructed Template.</span>
          </div>
        ) : (
          activeShot.layers.map((layer) => {
            const isSelected = selectedLayerId === layer.id && selectedCardIndex === null;
            const isArray = layer.kind === 'card-array';
            const cardCount = layer.cardCount ?? 0;
            const isExpanded = Boolean(expandedArrays[layer.id]);

            return (
              <div key={layer.id} className="st-tree-group">
                <div
                  className={`st-tree-row ${isSelected ? 'is-selected' : ''} ${!layer.visible ? 'is-hidden' : ''}`}
                  onClick={() => selectLayer(layer.id, null)}
                >
                  {isArray ? (
                    <button
                      type="button"
                      className="st-tree-expand"
                      aria-label={isExpanded ? 'Collapse cards' : 'Expand individual cards'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(layer.id);
                      }}
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                  ) : (
                    <span className="st-tree-indent" />
                  )}

                  <span className="st-tree-ico">
                    {layer.kind === 'card-array' && <Layers size={12} />}
                    {layer.kind === 'media' && <ImageIcon size={12} />}
                    {layer.kind === 'text' && <Type size={12} />}
                    {layer.kind === 'shape' && <Shapes size={12} />}
                    {layer.kind === 'model3d' && <Box size={12} />}
                    {layer.kind === 'adjustment' && <SlidersHorizontal size={12} />}
                  </span>

                  <span className="st-tree-name">{layer.name}</span>

                  {layer.behaviors.length > 0 && (
                    <span className="st-beh-badge" title={`${layer.behaviors.length} behaviors`}>
                      {layer.behaviors.length}
                    </span>
                  )}

                  <button
                    type="button"
                    className="st-tree-act"
                    aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
                    title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateLayer(layer.id, { locked: !layer.locked });
                    }}
                  >
                    {layer.locked ? <Lock size={11} /> : <Unlock size={11} />}
                  </button>
                  <button
                    type="button"
                    className="st-tree-act"
                    aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateLayer(layer.id, { visible: !layer.visible });
                    }}
                  >
                    {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                  <button
                    type="button"
                    className="st-tree-act danger"
                    aria-label={`Remove ${layer.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeLayer(layer.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                {isArray && isExpanded && cardCount > 0 && (
                  <div className="st-card-children">
                    {Array.from({ length: cardCount }, (_, idx) => {
                      const ov = layer.cardOverrides?.[idx];
                      const cardSelected = selectedLayerId === layer.id && selectedCardIndex === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`st-card-child-row ${cardSelected ? 'is-selected' : ''}`}
                          onClick={() => selectLayer(layer.id, idx)}
                        >
                          <span className="st-card-dot" />
                          <span className="st-tree-name">Card {idx + 1}</span>
                          {ov?.detached && <span className="st-detached-tag">Free</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Media Pool (reuse existing uploads without re-importing) */}
      <div className="st-media-pool">
        <div className="st-outliner-head">
          <span className="st-panel-title">Media Pool</span>
          <button
            type="button"
            className="st-upload-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Upload images or videos"
          >
            <Upload size={11} />
            <span>Upload</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        <div className="st-media-thumbs">
          {realAssets.length === 0 ? (
            <div className="st-media-empty">Upload images once — use in Cards or as Standalone 3D Media.</div>
          ) : (
            realAssets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="st-media-thumb"
                title={`Add "${asset.name}" as Standalone 3D Media`}
                onClick={() => addLayer('media', asset.name.replace(/\.[^.]+$/, ''), { mediaAssetId: asset.id })}
              >
                {asset.kind === 'video' ? (
                  <video src={asset.url} muted playsInline preload="metadata" />
                ) : (
                  <img src={asset.url} alt={asset.name} />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
