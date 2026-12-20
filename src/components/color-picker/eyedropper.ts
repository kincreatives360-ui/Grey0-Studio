export async function pickColorWithEyedropper(onPick: (hex: string) => void): Promise<void> {
  const win = window as unknown as {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
  };
  if (win.EyeDropper) {
    try {
      const res = await new win.EyeDropper().open();
      if (res?.sRGBHex) {
        onPick(res.sRGBHex);
        return;
      }
    } catch {
      return;
    }
  }
  // Fallback canvas pixel sampler when window.EyeDropper is unavailable
  document.querySelectorAll('[data-cp-eyedropper-overlay="true"]').forEach((el) => el.remove());
  const overlay = document.createElement('div');
  overlay.setAttribute('data-cp-ignore', 'true');
  overlay.setAttribute('data-cp-eyedropper-overlay', 'true');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;cursor:crosshair;background:transparent;';
  const cleanup = () => {
    overlay.remove();
    window.removeEventListener('keydown', onEsc);
    window.removeEventListener('pagehide', cleanup);
    window.removeEventListener('blur', cleanup);
  };
  const onEsc = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') cleanup();
  };
  window.addEventListener('keydown', onEsc);
  window.addEventListener('pagehide', cleanup);
  window.addEventListener('blur', cleanup);
  overlay.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const cvs = document.querySelector<HTMLCanvasElement>('.stage-canvas');
    let picked: string | null = null;
    if (cvs) {
      const r = cvs.getBoundingClientRect();
      if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
        try {
          const tmp = document.createElement('canvas');
          tmp.width = 1;
          tmp.height = 1;
          const g = tmp.getContext('2d');
          if (g) {
            const sx = ((ev.clientX - r.left) / Math.max(1, r.width)) * cvs.width;
            const sy = ((ev.clientY - r.top) / Math.max(1, r.height)) * cvs.height;
            g.drawImage(cvs, sx, sy, 1, 1, 0, 0, 1, 1);
            const d = g.getImageData(0, 0, 1, 1).data;
            picked = `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          }
        } catch {
          // ignore
        }
      }
    }
    cleanup();
    if (picked) {
      onPick(picked);
    }
  });
  document.body.appendChild(overlay);
}
