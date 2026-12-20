'use client';

import { swapBlobUrl } from '@/lib/blobUrl';
import { useEffect, useId, useRef } from 'react';
import { cancelProjectMediaUpload, uploadProjectMedia } from '@/lib/uploadMedia';

export function UploadControl({ value, onChange, accept }: { value: any; onChange: (v: any) => void; accept?: string }) {
  const slot = useId();
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => () => cancelProjectMediaUpload(slot), [slot]);
  return (
    <div className="flex items-center gap-1.5 flex-1 justify-end">
      <label className="upload">
        <input
          type="file"
          accept={accept || 'image/*,image/svg+xml,.svg,.png'}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadProjectMedia(f, (url) => onChange(swapBlobUrl(typeof valueRef.current === 'string' ? valueRef.current : undefined, url)), slot);
            e.target.value = '';
          }}
        />
        <span>{value ? 'Replace file…' : 'Choose file…'}</span>
      </label>
      {value && (
        <button
          type="button"
          className="btn-icon"
          title="Remove file"
          onClick={() => { cancelProjectMediaUpload(slot); onChange(swapBlobUrl(typeof value === 'string' ? value : undefined, null) ?? ''); }}
          style={{ width: 26, height: 26, padding: 0 }}
        >
          ✕
        </button>
      )}
    </div>
  );
}
