// Vintage: a trading card that lived for decades in a shoebox. The whole card (art and frame) is
// one old offset-printed sheet: cream-yellowed stock foxed near the rim, soft white edge/corner
// wear down to paper fibre, faded warm ink in a fine rosette with slightly misregistered plates,
// one or two shallow creases, and an old gloss coat that only comes alive under tilt. Spliced into
// CARD_FS after COMMON, TUNE_GLSL, RANGE_GLSL and LETTERING_GLSL, so hash12/hash22/vnoise/luma/
// screen, tuneFaceUv/tunePattern/tuneGlare, uLight/uCardK/uArt/uPlate/uTextMap/uFace/uTLight/
// uTGlare/uTSharp/uSpot/uLayer/uIntensity are in scope.
//
// The tilt event: at rest the coat is dull and the scratches hide; tilting ~15 degrees sweeps a
// broad soft sheen across the card that lights the hairline scratches and the creases (a lit ridge
// with a shadowed side) brighter than the picture's white, while scuffed matte patches stay dull.
// Nothing reads uTime: it moves only with the tilt and the light, so exports loop seamlessly and
// reduced motion holds it still.

export const VINTAGE_GLSL = /* glsl */ `
// One CMYK screen of the fine offset rosette (a close-up print texture, never bold pop-art dots).
float vScreen(vec2 uv, float ang, float ink) {
  float s = sin(ang), co = cos(ang);
  vec2 g = mat2(co, -s, s, co) * (uv * uCardK) * 170.0;
  vec2 f = fract(g) - 0.5;
  float r = sqrt(clamp(ink, 0.0, 1.0)) * 0.60;
  return smoothstep(r + 0.08, r - 0.08, length(f));
}

// A shallow crease: a lit ridge on the light-facing lip and a shadow on the other, over its length.
// Returns (lit, shadow, band).
vec3 vCrease(vec2 q, vec2 pt, vec2 n, float len, vec2 lightDir) {
  vec2 d = q - pt;
  float s = dot(d, n);
  float along = dot(d, vec2(-n.y, n.x));
  float extent = 1.0 - smoothstep(len * 0.42, len * 0.5, abs(along));
  float w = 0.0055;
  float band = (1.0 - smoothstep(w * 0.3, w, abs(s))) * extent;
  float side = s >= 0.0 ? 1.0 : -1.0;
  float facing = clamp(dot(n * side, lightDir), 0.0, 1.0);
  return vec3(band * (0.25 + 0.75 * pow(facing, 1.5)), band * (1.0 - facing) * 0.85, band);
}

vec3 vintage(vec3 c, vec2 uv, vec2 t, float L, float lod, vec3 m) {
  vec2 ruv = tuneFaceUv(uv);      // real face uv (for reading the picture)
  vec2 q = ruv * uCardK;          // card-glued physical coords, short-side units
  vec2 p = uv * uCardK;           // pattern coords (the print screen follows the tune)
  vec2 ck = uCardK;
  float px = max(length(fwidth(q)), 1e-4);
  float art = m.r;
  vec2 tUv = vec2(t.x, -t.y);
  float tiltMag = length(tUv);

  // Printed words stay readable: calm the wear, creases and glints over glyphs.
  float glyph = 0.0;
  if (uPlate > 0.5) {
    vec2 tm = textureLod(uTextMap, ruv, 0.0).rg;
    glyph = max(tm.r, smoothstep(0.38, 0.78, tm.g));
  }
  float calm = 1.0 - 0.82 * glyph;

  // ---- Card geometry: distance to the rim and to the nearest corner ----
  vec2 hc = ck * 0.5;
  vec2 edgeD = hc - abs(q - hc);
  float edge = min(edgeD.x, edgeD.y);
  float cornerK = 1.0 - smoothstep(0.0, 0.22, length(edgeD));
  float edgeAge = 1.0 - smoothstep(0.0, 0.20, edge);
  edgeAge *= edgeAge;

  // ---- The old gloss coat: scuffed matte patches, a broad sheen that sweeps with the tilt ----
  float scuff = vnoise(q * 6.0 + 11.0) * 0.6 + vnoise(q * 15.0 + 4.0) * 0.4;
  float matte = smoothstep(0.58, 0.82, scuff + edgeAge * 0.14 + cornerK * 0.12);
  float gloss = 1.0 - matte * 0.55;

  vec2 npos = q / ck - 0.5;
  vec2 sweepAxis = tiltMag > 0.04 ? normalize(tUv + vec2(0.12, -0.09)) : normalize(vec2(0.7, -0.5));
  float sweepCenter = clamp(dot(tUv, sweepAxis) * 0.42, -0.42, 0.42);
  float bandDist = dot(npos, sweepAxis) - sweepCenter;
  float grain = vnoise(q * 240.0);
  float glossAlive = mix(0.08, 1.0, smoothstep(0.0, 0.45, tiltMag));
  float sheen = exp(-bandDist * bandDist * 10.0) * glossAlive * gloss * (0.88 + 0.24 * grain);
  float sheenCore = exp(-bandDist * bandDist * 26.0) * glossAlive * gloss;
  float reveal = smoothstep(0.08, 0.45, tiltMag);   // scratches truly hide at rest
  vec2 lightDir = normalize(tUv * 1.4 + (uLight - ruv) * ck * 0.5 + vec2(0.25, -0.35));

  // ---- Aged stock: faded warm ink, lifted blacks; the picture keeps its own hues ----
  float lum = luma(c);
  vec3 col = mix(vec3(lum), c, 0.84);
  col *= vec3(1.03, 0.985, 0.90);
  col = col * 0.93 + vec3(0.050, 0.044, 0.032);
  // Oxidation travels in from the rim: a stronger cream cast near the edges.
  col = mix(col, col * vec3(1.0, 0.90, 0.70), edgeAge * 0.55);

  // Foxing: small tan spots clustered near the rim.
  vec2 fc = q * 46.0;
  vec2 fid = floor(fc);
  float fh = hash12(fid + 7.7);
  float fox = 0.0;
  if (fh < mix(0.05, 0.30, edgeAge)) {
    vec2 fp = fract(fc) - (0.25 + 0.5 * hash22(fid + 3.3));
    float spotR = 0.16 + 0.22 * hash12(fid + 9.1);
    fox = smoothstep(spotR, spotR * 0.35, length(fp));
  }
  col = mix(col, vec3(0.55, 0.42, 0.24) * (0.45 + 0.55 * lum), fox * 0.32);

  // ---- Edge & corner wear: ink rubbed off down to white paper fibre ----
  float wearNoise = vnoise(q * 21.0 + 3.7);
  float wearW = 0.016 + 0.020 * wearNoise + 0.045 * cornerK;
  float wear = (1.0 - smoothstep(wearW * 0.35, wearW, edge)) * calm;
  float fibre = 0.72 + 0.45 * vnoise(q * 160.0);
  col = mix(col, vec3(0.96, 0.94, 0.87) * fibre, wear * 0.88);
  gloss *= 1.0 - wear * 0.9;   // worn fibre is matte

  // ---- Aged offset print: a fine rosette modulating ink density a few percent ----
  vec3 ink = 1.0 - c;
  float k = min(ink.r, min(ink.g, ink.b));
  vec3 cmy = (ink - k) / max(1.0 - k, 1e-3);
  float rosette = (vScreen(p, 0.26, cmy.r) + vScreen(p, 1.31, cmy.g)
                 + vScreen(p, 0.0, cmy.b) + vScreen(p, 0.79, k)) * 0.25;
  col *= 1.0 - (rosette - 0.5) * 0.07;

  // Misregistered plates: a thin cyan/magenta fringe on the picture's hard edges.
  vec2 artD = min(q - uArt.xy * ck, uArt.zw * ck - q);
  float inArt = smoothstep(0.0, 0.02, min(artD.x, artD.y));
  vec2 mis = vec2(0.0022, 0.0010) / ck;
  vec3 cR = textureLod(uFace, ruv + mis, lod).rgb;
  vec3 cB = textureLod(uFace, ruv - mis, lod).rgb;
  float edgeStr = clamp(length(cR - cB) * 3.0, 0.0, 1.0) * inArt;
  col = mix(col, vec3(cR.r, c.g, cB.b), edgeStr * 0.75);

  // Scuffed matte patches read as a dull frost (micro-scratches scatter light), not a dark stain.
  col = mix(col, col * 0.90 + vec3(0.070, 0.063, 0.052), matte * 0.6);

  // ---- Creases: a faint line at rest, a lit ridge with a shadowed side under the sheen ----
  vec3 cr1 = vCrease(q, vec2(0.50 * ck.x, 0.34 * ck.y), normalize(vec2(0.15, 1.0)), 0.62 * ck.x, lightDir);
  vec3 cr2 = vCrease(q, vec2(0.68 * ck.x, 0.80 * ck.y), normalize(vec2(0.85, 0.5)), 0.30 * ck.x, lightDir);
  float creaseLit = (cr1.x + cr2.x) * calm;
  float creaseShadow = (cr1.y + cr2.y) * calm;
  float creaseGain = 0.08 + 1.2 * sheen;
  col *= 1.0 - creaseShadow * creaseGain * 0.7;
  col += vec3(1.0, 0.97, 0.90) * creaseLit * creaseGain * 1.25;

  // ---- The broad soft sheen: the old gloss coat reflecting as it sweeps ----
  col = screen(col, vec3(1.0, 0.97, 0.90) * sheen * 0.26);
  col += vec3(1.0, 0.98, 0.92) * sheenCore * 0.17;   // a hot reflective core, brighter than white

  // ---- Hairline scratches: specular glints brighter than white, revealed only inside the sheen ----
  vec2 sc = q * 9.0;
  vec2 sid = floor(sc);
  float scratch = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = sid + vec2(float(i), float(j));
      if (hash12(id + 41.0) < 0.30) {
        vec2 ctr = id + 0.2 + 0.6 * hash22(id + 7.0);
        float ang = hash12(id + 13.0) * 3.14159265;
        vec2 dir = vec2(cos(ang), sin(ang));
        float halfLen = 0.18 + 0.28 * hash12(id + 29.0);
        vec2 rel = sc - ctr;
        float along = clamp(dot(rel, dir), -halfLen, halfLen);
        float perp = length(rel - dir * along);
        float sw = 0.015 + 0.015 * hash12(id + 53.0);
        float seg = (1.0 - smoothstep(sw * 0.3, sw, perp))
                  * (1.0 - smoothstep(halfLen * 0.7, halfLen, abs(along)));
        scratch = max(scratch, seg);
      }
    }
  }
  scratch *= gloss * calm;
  col *= 1.0 - scratch * sheen * reveal * 0.15;                 // a faint groove shadow
  col += vec3(1.0, 0.98, 0.92) * scratch * sheen * reveal * 1.35; // >1.0 glints

  // Undo the core's 70% frame softening and its flat round hotspot: the coat draws its own sheen.
  float frameMix = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  float coreGlare = uLayer > 0.5 ? 0.0
    : tuneGlare(length((ruv - uLight) * ck), 1.35, 3.0, 0.32 * uIntensity) * (1.0 - 0.6 * uSpot.y);
  return c + (col - c - coreGlare * uTLight) / frameMix;
}
`;