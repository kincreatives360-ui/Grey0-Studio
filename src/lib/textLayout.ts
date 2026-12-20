let measureCtx: CanvasRenderingContext2D | null = null;

export function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (!measureCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    measureCtx = c.getContext('2d');
  }
  return measureCtx;
}

export function parseHexColor(hex: string | undefined, defaultHex = 'ffffff'): { r: number; g: number; b: number } {
  const clean = (hex || defaultHex).replace(/^#/, '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  if (isNaN(num)) return { r: 255, g: 255, b: 255 };
  return {
    r: (num >> 16) & 0xff,
    g: (num >> 8) & 0xff,
    b: num & 0xff,
  };
}

export interface RawKineticUnit {
  text: string;
  charIndex: number;
  timingIndex: number;
  lineIndex: number;
  lineLength: number;
  wordIndex: number;
  wordCharIndex: number;
  wordLength: number;
  restX: number;
  restY: number;
  width: number;
  height: number;
}

export function layoutKineticUnits(
  text: string,
  mode: 'char' | 'word' | 'line',
  fontFamily: string,
  fontWeight: string,
  fontSize: number,
  lineHeightPx: number,
  align: 'left' | 'center' | 'right',
  order: 'ltr' | 'rtl' | 'outwards' | 'inwards' | 'random' = 'ltr',
  letterSpacing = 0
): { units: RawKineticUnit[]; width: number; height: number } {
  const lines = text.split('\n');
  const ctx = getMeasureCtx();
  if (ctx) {
    const safeFamily = fontFamily.replace(/"/g, '').trim() || 'Inter';
    ctx.font = `${fontWeight} ${fontSize}px "${safeFamily}", Inter, sans-serif`;
    if ('letterSpacing' in ctx) {
      (ctx as any).letterSpacing = `${letterSpacing}px`;
    }
  }
  const measure = (str: string): number => {
    if (!str) return 0;
    if (ctx) return ctx.measureText(str).width;
    return str.length * fontSize * 0.6 + Math.max(0, str.length - 1) * letterSpacing;
  };

  const lineWidths = lines.map((l) => measure(l));
  const maxLineWidth = Math.max(1, ...lineWidths);
  const totalHeight = Math.max(1, lines.length * lineHeightPx);

  const units: RawKineticUnit[] = [];
  let timingCounter = 0;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    const lineWidth = lineWidths[lineIndex];
    let lineStartX = -lineWidth / 2;
    if (align === 'left') {
      lineStartX = -maxLineWidth / 2;
    } else if (align === 'right') {
      lineStartX = maxLineWidth / 2 - lineWidth;
    }
    const lineCenterY = -totalHeight / 2 + (lineIndex + 0.5) * lineHeightPx;

    if (mode === 'char') {
      const words = [...line.matchAll(/\S+/g)];
      let wordCursor = 0;
      const chars = Array.from(line);
      let left = 0;
      let prefix = '';
      let utf16Offset = 0;
      for (let c = 0; c < chars.length; c++) {
        const char = chars[c];
        const tIndex = timingCounter++;
        prefix += char;
        const right = measure(prefix);
        const charW = Math.max(1, right - left);
        while (wordCursor < words.length && utf16Offset >= words[wordCursor].index! + words[wordCursor][0].length) {
          wordCursor++;
        }
        const curWord = words[wordCursor];
        const inWord = curWord && utf16Offset >= curWord.index! && utf16Offset < curWord.index! + curWord[0].length;
        const wordIndex = inWord ? wordCursor : -1;
        const word = inWord ? curWord : undefined;
        const curLeft = left;
        left = right;
        const curOffset = utf16Offset;
        utf16Offset += char.length;
        if (/\s/.test(char)) {
          // whitespace occupies timing, but do not create a rendered unit
          continue;
        }
        units.push({
          text: char,
          charIndex: c,
          timingIndex: tIndex,
          lineIndex,
          lineLength: chars.length,
          wordIndex: Math.max(0, wordIndex),
          wordCharIndex: word ? curOffset - word.index! : 0,
          wordLength: word?.[0].length ?? 1,
          restX: lineStartX + curLeft + charW / 2,
          restY: lineCenterY,
          width: charW,
          height: lineHeightPx,
        });
      }
    } else if (mode === 'word') {
      const regex = /\S+|\s+/g;
      let match: RegExpExecArray | null;
      let wordIndex = 0;
      while ((match = regex.exec(line)) !== null) {
        const token = match[0];
        const tokenStart = match.index;
        if (/\s+/.test(token)) {
          timingCounter += 1;
          continue;
        }
        const left = measure(line.slice(0, tokenStart));
        const right = measure(line.slice(0, tokenStart + token.length));
        const wordW = Math.max(1, right - left);
        const tIndex = timingCounter++;
        units.push({
          text: token,
          charIndex: tokenStart,
          timingIndex: tIndex,
          lineIndex,
          lineLength: line.length,
          wordIndex: wordIndex++,
          wordCharIndex: 0,
          wordLength: token.length,
          restX: lineStartX + left + wordW / 2,
          restY: lineCenterY,
          width: wordW,
          height: lineHeightPx,
        });
      }
    } else if (mode === 'line') {
      if (line.trim().length > 0) {
        const tIndex = timingCounter++;
        units.push({
          text: line,
          charIndex: 0,
          timingIndex: tIndex,
          lineIndex,
          lineLength: line.length,
          wordIndex: 0,
          wordCharIndex: 0,
          wordLength: line.length,
          restX: lineStartX + lineWidth / 2,
          restY: lineCenterY,
          width: Math.max(1, lineWidth),
          height: lineHeightPx,
        });
      }
    }

    if (lineIndex < lines.length - 1) {
      timingCounter += 1;
    }
  }

  // Remap timingIndex according to stagger order
  const n = units.length;
  if (n > 1 && order !== 'ltr') {
    const mid = (n - 1) / 2;
    for (let i = 0; i < n; i++) {
      if (order === 'rtl') {
        units[i].timingIndex = n - 1 - i;
      } else if (order === 'outwards') {
        units[i].timingIndex = Math.abs(i - mid);
      } else if (order === 'inwards') {
        units[i].timingIndex = mid - Math.abs(i - mid);
      } else if (order === 'random') {
        const h = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453);
        units[i].timingIndex = (h - Math.floor(h)) * (n - 1);
      }
    }
  }

  return { units, width: maxLineWidth, height: totalHeight };
}
