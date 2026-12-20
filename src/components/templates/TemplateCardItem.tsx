'use client';

import { Heart } from 'lucide-react';
import type { Template } from '@/lib/types';
import { profileForTemplate } from '@/lib/templateIntent';
import TemplateThumb from '../TemplateThumb';

interface TemplateCardItemProps {
  template: Template;
  active: boolean;
  favorite: boolean;
  autoPreview?: boolean;
  onPick: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export function TemplateCardItem({
  template,
  active,
  favorite,
  autoPreview,
  onPick,
  onToggleFavorite,
}: TemplateCardItemProps) {
  const { id, name, isNew } = template.meta;
  const { is3D } = profileForTemplate(template);

  return (
    <div
      className={`tpl-card ${active ? 'active' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      onClick={() => onPick(id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPick(id);
        }
      }}
    >
      <button
        type="button"
        className={`icon-btn tpl-fav ${favorite ? 'on' : ''}`}
        aria-pressed={favorite}
        aria-label={favorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
        title={favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(id);
        }}
      >
        <Heart size={12} fill={favorite ? 'currentColor' : 'none'} />
      </button>

      <TemplateThumb template={template} autoPreview={autoPreview} />
      {is3D && <span className="tpl-3d-tag">3D</span>}
      {isNew && <span className="tpl-new-dot" title="New" aria-label="New" />}
      <span className="tpl-card-label">{name}</span>
    </div>
  );
}
