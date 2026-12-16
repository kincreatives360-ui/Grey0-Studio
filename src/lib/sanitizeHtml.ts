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

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);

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
      if (name.startsWith('on') || name === 'srcdoc') {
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
  return html
    .replace(/<(script|iframe|object|embed|applet|base|meta|link|form|input|textarea|button|select|style|template|svg|math|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|applet|base|meta|link|form|input|textarea|button|select|style|template|svg|math|noscript)\b[^>]*\/?>/gi, '')
    .replace(/[\s/]+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/[\s/]+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction|poster)\s*=\s*(?:"[^"]*(?:javascript|vbscript|data:\s*(?:text\/html|image\/svg))[^"]*"|'[^']*(?:javascript|vbscript|data:\s*(?:text\/html|image\/svg))[^']*'|[^\s>]*(?:javascript|vbscript)[^\s>]*)/gi, '$1=""');
}
