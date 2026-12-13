// Ablaze: stylized pixel-art game flames rising from the bottom edge and licking up both sides
// of the frame in four stepped color bands, embossed as raised metallic foil-ink over a dead-matte
// charred soot rim, with cast pixel shadows, 2-plane parallax, sweeping specular peaks, rhythmic
// bellows accents and dramatic directional tilt events. Spliced into the Light pack's card shader.
import type { Program } from './gl';
import type { CardDraw } from './renderers';

export const ABLAZE_SHADER = 122;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Tracks how fast the main card is tilted or tossed on the live stage so rapid movement makes the
 * fire roar up taller and brighter, then settle smoothly. Gentle idle sway stays below the deadzone
 * so the untouched stage and exported loops match; exports and reduced motion stay at 0.
 */
export class AblazeTracker {
  private stoke = 0;
  private prev: { t: number; x: number; y: number; rx: number; ry: number; rz: number; tx: number; ty: number } | null = null;
  private readonly live: boolean;

  constructor(live: boolean) {
    this.live = live;
  }

  sample(t: number, x: number, y: number, rx: number, ry: number, rz: number, tx: number, ty: number, still: boolean): number {
    if (!this.live || still) {
      this.stoke = 0;
      this.prev = null;
      return 0;
    }
    const p = this.prev;
    if (!p || t - p.t > 0.3) {
      this.prev = { t, x, y, rx, ry, rz, tx, ty };
      return this.stoke;
    }
    const dt = t - p.t;
    if (dt < 1 / 240) return this.stoke;
    const moveSpeed = Math.hypot(x - p.x, y - p.y) / dt;
    const rotSpeed = Math.hypot(rx - p.rx, ry - p.ry, (rz - p.rz) * 0.7) / dt;
    const tiltSpeed = Math.hypot(tx - p.tx, ty - p.ty) / dt;
    this.prev = { t, x, y, rx, ry, rz, tx, ty };

    // Deadzone keeps gentle idle motions (Sway, Float) at 0; flicks, tosses and fast sweeps cross it.
    const energy = moveSpeed * 0.42 + rotSpeed * 0.38 + tiltSpeed * 0.24;
    const kick = Math.max(0, energy - 0.9);
    this.stoke *= Math.exp(-dt / 0.75);
    if (kick > 0) this.stoke = clamp(this.stoke + kick * dt * 3.0, 0, 1.15);
    if (this.stoke < 0.004) this.stoke = 0;
    return this.stoke;
  }

  bind(p: Program, d: CardDraw, gl: WebGL2RenderingContext): void {
    const main = d.plate !== false && d.edition === ABLAZE_SHADER;
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const val = main
      ? this.sample(performance.now() / 1000, d.cx / Math.max(d.h, 1), d.cy / Math.max(d.h, 1), d.rx, d.ry, d.rz, d.tilt[0], d.tilt[1], still)
      : 0;
    gl.uniform1f(p.u.uAblazeStoke, val);
  }
}

export const ABLAZE_GLSL = /* glsl */ `
uniform float uAblazeStoke;

// Quantizes a desired cycle period so exported loops (uLoop > 0) hold an exact whole number of cycles.
float abPeriod(float want) {
  return uLoop > 0.0 ? uLoop / max(1.0, floor(uLoop / want + 0.5)) : want;
}

// 2D value noise periodic along Y with integer period py, so scrolling by ph * py loops seamlessly.
float abNoiseY(vec2 p, float py) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float y0 = mod(i.y, py), y1 = mod(i.y + 1.0, py);
  return mix(
    mix(hash12(vec2(i.x, y0)), hash12(vec2(i.x + 1.0, y0)), u.x),
    mix(hash12(vec2(i.x, y1)), hash12(vec2(i.x + 1.0, y1)), u.x),
    u.y
  );
}

// How high each side rail climbs (0..1 of card height), shared by the side flames and side underlight.
float abSideClimb(float side, float tx, float upSurge, float downCrown, float beat) {
  return clamp(0.64 + side * tx * 0.44 + downCrown * 0.38 - upSurge * 0.20 + 0.10 * beat + 0.22 * uAblazeStoke, 0.24, 1.03);
}

// Flame intensity field at pixel-quantized short-side coordinates pq.
float abFlameField(vec2 pq, float ph, float roar, float beat, vec2 t) {
  float tau = ph * 6.2831853;
  float capY = min(uCardK.y, 1.25);
  float u = clamp(pq.x / uCardK.x, 0.0, 1.0);
  float dBot = max(uCardK.y - 0.012 - pq.y, 0.0);
  float dTop = max(pq.y - 0.012, 0.0);
  float upFrac = clamp(dBot / max(uCardK.y - 0.024, 0.2), 0.0, 1.0);

  float tx = clamp(t.x, -1.15, 1.15);
  float ty = clamp(t.y, -1.15, 1.15);
  float upSurge = max(ty, 0.0);
  float downCrown = max(-ty, 0.0);
  float lean = tx * 0.58;

  // ---- 1. Chunky full-bellied bottom flame tongues + solid full-width coal bed ----
  float cornerLift = 0.20 * pow(abs(u - 0.5) * 2.0, 2.2);
  float centerBell = 1.0 - smoothstep(0.0, 0.48, abs(u - 0.5));
  float draftSlope = clamp(1.0 + tx * (u - 0.5) * 1.25, 0.58, 1.68);
  float pitchProfile = 1.0 + upSurge * (0.68 * centerBell + 0.14) - downCrown * (0.26 * centerBell - 0.34 * cornerLift);
  float pulseK = 1.0 + 0.16 * beat + 0.38 * uAblazeStoke;

  // Continuous burning coal bed welded across 100% of the bottom edge (fiery orange on leeward corner, white-hot on windward!).
  float windWarm = clamp(0.5 + tx * (u - 0.5) * 1.5, 0.0, 1.0);
  float bedH = (0.058 + 0.022 * roar + 0.030 * cornerLift) * capY * clamp(draftSlope, 0.85, 1.30);
  float hb = mix(0.62, 0.88, windWarm) + 0.08 * roar * windWarm + 0.06 * beat - (dBot / max(bedH, 0.024)) * 0.50;

  const float COLS = 7.0;
  float splay = downCrown * (u - 0.5) * 0.36;
  float xBase = pq.x - (lean + splay) * dBot * 0.90;
  float cid = floor(xBase * COLS);
  for (int i = -1; i <= 1; i++) {
    float id = cid + float(i);
    float h1 = hash12(vec2(id, 3.1));
    float h2 = hash12(vec2(id, 9.7));
    float h3 = hash12(vec2(id, 17.3));
    float xc = (id + 0.5 + (h1 - 0.5) * 0.28) / COLS;

    float dance = 0.74 + 0.18 * sin(tau + h1 * 6.2831853) + 0.14 * sin(tau * 2.0 + h2 * 6.2831853);
    float tall = (0.165 + 0.075 * h3 + cornerLift * 0.12) * capY * dance * pulseK * draftSlope * clamp(pitchProfile, 0.65, 1.82);
    float prog = dBot / max(tall, 0.03);
    if (prog > 1.28) continue;

    float whip = sin(dBot * 17.0 - tau * 2.0 + h2 * 6.2831853) * (0.008 + 0.018 * clamp(prog, 0.0, 1.0));
    float dx = abs(xBase - (xc + whip));
    // Fat, chunky wedge profile (pow 1.45) so tongues never thin out into 1px diagonal needles!
    float w0 = (0.098 + 0.026 * h2) * (1.0 + 0.26 * roar + 0.16 * upSurge * centerBell);
    float halfW = w0 * max(1.0 - pow(clamp(prog, 0.0, 1.0), 1.45), 0.12);

    float rNorm = clamp(dx / max(halfW, 0.004), 0.0, 1.6);
    float spine = 1.0 - rNorm * rNorm * 0.60 - rNorm * 0.40;
    // Main tongue tapers cleanly to 0 at prog = 0.95; detached chunky wisp puffs above a crisp gap!
    float mainTaper = 1.0 - smoothstep(0.72, 0.96, prog);
    float body = (spine * 0.64 + (1.0 - prog) * 0.56 - 0.05 + (0.15 * roar + 0.08 * beat) * (1.0 - clamp(prog, 0.0, 1.0))) * mainTaper;

    // Crisp 2-3 px diamond/teardrop detached pixel wisp at fixed short-side size (never balloons!).
    float puffOn = smoothstep(0.38, 0.78, sin(tau * 2.0 + h3 * 6.2831853));
    float wy = dBot - (tall * 0.98 + 0.022 + 0.020 * puffOn);
    float wispDiamond = abs(dx) / 0.016 + abs(wy) / 0.028;
    float wisp = puffOn > 0.05 ? puffOn * (0.46 - 0.30 * wispDiamond) : -1.0;

    hb = max(hb, max(body, wisp));
  }
  float crk = abNoiseY(vec2(xBase * 15.0 + 5.1, dBot * 12.5 - ph * 6.0), 6.0);
  hb += (crk - 0.5) * 0.13;

  // ---- 2. Asymmetric side-frame eruptions (Left vs Right tilt flip!) ----
  float dL = max(pq.x - 0.012, 0.0);
  float dR = max(uCardK.x - 0.012 - pq.x, 0.0);
  float hs = -2.0;
  if (dL < 0.26 || dR < 0.26) {
    float side = dL < dR ? -1.0 : 1.0;
    float dS = dL < dR ? dL : dR;
    float seed = side < 0.0 ? 13.7 : 59.3;
    float sideDrive = side * tx * 0.44;
    float climb = abSideClimb(side, tx, upSurge, downCrown, beat);
    // Keep at least a low corner root at the bottom of both side rails so corners stay whole!
    float env = max(pow(clamp(1.0 - upFrac / climb, 0.0, 1.0), 0.56), smoothstep(0.14, 0.0, upFrac) * 0.55);
    if (env > 0.16) {
      float tipGate = smoothstep(0.18, 0.44, env);
      float sideBoost = clamp(1.0 + sideDrive * 1.40 + downCrown * 0.35, 0.72, 2.02);
      // Always span at least the 0.050 frame rail width so no thin white paper sliver is trapped next to the art bezel!
      float railW = max(0.050, (0.050 + 0.016 * roar) * sideBoost * smoothstep(0.08, 0.45, env));
      hs = (0.64 + 0.22 * max(sideDrive, 0.0) + 0.12 * roar) * tipGate - (dS / railW) * 0.62;

      const float SCOLS = 6.5;
      float yScroll = dBot * SCOLS - ph * 4.0;
      float rid = floor(yScroll);
      for (int j = -1; j <= 1; j++) {
        float rIdx = rid + float(j);
        float mIdx = mod(rIdx, 4.0);
        float sh1 = hash12(vec2(mIdx, seed));
        float sh2 = hash12(vec2(mIdx, seed + 7.1));
        float yc = (rIdx + 0.5 + (sh1 - 0.5) * 0.26) / SCOLS;
        float barbW = (0.066 + 0.032 * sh2 + 0.024 * roar) * sideBoost * env;
        float pIn = dS / max(barbW, 0.014);
        if (pIn > 1.20) continue;
        float yAt = yc + ph * (4.0 / SCOLS);
        float dy = (dBot - yAt) - pIn * 0.048;
        float halfH = (0.068 + 0.020 * sh1) * max(1.0 - pow(clamp(pIn, 0.0, 1.0), 1.35), 0.14);
        float rS = clamp(abs(dy) / max(halfH, 0.006), 0.0, 1.5);
        float barb = (1.0 - rS * rS * 0.58 - rS * 0.42) * 0.62 + (1.0 - pIn) * 0.52 - 0.08
                   + (0.18 * max(sideDrive, 0.0) + 0.10 * downCrown) * (1.0 - pIn);
        hs = max(hs, barb * smoothstep(0.18, 0.36, env));
      }
      float scrk = abNoiseY(vec2(dS * 15.0 + seed, dBot * 12.0 - ph * 8.0), 8.0);
      hs += (scrk - 0.5) * 0.12;
    }
  }

  // ---- 3. Top-frame Crown Blaze event when tilted Down (smoothly tapered, no corner blocks!) ----
  float ht = -2.0;
  if (downCrown > 0.12 && dTop < 0.18) {
    float cornerWrap = mix(pow(abs(u - 0.5) * 2.0, 1.3), 1.0, smoothstep(0.32, 0.82, downCrown));
    // Only wrap inward from corners whose side rail has climbed to the top!
    float topSideGate = mix(
      smoothstep(0.82, 0.98, abSideClimb(-1.0, tx, upSurge, downCrown, beat)),
      smoothstep(0.82, 0.98, abSideClimb(1.0, tx, upSurge, downCrown, beat)),
      smoothstep(0.15, 0.85, u)
    );
    float crownReach = (0.072 + 0.064 * downCrown) * cornerWrap * topSideGate;
    float cn = abNoiseY(vec2(pq.x * 11.0 + 31.4, dTop * 10.0 + ph * 4.0), 4.0);
    float cLick = 0.55 + 0.65 * pow(cn, 0.85);
    float crownFade = smoothstep(0.008, 0.032, crownReach) * smoothstep(0.12, 0.36, downCrown);
    ht = mix(-2.0, (0.74 + 0.18 * downCrown) - dTop / max(crownReach * cLick, 0.012), crownFade);
  }

  float hSideTop = max(hs, ht);
  return max(hb, hSideTop) + 0.14 * clamp(min(hb + 0.18, hSideTop + 0.18), 0.0, 0.55);
}

vec3 ablaze(vec3 c, vec2 uv, vec2 t, float lod, vec3 m) {
  vec2 ruv = tuneFaceUv(uv);
  float art = m.r;

  float tiltMag = length(t);
  float tiltRoar = smoothstep(0.14, 0.75, tiltMag);
  float roar = clamp(tiltRoar * 0.92 + uAblazeStoke * 0.95, 0.0, 1.30);
  float tx = clamp(t.x, -1.15, 1.15);
  float ty = clamp(t.y, -1.15, 1.15);
  float upSurge = max(ty, 0.0);
  float downCrown = max(-ty, 0.0);
  float lean = tx * 0.58;

  // Seamless loop clock with 2-beat rhythmic bellows accent per cycle; holds still at uTime = 0.
  float P = abPeriod(1.2);
  float ph = fract(uTime / P + 0.17);
  float tau = ph * 6.2831853;
  float beat = pow(0.5 + 0.5 * cos(tau * 2.0 - 0.7), 3.2);

  // Square pixel grid matching FOIL's pixel art and card back on any card shape.
  float px = uDot > 0.5 ? uDot : clamp(floor(76.0 / max(uTScale, 0.35) + 0.5), 36.0, 140.0);
  vec2 grid = floor(px * uCardK + 0.5);
  vec2 cell = floor(ruv * grid);
  vec2 puv = (cell + 0.5) / grid;
  vec2 pq0 = puv * uCardK;

  // Raised foil flame plane shifts in 3D parallax over the picture while staying welded at the frame edges.
  float outerDist = min(min(pq0.x, uCardK.x - pq0.x), min(pq0.y, uCardK.y - pq0.y));
  float parMask = smoothstep(0.058, 0.13, outerDist);
  vec2 parFlame = floor(t * vec2(1.5, 1.2) * parMask + 0.5) * (uCardK / grid);
  vec2 pq = pq0 - parFlame;

  // ---- 1. Heat shimmer in the air just above the flames (art window only) ----
  float dArtBot = max(uArt.w * uCardK.y - ruv.y * uCardK.y, 0.0);
  float dArtSide = min(max(ruv.x - uArt.x, 0.0), max(uArt.z - ruv.x, 0.0)) * uCardK.x;
  float capY = min(uCardK.y, 1.25);
  float upFrac0 = clamp((uCardK.y - 0.012 - pq0.y) / max(uCardK.y - 0.024, 0.2), 0.0, 1.0);
  float climbL = abSideClimb(-1.0, tx, upSurge, downCrown, beat);
  float climbR = abSideClimb(1.0, tx, upSurge, downCrown, beat);
  float sideActive = ruv.x < 0.5 ? smoothstep(climbL + 0.04, climbL - 0.14, upFrac0)
                                 : smoothstep(climbR + 0.04, climbR - 0.14, upFrac0);

  float shimmerBand = smoothstep(0.36 * capY * (1.0 + 0.45 * roar), 0.03 * capY, dArtBot)
                    * smoothstep(0.0, 0.04 * capY, dArtBot);
  shimmerBand = max(shimmerBand, smoothstep(0.11, 0.015, dArtSide) * sideActive * 0.75);
  vec3 pic = c;
  if (art > 0.5 && shimmerBand > 0.01) {
    float wave = sin(pq0.y * 56.0 - tau * 2.0 + pq0.x * 21.0) + 0.5 * sin(pq0.y * 92.0 - tau * 3.0 - pq0.x * 33.0);
    vec2 off = vec2(wave, 0.3 * cos(pq0.x * 46.0 - tau * 2.0)) * (0.0036 + 0.0026 * roar) * shimmerBand / uCardK;
    vec2 suv = clamp(ruv + off, uArt.xy + 0.002, uArt.zw - 0.002);
    vec4 sh = textureLod(uFace, suv, lod);
    if (sh.a > 0.5) pic = mix(c, sh.rgb / sh.a, art);
  }

  // ---- 2. Dynamic range on the picture: real dark away from firelight + height-matched warm underlight ----
  if (art > 0.5) {
    float u = clamp(pq0.x / uCardK.x, 0.0, 1.0);
    float dirBias = clamp(1.0 + tx * (u - 0.5) * 1.10, 0.60, 1.60);
    float flicker = (0.86 + 0.14 * beat) * (0.85 + 0.22 * abNoiseY(vec2((pq0.x - lean * 0.1) * 7.0 + 2.3, -ph * 3.0), 3.0));
    float glowH = (0.33 + 0.20 * upSurge + 0.14 * roar) * capY * flicker * dirBias;
    float under = pow(clamp(1.0 - dArtBot / max(glowH, 0.05), 0.0, 1.0), 1.8);

    // Side underlight strictly follows the actual height of each burning side rail (never stripes the upper sky!).
    float dArtL = max(ruv.x - uArt.x, 0.0) * uCardK.x;
    float dArtR = max(uArt.z - ruv.x, 0.0) * uCardK.x;
    float maskL = smoothstep(climbL + 0.03, climbL - 0.18, upFrac0);
    float maskR = smoothstep(climbR + 0.03, climbR - 0.18, upFrac0);
    float glowL = pow(clamp(1.0 - dArtL / (0.08 + 0.11 * max(-tx, 0.0) + 0.04 * downCrown), 0.0, 1.0), 2.1) * maskL;
    float glowR = pow(clamp(1.0 - dArtR / (0.08 + 0.11 * max(tx, 0.0) + 0.04 * downCrown), 0.0, 1.0), 2.1) * maskR;
    float warmK = clamp(max(under, max(glowL, glowR) * 0.68), 0.0, 1.0);
    warmK = floor(warmK * 12.0 + 0.5) / 12.0;

    float picL = luma(pic);
    pic *= mix(1.0, 0.84, (1.0 - warmK) * (1.0 - smoothstep(0.15, 0.65, picL)) * (0.30 + 0.45 * roar));
    vec3 warmGlow = mix(vec3(0.96, 0.28, 0.04), vec3(1.0, 0.74, 0.18), warmK);
    pic = mix(pic, pic * vec3(1.10, 0.87, 0.58), warmK * 0.55 * smoothstep(0.35, 0.9, picL));
    pic = screen(pic, warmGlow * warmK * (0.38 + 0.22 * roar));
    pic += vec3(1.0, 0.52, 0.08) * warmK * warmK * (0.22 + 0.14 * roar) * (1.0 - 0.6 * picL);
  }

  // ---- 3. High-parallax floating gold-foil pixel embers (faceted glints + attached 1px drop shadow) ----
  vec3 target = pic;
  if (art > 0.5 && ruv.y < uArt.w) {
    float Pe = abPeriod(2.4);
    float pfe = fract(uTime / Pe + 0.37);
    float picL = luma(pic);
    vec2 parEmber = t * vec2(0.036, 0.028);
    vec2 epq = pq0 - floor(parEmber * px + 0.5) / px;
    vec2 eGridCell = floor((epq / uCardK) * grid);

    for (int l = 0; l < 2; l++) {
      float fl = float(l);
      float C = fl < 0.5 ? 6.0 : 8.8;
      vec2 eq = vec2(epq.x - lean * dArtBot * 0.72, epq.y);
      vec2 gq = eq * C;
      float cx = floor(gq.x);
      float rows = 2.0 + floor(hash12(vec2(cx, fl * 11.0 + 3.0)) * 2.0);
      float row = floor(gq.y + pfe * rows);
      vec2 id = vec2(cx, mod(row, rows) + fl * 31.0);
      float spawn = hash12(id + 5.7);
      if (spawn > mix(0.42, 0.76, clamp(roar + 0.25 * beat, 0.0, 1.0))) continue;

      float h = hash12(id + 11.3);
      float hX = hash12(id + 23.9);
      float swayPh = 6.2831853 * (pfe * (1.0 + floor(h * 2.0)) + h);
      float wander = (hX - 0.5) * 0.48 + 0.19 * sin(swayPh);
      vec2 cen = vec2(cx + 0.5 + wander, row + 0.5 - pfe * rows) / C;
      cen.x += lean * dArtBot * 0.72;

      float artH = max((uArt.w - uArt.y) * uCardK.y, 0.2);
      float rise = (uArt.w * uCardK.y - cen.y) / artH;
      float pitchLift = 1.0 + upSurge * 0.32;
      float maxRise = (fl < 0.5 ? 0.56 : 0.86) * (0.42 + 0.58 * hash12(id + 17.1)) * (1.0 + 0.28 * roar) * pitchLift;
      if (rise < 0.02 || rise > maxRise) continue;
      float age = rise / maxRise;

      vec2 eNorm = hash22(id + 41.7) * 2.0 - 1.0;
      float glint = pow(0.5 + 0.5 * cos(dot(eNorm, t) * 4.6 + h * 6.2831853 + tau), 5.0);

      vec2 eCell = floor((cen / uCardK) * grid);
      vec2 dc = eGridCell - eCell;

      bool chunky = fl < 0.5 && age < 0.36 && h > 0.32;
      bool streak = !chunky && ((fl < 0.5 && age < 0.64) || (fl > 0.5 && age < 0.34));
      bool onCore = chunky ? (dc.x >= 0.0 && dc.x < 1.5 && dc.y >= 0.0 && dc.y < 1.5 && (dc.x < 0.5 || dc.y < 0.5))
                           : (abs(dc.x) < 0.5 && abs(dc.y) < 0.5);
      bool onBody = (chunky && dc.x > 0.5 && dc.x < 1.5 && dc.y > 0.5 && dc.y < 1.5)
                 || (streak && abs(dc.x) < 0.5 && dc.y > 0.5 && dc.y < 1.5);
      // Directly attached 1px drop-shadow below the ember (never looks like a detached grey dot on white sky!).
      float tailY = chunky || streak ? 2.0 : 1.0;
      bool onShadow = (chunky ? (dc.x >= 0.0 && dc.x < 1.5) : (abs(dc.x) < 0.5)) && abs(dc.y - tailY) < 0.5;

      if (onCore) {
        vec3 spark = age < 0.34 ? vec3(1.0, 0.96, 0.62) : age < 0.68 ? vec3(1.0, 0.56, 0.07) : vec3(0.92, 0.18, 0.09);
        if (picL > 0.72 && age < 0.34) spark = vec3(1.0, 0.62, 0.06);
        spark += vec3(0.55, 0.52, 0.45) * glint;
        target = spark;
      } else if (onBody) {
        target = (age < 0.36 ? vec3(1.0, 0.52, 0.06) : vec3(0.86, 0.16, 0.08)) + vec3(0.35, 0.30, 0.20) * glint;
      } else if (onShadow) {
        target = mix(target, target * vec3(0.42, 0.24, 0.22), mix(0.45, 0.72, smoothstep(0.4, 0.85, picL)));
      }
    }
  }

  // ---- 4. Raised Foil-Ink Pixel Flame Bands + Blackbody Gold Shading + Cast Drop Shadow ----
  const float TH_RED = 0.18;
  const float TH_ORG = 0.53;
  const float TH_COR = 0.88;

  float H = abFlameField(pq, ph, roar, beat, t);
  float coreCut = TH_COR - 0.17 * clamp(roar, 0.0, 1.15);
  float orgCut = TH_ORG - 0.07 * clamp(roar, 0.0, 1.15);

  vec2 stepQ = uCardK / grid;
  vec2 lightVec = normalize((uLight - ruv) * uCardK + vec2(-0.18, -0.26) + t * 0.42);
  vec2 bevelStep = clamp(floor(lightVec * 1.45 + 0.5), -1.0, 1.0) * stepQ;
  vec2 shadowStep = clamp(floor(-lightVec * 2.0 + 0.5), -2.0, 2.0) * stepQ;

  int band = 0; // 0 none, 1 dead-matte dark soot rim, 2 red foil, 3 orange foil, 4 white-yellow core foil
  if (H >= coreCut) band = 4;
  else if (H >= orgCut) band = 3;
  else if (H >= TH_RED) band = 2;
  else if (H > -0.45) {
    float hN = max(
      max(abFlameField(pq + vec2(stepQ.x, 0.0), ph, roar, beat, t), abFlameField(pq - vec2(stepQ.x, 0.0), ph, roar, beat, t)),
      max(abFlameField(pq + vec2(0.0, stepQ.y), ph, roar, beat, t), abFlameField(pq - vec2(0.0, stepQ.y), ph, roar, beat, t))
    );
    if (hN >= TH_RED) band = 1;
  }

  // Cast pixel drop-shadow from the raised flame sheet onto the recessed picture & frame behind it.
  if (band == 0 && H > -0.75) {
    float hCast = abFlameField(pq + shadowStep, ph, roar, beat, t);
    if (hCast >= TH_RED) {
      target *= mix(0.66, 0.54, art);
    }
  }

  if (band == 1) {
    // Band 1: Dead-matte charred soot pixel rim — real dark, absorbs light, zero specular!
    target = vec3(0.13, 0.02, 0.05);
  } else if (band >= 2) {
    // Sweeping metallic-foil flare band across the flames as the card tilts.
    float sweepPhase = dot(pq, vec2(0.78, 0.62)) * 7.2 - (tx * 4.4 + ty * 3.4);
    float foilBand = pow(0.5 + 0.5 * cos(sweepPhase), 2.6);
    float foilGlint = pow(0.5 + 0.5 * cos(sweepPhase * 1.5 + 0.4), 12.0);
    float cellHash = hash12(cell + 19.3);
    float facetPop = step(0.68, cellHash) * pow(0.5 + 0.5 * cos(dot(hash22(cell) * 2.0 - 1.0, t) * 5.2 + cellHash * 6.2831853), 6.0);

    // True blackbody / molten-gold foil color curves (never muddy olive-khaki when shaded!):
    // Core shifts between warm molten gold off-band and incandescent lemon-white on-band;
    // Orange shifts between deep fiery vermilion-orange and bright tangerine-gold;
    // Red shifts between deep jewel ruby-crimson and vivid scarlet!
    vec3 loCol = band == 4
      ? vec3(1.0, 0.80, 0.18)
      : band == 3
        ? vec3(0.95, 0.38, 0.03)
        : vec3(0.70, 0.08, 0.07);
    vec3 hiCol = band == 4
      ? vec3(1.02, 0.94, 0.48)
      : band == 3
        ? vec3(1.04, 0.64, 0.12)
        : vec3(0.98, 0.24, 0.10);
    vec3 flame = mix(loCol, hiCol, foilBand);

    // Pixel-stepped micro-relief: light-facing ridges blaze brighter than white; away-facing shelves deepen warmly!
    float hToward = abFlameField(pq + bevelStep, ph, roar, beat, t);
    int bToward = hToward >= coreCut ? 4 : hToward >= orgCut ? 3 : hToward >= TH_RED ? 2 : 1;
    float bevelHi = bToward < band ? 1.0 : 0.0;
    float bevelLo = bToward > band ? 1.0 : 0.0;

    if (bevelLo > 0.5) {
      flame = band == 4 ? mix(flame, vec3(0.98, 0.62, 0.08), 0.45) : flame * vec3(0.80, 0.68, 0.68);
    }
    float specPeak = bevelHi * (0.22 + 0.28 * foilBand) + foilGlint * (0.28 + 0.22 * roar) + facetPop * (0.24 + 0.32 * foilBand);
    // Warm golden specular bloom on the foil crest, hitting pure white only on sharp 1px ridges & facet glints.
    flame += vec3(1.0, 0.90, 0.52) * (foilGlint * (0.24 + 0.18 * roar)) + vec3(1.0, 0.97, 0.86) * (specPeak - foilGlint * (0.24 + 0.18 * roar));

    target = flame;
  }

  // ---- 5. Nameplate text, rarity diamonds & message legibility protection ----
  if (uPlate > 0.5) {
    float plateSpan = (1.0 - uArt.w) * uCardK.y;
    float stockY = plateSpan > 0.08 ? uArt.w + 0.022 / uCardK.y : uTextStockY;
    vec3 stock = textureLod(uFace, vec2(0.5, stockY), 0.0).rgb;
    bool lightStock = luma(stock) > 0.5;
    vec3 rimCol = lightStock ? vec3(1.0, 0.95, 0.68) : vec3(0.14, 0.02, 0.05);

    int tf = textField(ruv);
    if (tf == 2 || (tf >= 0 && uTextStyles[tf] != 0)) {
      vec4 tm = texture(uTextMap, ruv);
      float glyph = tm.r;
      float halo = clamp(tm.g * 2.3 - glyph, 0.0, 1.0);
      if (band > 0 && halo > 0.02) target = mix(target, rimCol, halo * 0.9);
      if (glyph > 0.02) target = mix(target, c, smoothstep(0.02, 0.3, glyph));
    }

    float dBotFace = (1.0 - ruv.y) * uCardK.y;
    if (plateSpan > 0.08 && dBotFace > 0.040 && dBotFace < plateSpan - 0.024 && ruv.x > uArt.x + 0.004 && ruv.x < uArt.z - 0.004) {
      vec2 txStep = 1.6 / vec2(textureSize(uFace, 0));
      float d0 = length(c - stock);
      float dN = max(
        max(length(textureLod(uFace, ruv + vec2(txStep.x, 0.0), 0.0).rgb - stock), length(textureLod(uFace, ruv - vec2(txStep.x, 0.0), 0.0).rgb - stock)),
        max(length(textureLod(uFace, ruv + vec2(0.0, txStep.y), 0.0).rgb - stock), length(textureLod(uFace, ruv - vec2(0.0, txStep.y), 0.0).rgb - stock))
      );
      float onMark = smoothstep(0.07, 0.20, d0);
      float nearMark = smoothstep(0.09, 0.24, dN) * (1.0 - onMark);
      if (band > 0 && nearMark > 0.01) target = mix(target, rimCol, nearMark * 0.94);
      if (onMark > 0.01) target = mix(target, c, onMark);
    }
  }

  // Compensate for the core shader's frame softening (mix(0.7, 1.0, m.r) on layer 1) so the foil
  // flame bands keep their full richness and specular peaks on both the frame and the art window.
  float frameK = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  return c + (target - c) / frameK;
}
`;
