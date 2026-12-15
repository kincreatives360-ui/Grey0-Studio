'use client';

import { useSyncExternalStore } from 'react';
import { getSaveStatus, subscribeSaveStatus } from '@/lib/saveStatus';

export default function SaveStatusIndicator() {
  const status = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, getSaveStatus);
  if (!status.pending && !status.error && !status.savedAt) return null;
  const label = status.error ? 'Save failed' : status.pending ? 'Saving…' : status.savedAt ? 'Saved' : 'Ready';

  return (
    <span
      className={`save-status-indicator${status.error ? ' is-error' : status.pending ? ' is-saving' : ''}`}
      role="status"
      aria-label={label}
      aria-live="polite"
      title={status.error ?? (status.savedAt ? `Last saved ${new Date(status.savedAt).toLocaleTimeString()}` : 'Changes save automatically')}
    >
      <span className="save-status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
