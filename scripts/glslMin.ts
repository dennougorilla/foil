// Build-time minifier for `/* glsl */` tagged template literals in TypeScript modules.
// Strips GLSL comments and redundant indentation/whitespace while keeping `#` preprocessor
// directives on their own lines and leaving `${...}` template interpolations untouched.

function cleanSegment(raw: string, afterExpr: boolean, beforeExpr: boolean): string {
  const leadNl = afterExpr && /^\s*\n/.test(raw);
  const trailNl = beforeExpr && /\n\s*$/.test(raw);
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, '')
    .split('\n')
    .map((line) => {
      const t = line.replace(/[ \t]+/g, ' ').trim();
      return t.startsWith('#') ? t : t.replace(/ ?([,;(){}=*/<>!&|?:]) ?/g, '$1');
    })
    .filter(Boolean)
    .join('\n');
  if (!stripped) return leadNl && trailNl ? '\n' : '';
  return (leadNl ? '\n' : '') + stripped + (trailNl ? '\n' : '');
}

/** Skips a `${...}` expression starting at the `{`, returning the index after its matching `}`. */
function skipExpr(src: string, start: number): number {
  let depth = 1;
  let i = start;
  while (i < src.length && depth > 0) {
    const ch = src[i];
    if (ch === "'" || ch === '"') {
      i++;
      while (i < src.length && src[i] !== ch) i += src[i] === '\\' ? 2 : 1;
    } else if (ch === '`') {
      i++;
      while (i < src.length && src[i] !== '`') {
        if (src[i] === '\\') i += 2;
        else if (src[i] === '$' && src[i + 1] === '{') i = skipExpr(src, i + 2);
        else i++;
      }
    } else if (ch === '{') depth++;
    else if (ch === '}') depth--;
    i++;
  }
  return i;
}

/** Minifies every `/* glsl *\/ \`...\`` template literal in a TypeScript/JavaScript source string. */
export function minifyGlslModule(src: string): string {
  const marker = /\/\*\s*glsl\s*\*\/\s*`/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = marker.exec(src))) {
    const bodyStart = m.index + m[0].length;
    out += src.slice(last, bodyStart);
    let i = bodyStart;
    let segStart = bodyStart;
    let afterExpr = false;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '$' && src[i + 1] === '{') {
        out += cleanSegment(src.slice(segStart, i), afterExpr, true);
        const end = skipExpr(src, i + 2);
        out += src.slice(i, end);
        i = segStart = end;
        afterExpr = true;
        continue;
      }
      if (ch === '`') {
        out += cleanSegment(src.slice(segStart, i), afterExpr, false);
        out += '`';
        i++;
        break;
      }
      i++;
    }
    last = i;
    marker.lastIndex = i;
  }
  return out + src.slice(last);
}
