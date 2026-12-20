'use client';

import React, { useState } from 'react';

interface CollapsibleSectionProps {
  title: string;
  badge?: React.ReactNode;
  headerAction?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

export default function CollapsibleSection({
  title,
  badge,
  headerAction,
  defaultOpen = true,
  className = '',
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`collapsible-group ${open ? 'open' : 'closed'} ${className}`}>
      <div className="section-head collapsible-section-head select-none">
        <button
          type="button"
          className="flex items-center gap-2 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
        >
          <span className="eyebrow truncate">{title}</span>
          {badge}
        </button>
        <div className="flex items-center gap-2">
          {headerAction && (
            <div className="flex items-center">
              {headerAction}
            </div>
          )}
          <button
            type="button"
            className={`chev ${open ? 'open' : ''} text-stone-400 dark:text-stone-500 bg-transparent border-0 p-0 cursor-pointer`}
            onClick={() => setOpen((prev) => !prev)}
            aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
            aria-expanded={open}
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              aria-hidden="true"
              style={{
                transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
                transition: 'transform 140ms ease',
              }}
            >
              <path
                d="M3.5 2L7 5l-3.5 3"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}
