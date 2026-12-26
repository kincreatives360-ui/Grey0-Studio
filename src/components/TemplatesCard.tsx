'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Grid2X2, List, Search, X } from 'lucide-react';
import { useSceneStore } from '@/store/useSceneStore';
import { catalogTemplateList, getTemplate, templateList } from '@/templates';
import type { Template } from '@/lib/types';
import {
  filterCatalogTemplates,
  similarTemplatesFor,
  type IntentFilterId,
} from '@/lib/templateIntent';
import { ControlRow } from './Controls';
import { useMobileInteractions } from './MobileInteractions';
import { TemplateCardItem } from './templates/TemplateCardItem';

const INTENT_PILLS: Array<{ id: IntentFilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: '3d', label: '3D' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'carousel', label: 'Carousel' },
  { id: 'grid', label: 'Grid' },
  { id: 'flip', label: 'Flip' },
  { id: 'spiral', label: 'Spiral' },
  { id: 'wave', label: 'Wave' },
  { id: 'scroll', label: 'Scroll' },
  { id: 'transition', label: 'Transition' },
  { id: 'favorites', label: 'Favorites' },
];

export default function TemplatesCard({
  controlsInline = false,
  onSelect,
  customPresetsEnabled = true,
}: {
  controlsInline?: boolean;
  onSelect?: () => void;
  customPresetsEnabled?: boolean;
}) {
  const { isMobile } = useMobileInteractions();
  const activeTemplateId = useSceneStore((s) => s.activeTemplateId);
  const setActiveTemplate = useSceneStore((s) => s.setActiveTemplate);
  const values = useSceneStore((s) => s.values);
  const setValue = useSceneStore((s) => s.setValue);
  const customPresets = useSceneStore((s) => s.customPresets);
  const loadCustomPresets = useSceneStore((s) => s.loadCustomPresets);
  const saveCustomPreset = useSceneStore((s) => s.saveCustomPreset);
  const applyCustomPreset = useSceneStore((s) => s.applyCustomPreset);
  const deleteCustomPreset = useSceneStore((s) => s.deleteCustomPreset);
  const favoriteTemplateIds = useSceneStore((s) => s.favoriteTemplateIds);
  const loadFavorites = useSceneStore((s) => s.loadFavorites);
  const toggleFavorite = useSceneStore((s) => s.toggleFavorite);

  const [tab, setTab] = useState<'templates' | 'custom'>('templates');
  const [query, setQuery] = useState('');
  const [intentFilter, setIntentFilter] = useState<IntentFilterId>('all');
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [showControls, setShowControls] = useState(false);
  const [templateView, setTemplateView] = useState<'grid' | 'list'>('grid');
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  useEffect(() => {
    if (customPresetsEnabled) loadCustomPresets();
  }, [customPresetsEnabled, loadCustomPresets]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const activeTab = customPresetsEnabled ? tab : 'templates';
  const activeMeta = templateList.find((t) => t.meta.id === activeTemplateId)?.meta;

  const isFiltering = query.trim().length > 0 || intentFilter !== 'all';

  const filteredTemplates = useMemo(
    () =>
      filterCatalogTemplates(catalogTemplateList, {
        query,
        filter: intentFilter,
        favoriteIds: favoriteTemplateIds,
      }),
    [query, intentFilter, favoriteTemplateIds],
  );

  const groups = useMemo(() => {
    const map = new Map<string, Template[]>();
    for (const t of catalogTemplateList) {
      const list = map.get(t.meta.group) ?? [];
      list.push(t);
      map.set(t.meta.group, list);
    }
    return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
  }, []);

  const similarTemplates = useMemo(
    () => (activeTemplateId ? similarTemplatesFor(catalogTemplateList, activeTemplateId, 4) : []),
    [activeTemplateId],
  );

  const pick = (id: string) => {
    setActiveTemplate(id);
    if (controlsInline) setShowControls(true);
    onSelect?.();
  };

  const commitPreset = () => {
    const name = presetName.trim() || `${activeMeta?.name ?? 'Preset'} custom`;
    saveCustomPreset(name);
    setNaming(false);
    setPresetName('');
    setTab('custom');
  };

  const isFavorite = (id: string) => favoriteTemplateIds.includes(id);

  if (controlsInline && showControls && activeMeta) {
    const tpl = getTemplate(activeTemplateId);
    return (
      <section className="card templates">
        <div className="tpl-head">
          <button type="button" className="tpl-back" onClick={() => setShowControls(false)}>
            <ChevronLeft size={13} />
            <span>{activeMeta.name}</span>
          </button>
        </div>
        <div className="tpl-list">
          {tpl.controls.map((def) => (
            <ControlRow
              key={def.key}
              def={def}
              value={values[def.key] ?? def.default}
              onChange={(val) => setValue(def.key, val)}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="card templates">
      <div className="tpl-head">
        <div className="tpl-head-row">
          {customPresetsEnabled ? (
            <div className="segmented">
              <button
                type="button"
                className={`seg ${activeTab === 'templates' ? 'active' : ''}`}
                onClick={() => setTab('templates')}
              >
                Templates
              </button>
              <button
                type="button"
                className={`seg ${activeTab === 'custom' ? 'active' : ''}`}
                onClick={() => setTab('custom')}
              >
                Custom
              </button>
            </div>
          ) : <span className="eyebrow">Templates</span>}
          {activeTab === 'templates' && (
            <div className="tpl-view-toggle" role="group" aria-label="Template view">
              <button type="button" className={templateView === 'grid' ? 'active' : ''} aria-label="Grid view" aria-pressed={templateView === 'grid'} onClick={() => setTemplateView('grid')}>
                <Grid2X2 size={13} />
              </button>
              <button type="button" className={templateView === 'list' ? 'active' : ''} aria-label="List view" aria-pressed={templateView === 'list'} onClick={() => setTemplateView('list')}>
                <List size={14} />
              </button>
            </div>
          )}
        </div>

        {activeTab === 'templates' && (
          <div className="searchbox">
            <Search size={13} className="search-ico" />
            <input
              type="text"
              placeholder="Search or describe (e.g. 3d orbit)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'templates' && (
        <div className="tpl-categories-wrap">
          <button
            type="button"
            className="tpl-categories-toggle"
            aria-expanded={categoriesOpen}
            onClick={() => setCategoriesOpen((prev) => !prev)}
          >
            <span className="tpl-categories-label">
              Categories
              {intentFilter !== 'all' && (
                <span className="tpl-categories-active">
                  {INTENT_PILLS.find((p) => p.id === intentFilter)?.label ?? intentFilter}
                </span>
              )}
            </span>
            {categoriesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          {categoriesOpen && (
            <div className="tpl-intent-bar" role="group" aria-label="Filter templates by motion">
              {INTENT_PILLS.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`tpl-intent-pill ${intentFilter === pill.id ? 'active' : ''}`}
                  onClick={() => setIntentFilter(intentFilter === pill.id && pill.id !== 'all' ? 'all' : pill.id)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={`tpl-list ${activeTab === 'templates' ? `tpl-list--${templateView}` : ''}`}>
        {activeTab === 'custom' ? (
          customPresets.length === 0 ? (
            <div className="tpl-empty">
              No custom presets yet. Adjust any template and save it below.
            </div>
          ) : (
            <div className="tpl-custom-list">
              {customPresets.map((p) => (
                <div key={p.id} className="tpl-custom-item">
                  <button
                    type="button"
                    className="tpl-custom-open"
                    onClick={() => {
                      applyCustomPreset(p.id);
                      onSelect?.();
                    }}
                  >
                    {p.thumbnail && (
                      <img
                        src={p.thumbnail}
                        alt=""
                        style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }}
                      />
                    )}
                    <span className="tpl-name">{p.name}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Delete preset"
                    aria-label={`Delete ${p.name}`}
                    onClick={() => deleteCustomPreset(p.id)}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : isFiltering ? (
          <>
            <div className="tpl-intent-summary">
              <span>{filteredTemplates.length} matching</span>
              <button
                type="button"
                className="tpl-intent-clear"
                onClick={() => {
                  setQuery('');
                  setIntentFilter('all');
                }}
              >
                Clear
              </button>
            </div>
            {filteredTemplates.length === 0 ? (
              <div className="tpl-empty">No templates match your filter.</div>
            ) : (
              <div className="tpl-grid">
                {filteredTemplates.map((t) => (
                  <TemplateCardItem
                    key={t.meta.id}
                    template={t}
                    active={activeTemplateId === t.meta.id}
                    favorite={isFavorite(t.meta.id)}
                    autoPreview={isMobile}
                    onPick={pick}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            {similarTemplates.length > 0 && (
              <div className={`tpl-accordion ${openGroup === '__similar' ? 'open' : ''}`}>
                <button
                  type="button"
                  className={`tpl-item ${openGroup === '__similar' ? 'active' : ''}`}
                  onClick={() => setOpenGroup(openGroup === '__similar' ? null : '__similar')}
                >
                  <span className="tpl-name">Similar to current</span>
                  <span className="tpl-count">{similarTemplates.length}</span>
                  <span className="tpl-accordion-chevron">
                    <ChevronRight size={12} />
                  </span>
                </button>
                {openGroup === '__similar' && (
                  <div className="tpl-grid tpl-grid-accordion">
                    {similarTemplates.map((t) => (
                      <TemplateCardItem
                        key={t.meta.id}
                        template={t}
                        active={activeTemplateId === t.meta.id}
                        favorite={isFavorite(t.meta.id)}
                        autoPreview={isMobile}
                        onPick={pick}
                        onToggleFavorite={toggleFavorite}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {groups.map(({ group: name, items }) => {
              const activeHere = items.some((t) => t.meta.id === activeTemplateId);
              const isOpen = openGroup === name;
              return (
                <div key={name} className={`tpl-accordion ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className={`tpl-item ${activeHere || isOpen ? 'active' : ''}`}
                    onClick={() => setOpenGroup(isOpen ? null : name)}
                    aria-expanded={isOpen}
                  >
                    <span className="tpl-name">{name}</span>
                    <span className="tpl-count">{items.length}</span>
                    {items.some((t) => t.meta.isNew) && (
                      <span className="tpl-new-inline-dot" title="Contains new templates" />
                    )}
                    <span className="tpl-accordion-chevron">
                      <ChevronRight size={12} />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="tpl-grid tpl-grid-accordion">
                      {items.map((t) => (
                        <TemplateCardItem
                          key={t.meta.id}
                          template={t}
                          active={activeTemplateId === t.meta.id}
                          favorite={isFavorite(t.meta.id)}
                          autoPreview={isMobile}
                          onPick={pick}
                          onToggleFavorite={toggleFavorite}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      {customPresetsEnabled && (
        <div className="tpl-foot">
          {naming ? (
            <div className="tpl-save-row">
              <input
                className="field"
                autoFocus
                placeholder={`${activeMeta?.name ?? 'Preset'} custom`}
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitPreset();
                  if (e.key === 'Escape') {
                    setNaming(false);
                    setPresetName('');
                  }
                }}
              />
              <button type="button" className="btn solid" onClick={commitPreset}>
                Save
              </button>
            </div>
          ) : (
            <button type="button" className="btn full" onClick={() => setNaming(true)}>
              Save as custom
            </button>
          )}
        </div>
      )}
    </section>
  );
}
