// Run with `npm test`. Verifies startProgram caches active uniform locations on a plain object
// at link time (no Proxy trap per access, strips `[0]` on array uniforms, never re-queries GL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startProgram } from '../src/gl/gl.ts';

test('startProgram populates uniform locations once into a plain object without a Proxy', () => {
  const active = [
    { name: 'uPlate', size: 1, type: 0 },
    { name: 'uTextBox[0]', size: 3, type: 0 },
  ];
  let locCalls = 0;
  const fakeProg = {};
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    LINK_STATUS: 3,
    ACTIVE_UNIFORMS: 4,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    createProgram: () => fakeProg,
    attachShader: () => {},
    bindAttribLocation: () => {},
    linkProgram: () => {},
    getExtension: () => null,
    getProgramParameter: (_p: unknown, pname: number) => (pname === 4 ? active.length : true),
    getActiveUniform: (_p: unknown, i: number) => active[i],
    getUniformLocation: (_p: unknown, name: string) => {
      locCalls++;
      return { name };
    },
    getAttribLocation: () => 0,
  } as unknown as WebGL2RenderingContext;

  const p = startProgram(gl, '', '', 'aPos').get();
  // Active uniforms are resolved eagerly once at link time.
  assert.equal(locCalls, 2);
  assert.deepEqual(p.u.uPlate, { name: 'uPlate' });
  assert.deepEqual(p.u.uTextBox, { name: 'uTextBox' });
  // Inactive uniform lookup returns undefined without querying WebGL again.
  assert.equal(p.u.uDoesNotExist, undefined);
  assert.equal(locCalls, 2);
});
