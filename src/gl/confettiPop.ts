// CPU-side precomputation for Confetti's 24-piece popper burst (src/gl/finishes/supporter.ts).
// Every popper piece's position, spin, squash, shape, size and foil color depend only on the
// frame's uniforms (time, loop, card proportions, art window, tilt), never on fragment uv, so
// computing them once per draw avoids 24 trig/hash evaluations per pixel in the fragment shader.

export const CONFETTI_SHADER = 80;
export const CONFETTI_POP_COUNT = 24;

const fract = (x: number) => x - Math.floor(x);
const mod = (x: number, y: number) => x - y * Math.floor(x / y);
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

const f32 = Math.fround;
const fract32 = (x: number) => f32(x - Math.floor(x));

function hash12(px: number, py: number): number {
  let x = fract32(f32(f32(px) * f32(0.1031)));
  let y = fract32(f32(f32(py) * f32(0.1031)));
  let z = x;
  const c = f32(33.33);
  const d = f32(f32(f32(x * f32(y + c)) + f32(y * f32(z + c))) + f32(z * f32(x + c)));
  x = f32(x + d);
  y = f32(y + d);
  z = f32(z + d);
  return fract32(f32(f32(x + y) * z));
}

function hash22(px: number, py: number): [number, number] {
  let x = fract32(f32(f32(px) * f32(0.1031)));
  let y = fract32(f32(f32(py) * f32(0.103)));
  let z = fract32(f32(f32(px) * f32(0.0973)));
  const c = f32(33.33);
  const d = f32(f32(f32(x * f32(y + c)) + f32(y * f32(z + c))) + f32(z * f32(x + c)));
  x = f32(x + d);
  y = f32(y + d);
  z = f32(z + d);
  return [fract32(f32(f32(x + y) * z)), fract32(f32(f32(x + z) * y))];
}

function hsv2rgb(h: number, s: number, v: number): [number, number, number] {
  const pr = Math.abs(fract(h) * 6 - 3);
  const pg = Math.abs(fract(h + 2 / 3) * 6 - 3);
  const pb = Math.abs(fract(h + 1 / 3) * 6 - 3);
  return [
    v * mix(1, clamp(pr - 1, 0, 1), s),
    v * mix(1, clamp(pg - 1, 0, 1), s),
    v * mix(1, clamp(pb - 1, 0, 1), s),
  ];
}

function cfFoil(kind: number, h: number, lit: number): [number, number, number] {
  if (kind < 0.36) return [mix(0.78, 1.0, lit), mix(0.53, 0.93, lit), mix(0.14, 0.62, lit)];
  if (kind < 0.56) return [mix(0.64, 1.0, lit), mix(0.68, 1.0, lit), mix(0.76, 1.0, lit)];
  const [r, g, b] = hsv2rgb(fract(h * 5.3 + lit * 0.3), 0.72, 1.0);
  return [mix(r * 0.78, mix(r, 1.0, 0.3), lit), mix(g * 0.78, mix(g, 1.0, 0.3), lit), mix(b * 0.78, mix(b, 1.0, 0.3), lit)];
}

const cePeriod = (want: number, loop: number) => (loop > 0 ? loop / Math.max(1, Math.floor(loop / want + 0.5)) : want);
const ceCycle = (x: number, period: number, loop: number) => (loop > 0 ? mod(Math.floor(x), Math.max(1, Math.floor(loop / period + 0.5))) : Math.floor(x));

/**
 * Fills the packed uniform buffers for Confetti's 24 popper pieces and their bounding box.
 * Returns `fade` (0 when no popper is active).
 * - `popA`: `[cen.x, cen.y, cosRot, sinRot]`
 * - `popB`: `[squash, size, shape, h]`
 * - `popC`: `[foil.r, foil.g, foil.b, sheenPhase]`
 * - `box`: `[minX, minY, maxX, maxY]` (empty `minX > maxX` when `fade == 0`)
 */
export function fillConfettiPopper(
  time: number,
  loop: number,
  k: readonly [number, number],
  art: readonly [number, number, number, number],
  tilt: readonly [number, number],
  popA: Float32Array,
  popB: Float32Array,
  popC: Float32Array,
  box: Float32Array,
): number {
  const Pp = cePeriod(7.2, loop);
  const xp = (time + 0.22) / Pp;
  const tau = fract(xp) * Pp;
  const fade = 1 - smoothstep(1.7, 2.25, tau);
  if (fade <= 0) {
    box[0] = 1;
    box[1] = 1;
    box[2] = -1;
    box[3] = -1;
    return 0;
  }
  const side = mod(ceCycle(xp, Pp, loop), 2);
  const cornerX = mix(0.1, k[0] - 0.1, side);
  const cornerY = art[3] * k[1] - 0.03;
  const ax = side > 0.5 ? -0.65 : 0.65;
  const alen = Math.hypot(ax, -1);
  const aimX = ax / alen;
  const aimY = -1 / alen;
  const popDist = 1 - Math.exp(-tau * 6);
  const settle = Math.max(tau - 0.4, 0);
  const gravY = 0.07 * settle * settle;
  const swayAmt = 0.03 * smoothstep(0.3, 0.9, tau);
  const tau5 = tau * 5;
  const tiltDot = tilt[0] * 2.2 + tilt[1] * 1.6;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < CONFETTI_POP_COUNT; i++) {
    const [hhx, hhy] = hash22(i, 3 + side);
    const h = hash12(i, 9 + side);
    const aDir = (hhx - 0.5) * 1.2;
    const cd = Math.cos(aDir);
    const sd = Math.sin(aDir);
    // GLSL mat2(c, -s, s, c) * aim is column-major: [c*x + s*y, -s*x + c*y].
    const dirX = cd * aimX + sd * aimY;
    const dirY = -sd * aimX + cd * aimY;
    const reach = (0.3 + 0.55 * hhy) * popDist;
    const cenX = cornerX + dirX * reach + swayAmt * Math.sin(tau5 + h * 6.28);
    const cenY = cornerY + dirY * reach + gravY;

    const flip = Math.cos(tau * (5 + 5 * h) + h * 6);
    const squash = Math.max(Math.abs(flip), 0.18);
    const rotA = h * 6 + tau * (3 + 4 * h);
    const shape = hash12(i, 4 + side);
    const size = 0.016 + 0.01 * h;
    const kind = hash12(i, 6);
    const nx = hhx * 2 - 1;
    const ny = hhy * 2 - 1;
    const sLit = 0.5 + 0.5 * Math.sin((nx * tilt[0] + ny * tilt[1]) * 3.4 + h * 6.2831);
    const lit = mix(sLit * sLit, 0.5 + 0.5 * flip, 0.6);
    const [fr, fg, fb] = cfFoil(kind, h, lit);

    const o = i * 4;
    popA[o] = cenX;
    popA[o + 1] = cenY;
    popA[o + 2] = Math.cos(rotA);
    popA[o + 3] = Math.sin(rotA);
    popB[o] = squash;
    popB[o + 1] = size;
    popB[o + 2] = shape;
    popB[o + 3] = h;
    popC[o] = fr;
    popC[o + 1] = fg;
    popC[o + 2] = fb;
    popC[o + 3] = tiltDot + h * 6.28;

    const pad = 0.08;
    if (cenX - pad < minX) minX = cenX - pad;
    if (cenY - pad < minY) minY = cenY - pad;
    if (cenX + pad > maxX) maxX = cenX + pad;
    if (cenY + pad > maxY) maxY = cenY + pad;
  }

  box[0] = minX;
  box[1] = minY;
  box[2] = maxX;
  box[3] = maxY;
  return fade;
}
