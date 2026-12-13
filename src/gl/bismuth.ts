// Bismuth (106): dense clusters of mirror-bright bismuth hopper crystals tarnished in thin-film oxide.
// Spliced into CARD_FS after COMMON and TUNE_GLSL, so hash/vnoise/luma/rgb2hsv/screen/face,
// tuneFaceUv, tuneGlare, uLight, uCardK, uArt, uPlate and uLayer are in scope.
//
// Each crystal is a 90-degree square-spiral staircase of many thin metallic shelves descending into
// a dark central hopper recess, truncated along straight crystal seams where neighboring domains meet.
// Thin-film interference runs as a smooth continuous gradient along and down the steps (gold ->
// rose-magenta -> violet -> cobalt blue -> teal), sliding with viewing angle, while every convex step
// lip and lit vertical riser catches a hard specular highlight and whole staircases flash into mirror
// brilliance in turn as tilt sweeps across their cleavage angles. Crystals grow thick on the frame
// (meeting a sleek anodized bismuth ingot bar on the nameplate) and in the picture's dark areas,
// thinning out over bright subjects so the art stays crisp and readable.
// Nothing reads the shader clock: exports close on themselves and reduced motion holds it still.

export const BISMUTH_SHADER = 106;

export const BISMUTH_GLSL = /* glsl */ `
const float BI_CELLS = 7.8;  // crystal domains across the card's short side
const float BI_STEPS = 12.0; // thin square-spiral steps across a crystal radius

// Smooth thin-film interference of bismuth oxide (Bi2O3 over mirror bismuth metal):
// champagne gold -> burnished gold -> rose-magenta -> royal violet -> cobalt blue -> cyan-teal.
vec3 biOxide(float k) {
  float x = fract(k) * 6.0;
  const vec3 C0 = vec3(1.00, 0.90, 0.52); // champagne gold
  const vec3 C1 = vec3(1.00, 0.62, 0.08); // burnished gold
  const vec3 C2 = vec3(0.98, 0.18, 0.56); // fiery rose-magenta
  const vec3 C3 = vec3(0.52, 0.16, 0.98); // royal violet
  const vec3 C4 = vec3(0.06, 0.56, 1.00); // cobalt blue
  const vec3 C5 = vec3(0.08, 0.92, 0.76); // cyan-teal
  if (x < 1.0) return mix(C0, C1, smoothstep(0.0, 1.0, x));
  if (x < 2.0) return mix(C1, C2, smoothstep(0.0, 1.0, x - 1.0));
  if (x < 3.0) return mix(C2, C3, smoothstep(0.0, 1.0, x - 2.0));
  if (x < 4.0) return mix(C3, C4, smoothstep(0.0, 1.0, x - 3.0));
  if (x < 5.0) return mix(C4, C5, smoothstep(0.0, 1.0, x - 4.0));
  return mix(C5, C0, smoothstep(0.0, 1.0, x - 5.0));
}

// Closed-form 90-degree Greek-key square spiral in step coordinates u:
// every step edge is strictly horizontal or vertical in the crystal's axes (cx, cy), turning at exact
// 90-degree corners and winding inward by 1 step per revolution.
float biSpiral(vec2 u, vec2 cx, vec2 cy, out vec2 nWall) {
  if (u.x >= 0.0 && u.y >= 0.0) {
    float sx = u.x, sy = u.y + 0.25;
    nWall = sx > sy ? -cx : -cy;
    return max(sx, sy);
  }
  if (u.x < 0.0 && u.y >= 0.0) {
    float sx = -u.x + 0.50, sy = u.y + 0.25;
    nWall = sx > sy ? cx : -cy;
    return max(sx, sy);
  }
  if (u.x < 0.0 && u.y < 0.0) {
    float sx = -u.x + 0.50, sy = -u.y + 0.75;
    nWall = sx > sy ? cx : cy;
    return max(sx, sy);
  }
  float sx = u.x, sy = -u.y - 0.25;
  nWall = sx > sy ? -cx : cy;
  return max(sx, sy);
}

/** \`art\` is 1 in the art window: crystals grow on the frame and in darks, thinning over the subject. */
vec3 bismuth(vec3 c, vec2 uv, vec2 t, float L, float art) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 p = (uv - 0.5) * uCardK;
  vec2 gp = p * BI_CELLS;
  float cellPx = max(length(fwidth(gp)) * 0.7071, 1e-4);
  vec2 ip = floor(gp), fp = fract(gp);

  // Dense interlocking rectilinear hopper crystal domains (per-seed rotated Chebyshev Voronoi).
  float d1 = 9.0, d2 = 9.0;
  vec2 id = vec2(0.0);
  vec2 wqr = vec2(0.0);
  vec2 wcx = vec2(1.0, 0.0), wcy = vec2(0.0, 1.0);
  vec2 wSeed = vec2(0.0);
  float wScale = 1.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 b = vec2(float(x), float(y));
      vec2 cid = ip + b;
      vec2 h2 = hash22(cid * 1.37 + 5.1);
      vec2 seedOff = 0.15 + 0.70 * h2;
      vec2 rel = fp - (b + seedOff);
      float ha = hash12(cid + 11.3);
      vec2 ax = normalize(vec2(1.0, (ha - 0.5) * 0.46));
      vec2 cx = ha > 0.5 ? ax : vec2(-ax.y, ax.x);
      vec2 cy = vec2(-cx.y, cx.x);
      vec2 q = vec2(dot(rel, cx), dot(rel, cy));
      float scale = 0.72 + 0.52 * hash12(cid + 17.9);
      vec2 stretch = scale * vec2(0.84 + 0.34 * hash12(cid + 2.7), 0.84 + 0.34 * hash12(cid + 7.9));
      vec2 qr = q / stretch;
      float r = max(abs(qr.x), abs(qr.y));
      if (r < d1) {
        d2 = d1;
        d1 = r;
        id = cid;
        wqr = qr;
        wcx = cx;
        wcy = cy;
        wSeed = cid + seedOff;
        wScale = scale;
      } else if (r < d2) {
        d2 = r;
      }
    }
  }

  float hc = hash12(id + 3.7);
  float hs = hash12(id + 19.1);
  vec2 sq = wqr;
  vec2 scx = wcx, scy = wcy;
  if (hc > 0.5) { sq.x = -sq.x; scx = -scx; }
  float turn = floor(hs * 4.0);
  if (turn == 1.0) { sq = vec2(-sq.y, sq.x); vec2 tmp = scx; scx = -scy; scy = tmp; }
  else if (turn == 2.0) { sq = -sq; scx = -scx; scy = -scy; }
  else if (turn == 3.0) { sq = vec2(sq.y, -sq.x); vec2 tmp = scx; scx = scy; scy = -tmp; }

  // Asymmetric hopper offset: tighter stacked steps on one wall, wider mirror shelves opposite.
  vec2 sqe = sq + vec2(0.08, -0.05) * (1.0 - clamp(d1 * 1.4, 0.0, 1.0));
  vec2 nWall;
  float sp = biSpiral(sqe * BI_STEPS, scx, scy, nWall);
  float f = fract(sp);

  float stepPx = cellPx * BI_STEPS / wScale;
  float detail = 1.0 - smoothstep(0.30, 0.78, stepPx);

  // Spiral steps keep winding all the way down into the tight, dark central hopper recess (d1 ~ 0.04),
  // dimming deeply as they descend so faint inner turns glint inside the dark pit instead of a flat cutout.
  float pitWell = smoothstep(0.03, 0.38, d1);
  float outCore = smoothstep(0.035, 0.085, d1);

  float lw = clamp(stepPx * 1.2 + 0.07, 0.07, 0.27);
  float convexLip = (1.0 - smoothstep(0.0, lw, f)) * outCore;
  float riserFace = (1.0 - smoothstep(0.0, lw * 1.1, 1.0 - f)) * outCore;
  float innerCrease = smoothstep(0.56, 0.96, f) * outCore;

  float seam = 1.0 - smoothstep(0.0, cellPx * 1.8 + 0.020, d2 - d1);
  float stepVis = (1.0 - 0.65 * seam) * (0.35 + 0.65 * detail);
  convexLip *= stepVis;
  riserFace *= stepVis;
  innerCrease *= detail * (1.0 - 0.5 * seam);

  // ---- Macro sweeping studio light band & per-crystal cleavage flash (all pow bases clamped >= 0) ----
  vec2 toLight = (uLight - ruv) * uCardK;
  float distL = length(toLight);
  vec2 L2 = normalize(toLight * 1.1 + vec2(t.x, -t.y) * 1.85 + vec2(-0.24, -0.30) + 1e-4);
  float wallAlign = dot(nWall, L2);
  float litWall = max(wallAlign, 0.0);
  float shadedWall = max(-wallAlign, 0.0);

  vec2 nC = normalize(hash22(id + 31.7) - 0.5 + 1e-4) * (0.82 + 0.52 * hash12(id + 53.1));
  float phC = hash12(id + 47.2) * 6.2831853;
  float cleaveWave = max(0.5 + 0.5 * cos(dot(t, nC) * 4.4 + dot(toLight, nC) * 1.9 + phC), 0.0);
  float cleaveMid = pow(cleaveWave, 2.6);
  float cleaveHot = pow(cleaveWave, 9.0);

  // Broad studio reflection band (~1 card width) engineered so tilt-left blazes across the left crystal
  // clusters while shading the right, and tilt-right sweeps the blazing band across to the right while
  // shading the left — with every up/down/diagonal tilt shifting both band angle and cleavage flash!
  vec2 bandDir = vec2(4.4 - t.y * 1.3, 2.5 + t.x * 1.3);
  float sheetArg = dot(p, bandDir) - t.x * 1.95 - t.y * 2.10 + 0.42 + (hc - 0.5) * 0.48;
  float studioWave = max(0.5 + 0.5 * cos(sheetArg), 0.0);
  float studioSheet = pow(studioWave, 2.2);
  float studioCore = pow(studioWave, 6.0);
  float stairFlash = studioSheet * (0.56 + 0.92 * cleaveMid) + cleaveHot * (0.78 + 0.95 * studioSheet) + studioCore * 0.46;

  // Smooth continuous thin-film oxide gradient along each step and across the card:
  // ~0.85 cycle within each hopper so neighboring clusters hold distinct gold-rose vs. violet-cobalt-teal
  // tarnish families that flip completely across the card between left/right and up/down tilts.
  float filmGrad = hc * 0.26 + d1 * 0.84 + dot(wqr, vec2(0.56, 0.38)) * 0.56 + f * 0.05
                 + dot(p, vec2(0.52, -0.34)) * 0.52
                 + dot(t, vec2(0.96, 0.78) + nC * 0.22) * 0.82
                 + distL * 0.14;
  vec3 oxide = biOxide(filmGrad);
  vec3 lipOxide = biOxide(filmGrad + 0.14);

  // ---- Deep shadowed metal recesses + richly colored oxide shelves + white-hot 90-degree step lips ----
  vec3 metalShadow = vec3(0.018, 0.022, 0.036) + oxide * oxide * 0.10;
  vec3 metalBright = mix(oxide * 1.16, vec3(1.0, 0.99, 0.96), 0.08 + 0.18 * studioCore * cleaveMid);
  float shelfLit = (0.14 + 0.86 * stairFlash) * (0.06 + 0.94 * pitWell);
  shelfLit *= (1.0 - 0.64 * innerCrease * (0.35 + 0.65 * shadedWall));
  vec3 metal = mix(metalShadow, metalBright, clamp(shelfLit, 0.0, 1.0))
             + mix(oxide, vec3(1.0, 0.98, 0.95), 0.35) * max(shelfLit - 1.0, 0.0) * 0.58;
  metal *= (1.0 - 0.74 * riserFace * shadedWall) * (1.0 - 0.68 * seam) * mix(0.09, 1.0, pitWell);

  // Hard white-gold & oxide specular highlights strictly along the thin 90-degree step lips and lit risers!
  vec3 lipCol = mix(lipOxide, vec3(1.0, 0.99, 0.96), clamp(0.42 + 0.55 * stairFlash, 0.0, 0.97));
  vec3 cliffCol = mix(oxide * 1.18, vec3(1.0, 0.98, 0.95), 0.22 + 0.42 * cleaveHot);
  float lipSpec = convexLip * (0.24 + 0.76 * litWall) * (0.45 + 1.55 * stairFlash);
  float cliffSpec = riserFace * pow(litWall, 1.45) * (0.55 + 1.45 * stairFlash);
  metal += (lipCol * lipSpec + cliffCol * cliffSpec) * (0.16 + 0.84 * pitWell);

  // ---- Frame: sculptural bismuth border + sleek continuous anodized bismuth ingot nameplate ----
  vec2 offArt = max(max(uArt.xy - ruv, ruv - uArt.zw), 0.0) * uCardK;
  float artBevel = smoothstep(0.0, 0.022, length(offArt));
  float plate = uPlate < 0.5 ? 0.0
              : uArt.y * uCardK.y < 0.08 ? smoothstep(0.004, 0.026, (ruv.y - uArt.w) * uCardK.y)
              : smoothstep(0.0, 0.010, max(offArt.x, offArt.y));
  vec3 barOxide = biOxide(ruv.x * 0.58 - ruv.y * 0.28 + dot(t, vec2(0.88, -0.68)) * 0.76 + 0.16);
  float barSheen = pow(max(0.5 + 0.5 * cos(ruv.x * 3.2 - dot(t, vec2(2.8, -1.8))), 0.0), 2.8);
  float fineBrush = (vnoise(vec2(ruv.x * 14.0, ruv.y * uCardK.y * 340.0)) - 0.5) * 0.038 * detail;
  vec3 darkBar = vec3(0.07, 0.08, 0.11) + barOxide * (0.12 + 0.18 * barSheen) + fineBrush;
  vec3 lightBar = mix(vec3(0.72, 0.74, 0.80), barOxide * 0.48 + vec3(0.56), 0.58) + vec3(0.22) * barSheen + fineBrush;
  float Lp = max(L, 0.0);
  vec3 ingotPlate = mix(darkBar, lightBar, smoothstep(0.20, 0.80, Lp)) * mix(0.14, 1.04, pow(Lp, 0.85));

  vec3 frameHopper = mix(metal * 0.90, mix(metal, metalBright * (0.44 + 0.42 * pitWell) + lipCol * lipSpec * 0.55, 0.22), smoothstep(0.35, 0.9, Lp));
  frameHopper *= mix(0.20, 1.05, pow(Lp, 0.72)) * (0.64 + 0.36 * artBevel);
  frameHopper += mix(lipOxide, vec3(1.0), 0.45) * (1.0 - artBevel) * (1.0 - art) * (0.28 + 0.45 * max(dot(normalize(offArt + 1e-5), -L2), 0.0));
  float outerRim = smoothstep(0.028, 0.010, min(min(ruv.x, 1.0 - ruv.x) * uCardK.x, (1.0 - ruv.y) * uCardK.y));
  vec3 frameCol = mix(frameHopper, ingotPlate, plate * (1.0 - 0.65 * outerRim));

  // ---- Art window: clamp tone lookups well inside uArt so the card frame never creates a dark moat,
  // while mip 4.6 + 5.6 smoothly de-dithers 4x4 pixel art, avoids dark halos around single-pixel stars,
  // and keeps the entire striped sun disk and bright subjects crisp and uncovered! ----
  vec2 artMinM = uArt.xy + 0.024 / uCardK;
  vec2 artMaxM = max(artMinM, uArt.zw - 0.024 / uCardK);
  vec2 artMinW = uArt.xy + 0.044 / uCardK;
  vec2 artMaxW = max(artMinW, uArt.zw - 0.044 / uCardK);
  vec2 dOff = 0.013 / uCardK;
  vec3 blurMid = (textureLod(uFace, clamp(ruv + vec2(dOff.x, 0.0), artMinM, artMaxM), 4.6).rgb
                + textureLod(uFace, clamp(ruv - vec2(dOff.x, 0.0), artMinM, artMaxM), 4.6).rgb
                + textureLod(uFace, clamp(ruv + vec2(0.0, dOff.y), artMinM, artMaxM), 4.6).rgb
                + textureLod(uFace, clamp(ruv - vec2(0.0, dOff.y), artMinM, artMaxM), 4.6).rgb) * 0.25;
  vec3 blurWide = textureLod(uFace, clamp(ruv, artMinW, artMaxW), 5.6).rgb;
  float LbMid = luma(blurMid);
  float LbWide = luma(blurWide);
  float sat = rgb2hsv(blurMid).y;
  float smoothTone = max(LbMid, LbWide * 0.90);
  vec2 seedUv = clamp(tuneFaceUv((wSeed / BI_CELLS) / uCardK + 0.5), artMinM, artMaxM);
  float seedTone = luma(textureLod(uFace, seedUv, 4.6).rgb);

  // Truly bright crisp details (stars, moon rim, sun pixels, white face) stay sharp and uncovered.
  float brightDetail = smoothstep(0.58, 0.74, L);
  float subject = max(max(smoothstep(0.30, 0.49, smoothTone), brightDetail),
                      smoothstep(0.48, 0.76, sat) * smoothstep(0.24, 0.37, smoothTone));
  float darkSeed = 1.0 - smoothstep(0.16, 0.41, min(seedTone, smoothTone + 0.04));
  float darkRegion = (1.0 - smoothstep(0.14, 0.38, smoothTone)) * (1.0 - subject);

  vec2 inArt = max(min(ruv - uArt.xy, uArt.zw - ruv), 0.0) * uCardK;
  float rimFuse = (1.0 - smoothstep(0.0, 0.026, min(inArt.x, inArt.y))) * step(0.08, darkRegion);
  float growth = smoothstep(0.18, 0.36, darkRegion * (0.74 + 0.26 * darkSeed) + rimFuse * 0.24 + (0.42 - d1) * 0.26 * step(0.06, darkRegion)) * 0.97;

  float innerBevel = 1.0 - smoothstep(0.0, 0.009, min(inArt.x, inArt.y));

  vec3 artCrystal = metal * mix(0.64, 1.0, clamp(stairFlash * 0.80, 0.0, 1.0));
  // Un-crystallized art stays crisp and clean (no flat 2D wireframe lines over bright suns or skies),
  // with only a subtle anodized inner-bevel catch right along the art window lip.
  vec3 cleanArt = mix(c, c * 0.86 + lipOxide * (0.12 + 0.16 * studioSheet), innerBevel * (1.0 - growth) * 0.50);
  vec3 artCol = mix(cleanArt, artCrystal, growth);

  vec3 col = mix(frameCol, artCol, art);

  // Smooth highlight shoulder so intense mirror flashes keep metallic hue without flat white clipping.
  col = mix(col, 0.86 + 0.14 * (1.0 - exp((0.86 - col) / 0.14)), step(0.86, col));

  float frameMix = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  float coreGlare = uLayer > 0.5 ? 0.0 : tuneGlare(distL, 1.35, 3.0, 0.20);
  return c + (col - c - coreGlare * uTLight) / frameMix;
}
`;
