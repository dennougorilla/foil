// Supporter pack, for celebrations: Confetti, Snow Globe and Fireworks (the showpiece). See docs/packs.md.
// Shader indices: Snow Globe 60, Confetti 80, Fireworks 82.
import { SnowGlobe, SNOWGLOBE_GLSL, SNOWGLOBE_SHADER } from '../snowglobe';
import { CONFETTI_POP_COUNT, CONFETTI_SHADER, fillConfettiPopper } from '../confettiPop';
import type { FinishModule } from './types';

const GLSL = /* glsl */ `
// ---- Celebration finishes for birthday and greeting cards: Confetti (80) and Fireworks (82) ----
// Their motion runs on cycles that an exported loop holds a whole number of times, so a GIF or
// APNG closes on itself. Held still (uTime stays 0, or a PNG) each stops at a festive moment.
// Both keep the art readable and leave the name on the nameplate as it is.
uniform vec4 uCfPopBox;
uniform float uCfPopFade;
uniform vec4 uCfPopA[24];
uniform vec4 uCfPopB[24];
uniform vec4 uCfPopC[24];

// A period near \`want\` seconds that an exported loop holds a whole number of times (live: \`want\`).
float cePeriod(float want) { return uLoop > 0.0 ? uLoop / max(1.0, floor(uLoop / want + 0.5)) : want; }
// The cycle that \`x\` (counted in cycles) is in; an exported loop wraps it, so the loop repeats exactly.
float ceCycle(float x, float period) {
  return uLoop > 0.0 ? mod(floor(x), max(1.0, floor(uLoop / period + 0.5))) : floor(x);
}
mat2 ceRot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float ceSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0));
}
// A four-point twinkle of reach r around q.
float ceStar(vec2 q, float r) {
  vec2 a = abs(q);
  float rays = max(smoothstep(r * 0.09, 0.0, a.x) * smoothstep(r, 0.0, a.y), smoothstep(r * 0.09, 0.0, a.y) * smoothstep(r, 0.0, a.x));
  return rays + smoothstep(r * 0.3, 0.0, length(q)) * 0.6;
}

// Gold, silver or rainbow foil; \`lit\` 0..1 is how squarely the piece faces the light.
vec3 cfFoil(float kind, float h, float lit) {
  if (kind < 0.36) return mix(vec3(0.78, 0.53, 0.14), vec3(1.0, 0.93, 0.62), lit);
  if (kind < 0.56) return mix(vec3(0.64, 0.68, 0.76), vec3(1.0), lit);
  vec3 rb = hsv2rgb(vec3(fract(h * 5.3 + lit * 0.3), 0.72, 1.0));
  return mix(rb * 0.78, mix(rb, vec3(1.0), 0.3), lit);
}
// Lays a foil piece over col (\`d\`: its distance), with a sheen that slides across it as the card tilts.
vec3 cfLay(vec3 col, vec2 pq, float d, float size, float kind, float h, float lit, vec2 t, float aa, float alpha) {
  float sheen = smoothstep(0.55, 1.0, sin(dot(pq, vec2(0.8, 0.6)) / size * 1.6 + dot(t, vec2(2.2, 1.6)) + h * 6.28));
  vec3 foil = cfFoil(kind, h, lit) + vec3(1.0, 0.98, 0.92) * sheen * 0.35;
  return mix(col, foil, clamp(0.5 - d / aa, 0.0, 1.0) * alpha);
}
// Each piece leans its own way, so as the card tilts they flash one at a time.
float cfLit(vec2 n, float h, vec2 t) { return pow(0.5 + 0.5 * sin(dot(n, t) * 3.4 + h * 6.2831), 2.0); }
// Signed distance (card widths) to a piece centred at q, in its own frame: a square, a dot or a curled ribbon.
float cfShape(vec2 q, float shape, float size, float h) {
  if (shape < 0.42) {
    vec2 d = abs(q) - vec2(size, size * 0.75);
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }
  if (shape < 0.72) return length(q) - size * 0.72;
  float len = size * 2.4, f = 1.9 / size;
  float x = clamp(q.x, -len, len);
  float y = sin(x * f + h * 6.2831) * size * 0.42;
  float dy = cos(x * f + h * 6.2831) * size * 0.42 * f;
  return length(vec2(q.x - x, (q.y - y) / sqrt(1.0 + dy * dy))) - size * 0.22;
}

vec3 confetti(vec3 c, vec2 uv, vec2 t, float art) {
  vec2 q = uv * uCardK; // card widths of the short side
  float aa = max(fwidth(q.x), 0.0005) * 1.2;
  vec3 col = c;
  // Stuck to the card: a scatter, thinner over the middle of the picture where a message or a
  // face usually sits, and none on the nameplate. Shadows first, so they never land on a piece.
  const float G = 6.0;
  vec2 base = floor(q * G - 0.5);
  float shMul = 1.0;
  vec3 pcCol = vec3(0.0);
  float pcAlpha = 0.0;
  vec3 starAdd = vec3(0.0);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 cell = base + vec2(i, j);
    vec2 cen = (cell + 0.5 + (hash22(cell + 2.7) - 0.5) * 0.3) / G;
    vec2 dq = q - cen;
    if (max(abs(dq.x), abs(dq.y)) > 0.105) continue;
    vec2 cuv = tuneFaceUv(cen / uCardK);
    float mid = length((cuv - vec2(0.5, 0.42)) * uCardK);
    float dens = mix(0.22, 0.85, smoothstep(0.2, 0.56, mid)) * step(cuv.y, uArt.w - 0.0286);
    if (hash12(cell + 5.9) > dens) continue;
    float h = hash12(cell + 11.3);
    float shape = hash12(cell + 8.1);
    float size = shape < 0.72 ? 0.017 + 0.011 * h : 0.016 + 0.004 * h;
    float maxR = shape < 0.42 ? size * 1.26 : shape < 0.72 ? size * 0.73 : size * 2.7;
    float starR = size * 3.4;
    vec2 dqs = dq - vec2(0.004, 0.007);
    bool nearSh = dot(dqs, dqs) < (maxR + aa * 2.0) * (maxR + aa * 2.0);
    bool nearPc = dot(dq, dq) < (maxR + aa * 0.5) * (maxR + aa * 0.5);
    bool nearSt = abs(dq.x) < starR && abs(dq.y) < starR;
    if (!nearSh && !nearPc && !nearSt) continue;
    if (nearSh || nearPc) {
      mat2 R = ceRot(h * 18.85);
      if (nearSh) {
        // Lifted a hair off the card: a soft shadow down and to the right.
        float ds = cfShape(R * dqs, shape, size, h);
        shMul *= 1.0 - 0.32 * clamp(0.5 - ds / (aa * 4.0), 0.0, 1.0);
      }
      if (nearPc) {
        vec2 pq = R * dq;
        float d = cfShape(pq, shape, size, h);
        float a = clamp(0.5 - d / aa, 0.0, 1.0);
        if (a > 0.0) {
          float lit = cfLit(hash22(cell + 9.4) * 2.0 - 1.0, h, t);
          float sheen = smoothstep(0.55, 1.0, sin(dot(pq, vec2(0.8, 0.6)) / size * 1.6 + dot(t, vec2(2.2, 1.6)) + h * 6.28));
          pcCol = cfFoil(hash12(cell + 3.3), h, lit) + vec3(1.0, 0.98, 0.92) * sheen * 0.35;
          pcAlpha = a;
        }
      }
    }
    if (nearSt) {
      float st = ceStar(dq, starR);
      if (st > 0.0) {
        float lit = cfLit(hash22(cell + 9.4) * 2.0 - 1.0, h, t);
        starAdd += vec3(1.0, 0.97, 0.9) * pow(lit, 6.0) * st * 1.2;
      }
    }
  }
  col = mix(col * shMul, pcCol, pcAlpha) + starAdd;
  vec2 ruv = tuneFaceUv(uv);
  // Falling pieces slip behind the nameplate.
  float open = 1.0 - smoothstep(uArt.w - 0.0286, uArt.w - 0.0036, ruv.y);
  // Now and then a popper goes off from a bottom corner of the picture (the corner alternates live).
  float Pp = cePeriod(7.2);
  float xp = (uTime + 0.22) / Pp;
  float tau = fract(xp) * Pp; // seconds since the pop
  float side = mod(ceCycle(xp, Pp), 2.0);
  vec2 corner = vec2(mix(0.1, uCardK.x - 0.1, side), uArt.w * uCardK.y - 0.03);
  if (art > 0.0 && tau < 1.2) {
    vec2 dc = q - corner;
    if (max(abs(dc.x), abs(dc.y)) < 0.14) col += vec3(1.0, 0.88, 0.55) * exp(-tau * 9.0) * ceStar(dc, 0.14) * art;
  }
  if (open <= 0.0) return col;
  // Drifting down: two layers of pieces that sway, spin and flip as they fall. Each column falls
  // a whole number of its own rows a cycle and repeats every that many rows, so the loop closes.
  float pf = fract(uTime / cePeriod(4.8) + 0.37);
  for (int l = 0; l < 2; l++) {
    float fl = float(l);
    float C = fl < 0.5 ? 7.0 : 4.5;
    vec2 gq = q * C;
    float cx = floor(gq.x);
    float rows = 2.0 + floor(hash12(vec2(cx, fl * 7.0 + 1.0)) * 3.0);
    float row = floor(gq.y - pf * rows);
    vec2 id = vec2(cx, mod(row, rows) + fl * 31.0);
    if (hash12(id + 6.6) > 0.5) continue;
    float h = hash12(id + 4.4);
    float ph = 6.2831853 * (pf * (1.0 + floor(h * 2.0)) + h);
    vec2 cen = vec2(cx + 0.5 + 0.2 * sin(ph), row + 0.5 + pf * rows);
    vec2 dq = (gq - cen) / C;
    if (dot(dq, dq) > 0.0042) continue;
    float flip = cos(ph * 2.0 + h * 3.0);
    vec2 pq = ceRot(h * 12.0 + ph * (h > 0.5 ? 1.0 : -1.0)) * dq;
    float squash = max(abs(flip), 0.18);
    pq.x /= squash;
    float shape = hash12(id + 8.8);
    float size = (fl < 0.5 ? 0.013 : 0.019) * (0.85 + 0.3 * hash12(id + 1.9));
    float d = cfShape(pq, shape, size, h) * squash;
    if (d >= 0.5 * aa) continue;
    float lit = mix(cfLit(hash22(id + 2.2) * 2.0 - 1.0, h, t), 0.5 + 0.5 * flip, 0.6);
    col = cfLay(col, pq, d, size, hash12(id + 3.3), h, lit, t, aa, open);
  }
  if (uCfPopFade > 0.0 && q.x >= uCfPopBox.x && q.x <= uCfPopBox.z && q.y >= uCfPopBox.y && q.y <= uCfPopBox.w) {
    float alphaPop = uCfPopFade * open;
    for (int i = 0; i < 24; i++) {
      vec4 pa = uCfPopA[i];
      vec2 dq = q - pa.xy;
      if (dot(dq, dq) > 0.0062) continue;
      vec4 pb = uCfPopB[i];
      vec2 pq = vec2(pa.z * dq.x + pa.w * dq.y, -pa.w * dq.x + pa.z * dq.y);
      pq.x /= pb.x;
      float d = cfShape(pq, pb.z, pb.y, pb.w) * pb.x;
      if (d >= 0.5 * aa) continue;
      vec4 pc = uCfPopC[i];
      float sheen = smoothstep(0.55, 1.0, sin(dot(pq, vec2(0.8, 0.6)) / pb.y * 1.6 + pc.w));
      vec3 foil = pc.rgb + vec3(1.0, 0.98, 0.92) * sheen * 0.35;
      col = mix(col, foil, clamp(0.5 - d / aa, 0.0, 1.0) * alphaPop);
    }
  }
  return col;
}

// The sparkler's path round the frame (card widths): mid-frame on the sides and the top, and
// low on the nameplate, under the name.
// The centre and half size of the path: 0.039 in from the sides and the top, 0.03 from the bottom.
#define FW_C vec2(0.5 * uCardK.x, (uCardK.y + 0.009) * 0.5)
#define FW_H vec2(0.5 * uCardK.x - 0.039, (uCardK.y + 0.009) * 0.5 - 0.039)
const float FW_R = 0.045;
vec2 fwPath(float s) {
  float a = FW_H.x - FW_R, b = FW_H.y - FW_R, qr = 1.5707963 * FW_R;
  float d = fract(s) * (4.0 * a + 4.0 * b + 4.0 * qr);
  if (d < a) return FW_C + vec2(d, -FW_H.y);
  d -= a;
  if (d < qr) { float an = -1.5707963 + d / FW_R; return FW_C + vec2(a, -b) + FW_R * vec2(cos(an), sin(an)); }
  d -= qr;
  if (d < 2.0 * b) return FW_C + vec2(FW_H.x, -b + d);
  d -= 2.0 * b;
  if (d < qr) { float an = d / FW_R; return FW_C + vec2(a, b) + FW_R * vec2(cos(an), sin(an)); }
  d -= qr;
  if (d < 2.0 * a) return FW_C + vec2(a - d, FW_H.y);
  d -= 2.0 * a;
  if (d < qr) { float an = 1.5707963 + d / FW_R; return FW_C + vec2(-a, b) + FW_R * vec2(cos(an), sin(an)); }
  d -= qr;
  if (d < 2.0 * b) return FW_C + vec2(-FW_H.x, b - d);
  d -= 2.0 * b;
  if (d < qr) { float an = 3.1415927 + d / FW_R; return FW_C + vec2(-a, -b) + FW_R * vec2(cos(an), sin(an)); }
  return FW_C + vec2(-a + d - qr, -FW_H.y);
}

// Firework colours: gold, silver, crimson and jade.
vec3 fwColor(float i) {
  i = mod(i, 4.0);
  return i < 0.5 ? vec3(1.0, 0.74, 0.28) : i < 1.5 ? vec3(0.84, 0.9, 1.0) : i < 2.5 ? vec3(1.0, 0.2, 0.28) : vec3(0.16, 1.0, 0.68);
}

// What a spark's rim takes out of the picture under it: only the channels its colour lacks, so over
// a bright picture the rim is tinted the spark's own colour instead of going brown or grey.
vec3 fwInk(vec3 col) { return 1.0 - col * col; }

// How far a burst reaches towards angle a (y down), 0..1: hearts and stars bend the ring into their shape.
float fwReach(float kind, float a) {
  if (kind == 2.0) {
    // A polar heart, point down, with its notch at the burst point.
    float s = -sin(a), c = cos(a);
    return (s * sqrt(abs(c)) / (s + 1.4) - 2.0 * s + 2.0) * 0.25;
  }
  if (kind == 4.0) {
    // A five-pointed star, one point up: where the ray meets the edge from a tip to the next notch.
    const float SEG = 1.2566371;
    float f = abs(mod(a + 1.5707963 + SEG * 0.5, SEG) - SEG * 0.5);
    vec2 e = 0.4 * vec2(cos(SEG * 0.5), sin(SEG * 0.5)) - vec2(1.0, 0.0);
    return e.y / (cos(f) * e.y - sin(f) * e.x);
  }
  return 1.0;
}

// One firework bursting at \`cen\` (card widths), \`u\` cycles after the burst (below zero its rocket
// is still climbing). Kinds: 0 willow, 1 chrysanthemum, 2 heart, 3 peony, 4 star, 5 small bursts.
// Adds its light to \`light\`; \`shade\` gathers the soft, tinted rim around each spark that lets it read
// over a bright picture.
void fwBurst(vec2 q, vec2 cen, float R, float u, float seed, float kind, vec3 colA, vec3 colB, vec2 t, inout vec3 light, inout vec3 shade) {
  vec3 white = vec3(1.0, 0.96, 0.88);
  if (u < 0.0) {
    // The climb: a hot head slowing as it rises to the burst point, trailing a fading streak.
    float k = -u / 0.18;
    vec2 head = cen + vec2(0.012 * sin(k * 7.0 + seed), 0.6 * k * k);
    vec2 ba = vec2(0.0, 0.05 + 0.14 * k);
    vec2 qh = q - head;
    if (abs(qh.x) > 0.08 || qh.y < -0.08 || qh.y > ba.y + 0.08) return;
    float h = clamp(dot(qh, ba) / dot(ba, ba), 0.0, 1.0);
    float d = length(qh - ba * h);
    float fall = (1.0 - h) * (1.0 - h);
    float core = smoothstep(0.007, 0.002, length(qh));
    light += colA * (smoothstep(0.0045, 0.001, d) * fall + exp(-d / 0.01) * 0.2 * fall) + white * (core * 1.3 + smoothstep(0.002, 0.0, d) * fall * 0.6);
    shade = max(shade, smoothstep(0.014, 0.004, d) * fall * fwInk(colA));
    return;
  }
  vec2 off = q - cen;
  // The flash as it opens.
  float flash = exp(-u * 45.0);
  if (flash > 1e-4) {
    float r2 = dot(off, off);
    light += white * flash * (ceStar(off, 0.17) * 0.9 + exp(-r2 / 0.0025) * 0.9);
    shade = max(shade, vec3(flash * exp(-r2 / 0.012) * 0.45));
  }
  if (kind == 5.0) {
    // Small bursts: five little silver pops, one after another, that crackle out.
    for (int m = 0; m < 5; m++) {
      float fm = float(m);
      float um = u - fm * 0.045;
      if (um < 0.0 || um > 0.32) continue;
      vec2 om = off - (hash22(vec2(seed, fm)) - 0.5) * R * 1.5;
      float lm = 1.0 - smoothstep(0.12, 0.32, um);
      float om2 = dot(om, om);
      if (um < 0.2) light += white * exp(-um * 50.0) * exp(-om2 / 0.0012);
      if (om2 > R * R * 0.25) continue;
      float a = floor(atan(om.y, om.x) / 0.5235988 + 0.5) * 0.5235988;
      vec2 p = vec2(cos(a), sin(a)) * R * 0.32 * (1.0 - exp(-um * 18.0)) + vec2(0.0, 0.12 * um * um);
      float d = length(om - p);
      if (d > 0.09) continue;
      float crackle = step(0.3, hash12(vec2(a * 7.0 + fm * 13.0, floor(um * 80.0) + seed)));
      light += (colA * 1.2 + white * 0.3) * smoothstep(0.0045, 0.0012, d) * lm * crackle + colA * exp(-d / 0.012) * 0.12 * lm;
      shade = max(shade, smoothstep(0.012, 0.004, d) * lm * crackle * fwInk(colA));
    }
    return;
  }
  // Per kind: how hard it droops, how its trails are drawn, and when it fades.
  float grav = kind == 0.0 ? 0.62 : kind == 1.0 ? 0.25 : kind == 3.0 ? 0.18 : 0.06;
  float trail = kind == 0.0 ? 0.035 : kind == 1.0 ? 0.024 : 0.0; // cycles between trail samples; 0: grains only
  float fadeA = kind == 0.0 ? 0.45 : 0.3;
  float life = 1.0 - smoothstep(fadeA, kind == 0.0 ? 0.8 : 0.6, u);
  float sag = grav * u * u;
  float distC = length(off - vec2(0.0, sag * 0.5));
  // A faint wash of its colour bleeds round the burst while it burns, so it stands out over bright art.
  shade = max(shade, fwInk(colA) * life * 0.16 * smoothstep(R * 1.4, R * 0.3, distC));
  if (life <= 0.0 || distC > R * 1.15 + sag + 0.04) return;
  bool shaped = kind == 2.0 || kind == 4.0;
  float rays = shaped ? 40.0 : 36.0;
  float sector = 6.2831853 / rays;
  int samples = kind == 0.0 ? 10 : kind == 1.0 ? 7 : 2;
  float dt = trail > 0.0 ? trail : 0.02;
  // A willow's sparks keep drifting outwards as they fall, so their trails bend into arcs.
  float drag = kind == 0.0 ? 4.5 : 11.0;
  float crackleMix = smoothstep(fadeA - 0.15, fadeA + 0.05, u);
  float u60 = floor(u * 60.0) + seed;
  float u30 = floor(u * 30.0) + seed;
  for (int j = 0; j < 10; j++) {
    if (j >= samples) break;
    float uj = u - float(j) * dt;
    if (uj < 0.0) break;
    float sagJ = grav * uj * uj;
    float expJ = 1.0 - exp(-uj * drag);
    float sagN = sagJ, expN = expJ;
    if (trail > 0.0) {
      float un = min(uj + dt, u);
      sagN = grav * un * un;
      expN = 1.0 - exp(-un * drag);
    }
    vec2 v = off - vec2(0.0, sagJ);
    float vr = length(v);
    float dSag = sagN - sagJ;
    if (vr > R * 1.12 * expN + dSag + 0.09) continue;
    if (!shaped && vr < R * 0.8 * expJ - dSag - 0.09) continue;
    float fresh = 1.0 - float(j) / float(samples);
    // Older parts of a trail are thinner and dimmer.
    float taper = fresh * fresh;
    // Chrysanthemum tips turn colour halfway; a willow's trail cools to orange.
    vec3 col = mix(colA, colB, smoothstep(0.14, 0.3, uj));
    if (kind == 0.0) col = mix(col, vec3(1.0, 0.42, 0.08), 1.0 - fresh);
    vec3 inkCol = fwInk(col);
    float lw = 0.0008 + 0.0026 * taper;
    float a = atan(v.y, v.x) / sector - 0.5;
    float s0 = floor(a + 0.5);
    float alt = fract(a + 0.5) > 0.5 ? 1.0 : -1.0;
    for (int k = 0; k < 2; k++) {
      float i = mod(s0 + (k == 0 ? 0.0 : alt), rays);
      float hi = hash12(vec2(i, seed));
      // Each spark has its own size and brightness, so a burst never reads as a string of beads.
      float hs = hash12(vec2(i, seed + 11.0));
      float th = (i + 0.5 + (shaped ? 0.0 : (hi - 0.5) * 0.6)) * sector;
      float reach = shaped ? fwReach(kind, th) * (0.95 + 0.1 * hs) : 0.8 + 0.3 * hash12(vec2(seed, i + 7.0));
      vec2 dir = vec2(cos(th), sin(th)) * R * reach;
      vec2 pj = cen + vec2(0.0, sagJ) + dir * expJ;
      float d = length(q - pj);
      float line = trail > 0.0 ? ceSeg(q, pj, cen + vec2(0.0, sagN) + dir * expN) : 1.0;
      if (d > 0.09 && line > 0.08) continue;
      float bright = 0.45 + 1.1 * pow(hash12(vec2(i, seed + 13.0)), 2.0);
      float w = 0.0022 + 0.0068 * hs * (trail > 0.0 ? taper : 1.0);
      // Late on, the grains crackle on and off.
      float crackle = crackleMix > 0.0 ? mix(1.0, step(0.4, hash12(vec2(i * 13.0 + float(j), u60))), crackleMix) : 1.0;
      // A trail shows its head as a grain and only the odd glitter behind it.
      float on = trail <= 0.0 || j == 0 ? 1.0 : step(0.8, hash12(vec2(i * 7.0 + float(j), u30))) * 0.6;
      // Foil grains: each ray leans its own way and flashes as the card tilts.
      vec2 n = hash22(vec2(i, seed + 3.0)) * 2.0 - 1.0;
      float lit = 0.6 + 0.9 * pow(0.5 + 0.5 * sin(dot(n, t) * 3.0 + hi * 6.2831), 4.0);
      float grain = smoothstep(w, w * 0.25, d) * fresh * crackle * on * bright;
      float halo = exp(-d / 0.012) * 0.2 * fresh * bright * on;
      float rim = smoothstep(w * 3.0, w * 0.9, d) * fresh * crackle * on;
      if (trail > 0.0) {
        // The streak it burnt on its way to the next grain, thinning with age.
        grain += smoothstep(lw, lw * 0.3, line) * taper * (0.8 + 0.4 * bright);
        halo += exp(-line / 0.01) * 0.14 * taper;
        rim = max(rim, smoothstep(lw * 3.0, lw, line) * taper * 0.8);
      }
      light += (col * (grain * 1.2 + halo) + white * grain * 0.25 * fresh) * lit * life;
      shade = max(shade, rim * life * inkCol);
    }
  }
}

// The sparkler (senko hanabi) running round the frame: a hot bead, a long glowing fuse behind it
// and pine-needle sparks that crackle off it.
vec3 fwSparkler(vec2 q, float ps, float which, float pathDist, inout float soot) {
  float s = ps * 0.5 + which * 0.5 + 0.18;
  vec2 head = fwPath(s);
  float d = length(q - head);
  float fuseReach = 0.112 * (uCardK.x + uCardK.y) + 0.08;
  if (d > fuseReach) return vec3(0.0);
  vec3 add = vec3(1.0, 0.97, 0.85) * smoothstep(0.011, 0.004, d) + vec3(1.0, 0.5, 0.12) * exp(-d / 0.016) * 0.8;
  soot = max(soot, exp(-d / 0.04));
  // The burnt fuse glows on behind it, cooling from orange to deep red.
  if (pathDist < 0.08) {
    vec2 prev = head;
    for (int k = 1; k < 15; k++) {
      float age = float(k) / 15.0;
      vec2 p = fwPath(s - float(k) * 0.004);
      float e = ceSeg(q, p, prev);
      prev = p;
      float ember = (1.0 - age) * (1.0 - age);
      add += mix(vec3(1.0, 0.55, 0.15), vec3(0.8, 0.12, 0.04), age) * (smoothstep(0.003, 0.0008, e) * 1.1 + exp(-e / 0.01) * 0.12) * ember;
      soot = max(soot, smoothstep(0.012, 0.0, e) * (1.0 - age) * 0.5);
    }
  }
  // Shorter needles under the name.
  if (d < 0.09) {
    float reach = mix(1.0, 0.45, smoothstep(1.3, 1.36, head.y));
    float tick = floor(ps * 90.0);
    for (int k = 0; k < 6; k++) {
      vec2 hk = hash22(vec2(float(k) + which * 17.0, tick));
      if (hk.y < 0.25) continue;
      float an = hk.x * 6.2831853;
      vec2 dir = vec2(cos(an), sin(an));
      float len = (0.025 + 0.055 * hk.y) * reach;
      float e = ceSeg(q, head + dir * 0.01, head + dir * len);
      vec2 mid = head + dir * len * 0.6;
      e = min(e, ceSeg(q, mid, mid + ceRot(hk.y > 0.6 ? 0.7 : -0.7) * dir * len * 0.4));
      add += vec3(1.0, 0.78, 0.38) * smoothstep(0.003, 0.0, e) * 1.1;
    }
  }
  return add;
}

vec3 fireworks(vec3 c, vec2 uv, vec2 t, float art) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 q = ruv * uCardK;
  vec3 sky = c;
  if (art > 0.0) {
    // The picture stays as it is: the fireworks carry their own light, with a soft tinted rim and a
    // touch of shade around each burst so they read over bright art too.
    // Three bursts, unevenly staggered through a cycle, each a different kind; live, every cycle
    // brings other kinds, colours, sizes and places.
    float P = cePeriod(3.0);
    // Phased so a still card (time 0) shows a star and a willow, a PNG (1.7 s) a chrysanthemum and a
    // peony, and an exported loop a star, a willow and a heart.
    float x = uTime / P + 0.32;
    vec3 light = vec3(0.0);
    vec3 shade = vec3(0.0);
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float xk = x + fk / 3.0 + 0.05 * sin(fk * 2.3);
      float idx = ceCycle(xk, P);
      // Every other kind of the list, so the three in a cycle always differ.
      float kind = mod(idx + fk * 2.0 + 4.0, 6.0);
      vec2 hh = hash22(vec2(idx * 3.1 + fk, 5.0));
      float slot = mod(fk + idx, 3.0);
      vec2 cen = vec2((0.24 + 0.26 * slot + (hh.x - 0.5) * 0.12) * uCardK.x, 0.2 + 0.28 * hh.y);
      float size = 0.21 + 0.1 * hash12(vec2(idx, fk + 2.0));
      float R = kind == 0.0 ? size * 1.15 : kind == 2.0 || kind == 4.0 ? size * 0.85 : size;
      // A heart hangs below its notch.
      if (kind == 2.0) cen.y -= R * 0.45;
      float ci = floor(hash12(vec2(idx, fk + 9.0)) * 4.0);
      vec3 colA = kind == 0.0 ? fwColor(ci < 3.0 ? 0.0 : 1.0) : kind == 2.0 ? fwColor(ci < 2.0 ? 2.0 : 0.0) : kind == 5.0 ? fwColor(1.0) : fwColor(ci);
      vec3 colB = kind == 1.0 ? fwColor(ci + 1.0 + floor(hh.x * 2.0)) : colA;
      fwBurst(q, cen, R, fract(xk) - 0.18, idx * 7.0 + fk, kind, colA, colB, t, light, shade);
    }
    // A few stars printed in foil on the dark parts of the picture; they glint as the card tilts.
    vec2 sg = q * 16.0;
    vec2 sc = floor(sg);
    float hs = hash12(sc + 4.2);
    if (hs > 0.84) {
      vec4 bl = face(uv, 4.0);
      float dark = 1.0 - smoothstep(0.25, 0.5, luma(bl.rgb / max(bl.a, 1e-4)));
      vec2 so = fract(sg) - 0.5 - (hash22(sc + 1.3) - 0.5) * 0.5;
      float lit = pow(0.5 + 0.5 * sin(dot(hash22(sc) * 2.0 - 1.0, t) * 3.4 + hs * 40.0), 6.0);
      light += vec3(1.0, 0.86, 0.52) * ceStar(so, 0.18 + 0.22 * lit) * (0.3 + 1.1 * lit) * dark;
    }
    if (dot(light, vec3(1.0)) + dot(shade, vec3(1.0)) > 0.0) {
      // Lettering and the subject's outlines stay clear: where the picture has strong contrast, the
      // fireworks pass faintly behind it. Judged a few mip levels down, so dithering and pixel art
      // don't count as detail.
      float detail = abs(luma(face(uv, 3.0).rgb) - luma(face(uv, 5.5).rgb));
      float clear = 1.0 - 0.8 * smoothstep(0.1, 0.25, detail);
      light *= clear;
      shade *= clear;
      // The brighter the picture under a spark, the deeper its (thin) rim, so gold still shows on white.
      sky = c * (1.0 - min(shade * (0.4 + 0.6 * luma(c)), vec3(0.88))) + light;
    }
  }
  // The frame stays as printed, with the sparkler running round it.
  float ps = fract(uTime / cePeriod(4.8) + 0.1);
  vec2 fd = abs(q - FW_C) - (FW_H - FW_R);
  float pathDist = abs(length(max(fd, 0.0)) + min(max(fd.x, fd.y), 0.0) - FW_R);
  float soot = 0.0;
  vec3 fuse = fwSparkler(q, ps, 0.0, pathDist, soot) + fwSparkler(q, ps, 1.0, pathDist, soot);
  return mix(c * (1.0 - 0.45 * soot), sky, art) + fuse;
}
${SNOWGLOBE_GLSL}
`;

const DISPATCH = /* glsl */ `
  else if (e == 60) col = snowglobe(c, artUv, uTilt, L, lod, m.r);
  else if (e == 80) col = confetti(c, uv, uTilt, m.r);
  else if (e == 82) col = fireworks(c, uv, uTilt, m.r);
`;

const finishes: FinishModule = {
  glsl: GLSL,
  dispatch: DISPATCH,
  // Snow Globe's flakes are GPU particles drawn over its card; one set per renderer, made on first use.
  // Confetti's 24 popper pieces are precomputed per draw on the CPU and uploaded as uniforms.
  layers: (gl, live) => {
    let globe: SnowGlobe | null = null;
    let face: HTMLCanvasElement | null = null;
    const popA = new Float32Array(CONFETTI_POP_COUNT * 4);
    const popB = new Float32Array(CONFETTI_POP_COUNT * 4);
    const popC = new Float32Array(CONFETTI_POP_COUNT * 4);
    const popBox = new Float32Array(4);
    return [
      {
        // The flakes fill the card's art window, which moves with the layout.
        setFace: (f) => {
          face = f;
          globe?.setFace(f);
        },
        bind: (p, d, time = 0, k = [1, 1.4], art = [0, 0, 1, 1]) => {
          if (d.edition !== CONFETTI_SHADER) return;
          const fade = fillConfettiPopper(time, d.loop ?? 0, k, art, d.tilt, popA, popB, popC, popBox);
          gl.uniform1f(p.u.uCfPopFade, fade);
          gl.uniform4fv(p.u.uCfPopBox, popBox);
          if (fade > 0) {
            gl.uniform4fv(p.u.uCfPopA, popA);
            gl.uniform4fv(p.u.uCfPopB, popB);
            gl.uniform4fv(p.u.uCfPopC, popC);
          }
        },
        after: (view, d, time) => {
          if (d.edition !== SNOWGLOBE_SHADER) return;
          if (!globe) {
            globe = new SnowGlobe(gl, !live);
            if (face) globe.setFace(face);
          }
          globe.draw(view, d, time);
        },
      },
    ];
  },
};
export default finishes;
