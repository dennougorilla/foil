// Run with `npm test`. Verifies the build-time GLSL comment/whitespace stripper preserves
// preprocessor lines, template interpolations, and valid GLSL tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minifyGlslModule } from '../scripts/glslMin.ts';

test('strips comments and indentation inside /* glsl */ templates while keeping #directives and ${...}', () => {
  const input = [
    'const x = /* glsl */ `#version 300 es',
    '  // leading comment with \\`backtick\\`',
    '  #define FOO (1.0 + 2.0) // trailing comment',
    '  /* block',
    '     comment */',
    '  uniform float   uTime;',
    '  ${COMMON}',
    '  void main() {',
    '    float a = 1.0; // inline',
    '  }',
    '`;',
    'const keep = "// not glsl";',
  ].join('\n');

  const out = minifyGlslModule(input);
  assert.ok(out.includes('#version 300 es\n#define FOO (1.0 + 2.0)\n'), 'preprocessor directives stay on their own lines');
  assert.ok(out.includes('${COMMON}'), 'template interpolation preserved');
  assert.ok(!out.includes('leading comment'), 'line comments stripped');
  assert.ok(!out.includes('block'), 'block comments stripped');
  assert.ok(out.includes('const keep = "// not glsl";'), 'non-glsl strings untouched');
});

test('handles nested braces and strings inside ${...} interpolations', () => {
  const input = 'const s = /* glsl */ `\n  // c\n  ${a ? `${b}` : ""}\n  float x = 1.0;\n`;';
  const out = minifyGlslModule(input);
  assert.equal(out, 'const s = /* glsl */ `${a ? `${b}` : ""}\nfloat x=1.0;`;');
});
