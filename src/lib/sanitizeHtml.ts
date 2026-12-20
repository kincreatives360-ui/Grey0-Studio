// ============================================================
//  HTML SANITIZER
//  Strips executable markup, event handlers, and unsafe URL schemes
//  before rendering user-supplied HTML via dangerouslySetInnerHTML.
// ============================================================

const BLOCKED_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'applet',
  'base',
  'meta',
  'link',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'style',
  'template',
  'svg',
  'math',
  'noscript',
]);

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'ping', 'data', 'background']);

function isUnsafeUrl(raw: string): boolean {
  // Strip ASCII control characters and whitespace that browsers ignore inside URL schemes
  const normalized = raw.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith('javascript:') || normalized.startsWith('vbscript:')) return true;
  if (normalized.startsWith('data:')) {
    // Only allow safe raster image data URLs; block text/html, image/svg+xml, application/xhtml+xml, etc.
    return !/^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,/i.test(normalized);
  }
  return false;
}

function isUnsafeSrcset(raw: string): boolean {
  return raw.split(',').some((candidate) => {
    const urlPart = candidate.trim().split(/\s+/)[0] ?? '';
    return isUnsafeUrl(urlPart);
  });
}

function sanitizeNodeTree(root: ParentNode): void {
  const elements = Array.from(root.querySelectorAll('*'));
  for (const el of elements) {
    const tag = el.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(tag)) {
      el.remove();
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc' || name === 'style') {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === 'srcset' && isUnsafeSrcset(attr.value)) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (URL_ATTRS.has(name) && isUnsafeUrl(attr.value)) {
        el.removeAttribute(attr.name);
      }
    }
  }
}

/**
 * Sanitize an HTML string against XSS vectors.
 * Uses DOMParser in browsers; falls back to regex stripping in non-DOM runtimes.
 */
export function sanitizeHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    sanitizeNodeTree(doc.body);
    return doc.body.innerHTML;
  }
  let out = html;
  let prev = '';
  const attrList = '(?:[^>"\']|"[^"]*"|\'[^\']*\')*';
  const blockTagFull = new RegExp(`<(script|iframe|object|embed|applet|base|meta|link|form|input|textarea|button|select|style|template|svg|math|noscript)\\b${attrList}>[\\s\\S]*?<\\/\\1>`, 'gi');
  const blockTagSelf = new RegExp(`<(script|iframe|object|embed|applet|base|meta|link|form|input|textarea|button|select|style|template|svg|math|noscript)\\b${attrList}\\/?>`, 'gi');
  while (out !== prev) {
    prev = out;
    out = out.replace(blockTagFull, '').replace(blockTagSelf, '');
  }
  const hasUnsafeScheme = (raw: string) => {
    const decoded = raw
      .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&#(\d+);?/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
      .replace(/[\u0000-\u0020\u007f]+/g, '')
      .toLowerCase();
    return /^(?:javascript|vbscript|data):/.test(decoded);
  };
  return out
    .replace(/(^|[\s/"'])on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1')
    .replace(/(^|[\s/"'])(?:srcdoc|style)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1')
    .replace(/(href|src|srcset|ping|data|background|action|formaction|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (full, attr, dq, sq, bare) => {
      const val = dq ?? sq ?? bare ?? '';
      return hasUnsafeScheme(val) ? `${attr}=""` : full;
    });
}
