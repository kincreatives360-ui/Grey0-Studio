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
]);

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);
const UNSAFE_URL = /^\s*(?:javascript|vbscript|data:text\/html)/i;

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
      if (URL_ATTRS.has(name) && UNSAFE_URL.test(attr.value)) {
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
    .replace(/<(script|iframe|object|embed|applet|base|meta|link)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|applet|base|meta|link)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1=""');
}
