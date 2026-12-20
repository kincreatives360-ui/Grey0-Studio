'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

export interface AppDropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AppDropdownGroup {
  label: string;
  options: AppDropdownOption[];
}

export interface AppDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options?: AppDropdownOption[];
  groups?: AppDropdownGroup[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
}

export default function AppDropdown({
  value,
  onChange,
  options,
  groups,
  placeholder = 'Select…',
  ariaLabel,
  className = '',
  compact = false,
  disabled = false,
  align = 'left',
}: AppDropdownProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; flipUp: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typeaheadRef = useRef<{ query: string; timer: ReturnType<typeof setTimeout> | null }>({
    query: '',
    timer: null,
  });

  const flatOptions = useMemo(() => {
    const out: AppDropdownOption[] = [];
    if (options) out.push(...options);
    if (groups) {
      for (const g of groups) out.push(...g.options);
    }
    return out;
  }, [options, groups]);

  const selectedOption = flatOptions.find((o) => o.value === value);
  const displayLabel = selectedOption?.label ?? (value || placeholder);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const minW = Math.max(rect.width, compact ? 148 : 168);
    const width = Math.min(minW, window.innerWidth - 24);
    const estH = Math.min(300, Math.max(48, flatOptions.length * 36 + (groups?.length ?? 0) * 24 + 12));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const flipUp = spaceBelow < estH && spaceAbove > spaceBelow;
    const rawLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - width - 12));
    const top = flipUp ? Math.max(12, rect.top - 6) : Math.min(window.innerHeight - 48, rect.bottom + 6);
    setMenuPos({ top, left, width, flipUp });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    let scrollRaf = 0;
    const onResize = () => updatePosition();
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        updatePosition();
      });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, flatOptions.length]);

  // Reset typeahead buffer/timer whenever the menu opens or closes, while
  // preserving the query across selection-driven renders while open.
  useEffect(() => {
    const ta = typeaheadRef.current;
    ta.query = '';
    if (ta.timer) {
      clearTimeout(ta.timer);
      ta.timer = null;
    }
    return () => {
      if (ta.timer) {
        clearTimeout(ta.timer);
        ta.timer = null;
      }
      ta.query = '';
    };
  }, [open]);

  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const focusOptionByValue = (val: string) => {
    requestAnimationFrame(() => {
      const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="option"][data-option-value]');
      if (!items) return;
      for (const el of items) {
        if (el.getAttribute('data-option-value') === val) {
          el.focus();
          el.scrollIntoView({ block: 'nearest' });
          break;
        }
      }
    });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const enabled = flatOptions.filter((o) => !o.disabled);
        if (enabled.length === 0) return;
        const idx = enabled.findIndex((o) => o.value === valueRef.current);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const next = enabled[(idx + delta + enabled.length) % enabled.length];
        if (next) {
          onChangeRef.current(next.value);
          focusOptionByValue(next.value);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        if (active && menuRef.current?.contains(active)) {
          const optEl = active.closest<HTMLElement>('[role="option"][data-option-value]');
          const optVal = optEl?.getAttribute('data-option-value');
          if (optVal !== null && optVal !== undefined) {
            const matched = flatOptions.find((o) => o.value === optVal && !o.disabled);
            if (matched) onChangeRef.current(matched.value);
          }
        }
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ta = typeaheadRef.current;
        ta.query += e.key.toLowerCase();
        if (ta.timer) clearTimeout(ta.timer);
        ta.timer = setTimeout(() => { ta.query = ''; }, 600);
        const enabled = flatOptions.filter((o) => !o.disabled);
        const match = enabled.find((o) => o.label.toLowerCase().startsWith(ta.query))
          ?? enabled.find((o) => o.label.toLowerCase().includes(ta.query));
        if (match) {
          e.preventDefault();
          onChangeRef.current(match.value);
          focusOptionByValue(match.value);
        }
      }
    };
    window.addEventListener('mousedown', onDown);
    // Handle the menu before a containing dialog's Escape listener.
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, flatOptions]);

  // Scroll the selected item into view only when the menu opens
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const activeEl = menuRef.current?.querySelector<HTMLElement>('.app-dd-item.is-selected');
      activeEl?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const handleSelect = (opt: AppDropdownOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className={`app-dd-trigger ${compact ? 'is-compact' : ''} ${open ? 'is-open' : ''} ${className}`.trim()}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setOpen((v) => !v);
        }}
      >
        <span className="app-dd-label">{displayLabel}</span>
        <ChevronDown size={compact ? 12 : 14} className="app-dd-chevron" aria-hidden="true" />
      </button>

      {open && menuPos && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          className={`app-dd-menu ${menuPos.flipUp ? 'is-flipped' : ''}`}
          role="listbox"
          aria-label={ariaLabel}
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
            transform: menuPos.flipUp ? 'translateY(-100%)' : undefined,
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {options && options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              data-option-value={opt.value}
              aria-selected={opt.value === value}
              disabled={opt.disabled}
              className={`app-dd-item ${opt.value === value ? 'is-selected' : ''}`}
              onClick={() => handleSelect(opt)}
            >
              {opt.label}
            </button>
          ))}
          {groups && groups.map((group) => (
            <div key={group.label} className="app-dd-group">
              <div className="app-dd-group-label">{group.label}</div>
              {group.options.map((opt) => (
                <button
                  key={`${group.label}:${opt.value}`}
                  type="button"
                  role="option"
                  data-option-value={opt.value}
                  aria-selected={opt.value === value}
                  disabled={opt.disabled}
                  className={`app-dd-item ${opt.value === value ? 'is-selected' : ''}`}
                  onClick={() => handleSelect(opt)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
