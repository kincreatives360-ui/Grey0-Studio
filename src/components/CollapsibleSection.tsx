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
      <div
        className="section-head collapsible-section-head cursor-pointer select-none"
        onClick={() => setOpen((prev) => !prev)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((prev) => !prev);
          }
        }}
        aria-expanded={open}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="eyebrow truncate">{title}</span>
          {badge}
        </div>
        <div className="flex items-center gap-2">
          {headerAction && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center">
              {headerAction}
            </div>
          )}
          <span className={`chev ${open ? 'open' : ''} text-stone-400 dark:text-stone-500`}>
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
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
          </span>
        </div>
      </div>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}
