// Textured: the textured full-art foil of modern premium trading cards.
// Spliced into CARD_FS inside the Metal pack after COMMON and TUNE_GLSL, so
// hsv2rgb, screen, vnoise, tunePattern, tuneFaceUv, uLight, uCardK and uArt are in scope.
//
// Physical layered material model:
// 1. Sub-surface holographic diffraction foil sheet sitting beneath the translucent ink (shifts with
//    parallax -tUv * 0.048 relative to the surface, flipping spectrum across opposite tilts);
// 2. Full-color printed picture ink (opaque in deep blacks off-band, satin-matte off the light);
// 3. Top-surface clear UV micro-embossed ridges (~160 across the short side) etched in distinct die zones:
//    - Focal subject: taut, contour-following fingerprint loops hugging the subject's silhouette & forms;
//    - Horizon terrain / sea: flowing topographic/wave ridges following mountain skylines or sea horizons;
//    - Background / sky: crisp straight radial sunburst rays fanning out from behind the focal subject;
//    - Card frame: precision 2-way engine-turned diamond crosshatch, calmed behind the nameplate text.
// Each ridge carries an asymmetric 3D micro-facet normal: glossy specular peaks brighter than picture
// white on windward crests inside the sweeping light band, paired right beside deep leeward micro-shadows,
// while unlit regions stay calm satin ink. Moves only with tilt and light (no uTime).

export const TEXTURED_GLSL = /* glsl */ `
// Single-tap hardware-trilinear macro read at mip 5.0 (~32-64 face texel footprint > Bayer dither tile),
// strictly clamped well inside uArt so neither the paper frame nor ink outline ever bleeds in.
vec3 txMacro(vec2 p) {
  vec2 pad = vec2(0.048) / max(uCardK, vec2(0.6));
  vec2 lo = uArt.xy + pad;
  vec2 hi = max(uArt.zw - pad, lo + 1e-3);
  vec4 c = textureLod(uFace, clamp(p, lo, hi), 5.0);
  return c.rgb / max(c.a, 1e-4);
}

// Ultra-smooth macro dome read (mip 5.6) for taut C^2 contour ridges with zero dither ripple.
vec3 txDomeMacro(vec2 p) {
  vec2 pad = vec2(0.064) / max(uCardK, vec2(0.6));
  vec2 lo = uArt.xy + pad;
  vec2 hi = max(uArt.zw - pad, lo + 1e-3);
  vec4 c = textureLod(uFace, clamp(p, lo, hi), 5.6);
  return c.rgb / max(c.a, 1e-4);
}

// 2-tap half-dither-canceling detail read (zero frame bleed) for crisp mountain/subject edges.
vec3 txDetailMacro(vec2 p) {
  vec2 pad = vec2(0.028) / max(uCardK, vec2(0.6));
  vec2 lo = uArt.xy + pad;
  vec2 hi = max(uArt.zw - pad, lo + 1e-3);
  vec2 h = vec2(0.011) / max(uCardK, vec2(0.6));
  vec4 s = 0.5 * (textureLod(uFace, clamp(p + h, lo, hi), 4.0) + textureLod(uFace, clamp(p - h, lo, hi), 4.0));
  return s.rgb / max(s.a, 1e-4);
}

// Focal figure salience against the closer of the left/right art margins at the same height.
float txFigureAt(vec2 p, vec3 cHere, vec3 cL, vec3 cR) {
  float dSide = min(length(cHere - cL), length(cHere - cR));
  float lumLift = max(luma(cHere) - max(luma(cL), luma(cR)), 0.0);
  vec2 uvA = clamp((p - uArt.xy) / max(uArt.zw - uArt.xy, vec2(1e-3)), 0.0, 1.0);
  vec2 cm = min(uvA, 1.0 - uvA);
  float cornerCalm = smoothstep(0.08, 0.30, cm.x + cm.y);
  return (dSide * 1.32 + lumLift * 0.50) * mix(0.18, 1.0, cornerCalm);
}

// Fast 5-point focal subject centroid inside uArt using smooth macro mip reads.
vec2 txFocalCenter(vec3 cMidL, vec3 cMidR) {
  vec2 mid = (uArt.xy + uArt.zw) * 0.5;
  vec2 span = uArt.zw - uArt.xy;
  vec2 sum = mid * 0.28;
  float wSum = 0.28;
  const vec2 OFFS[5] = vec2[5](
    vec2(0.0, -0.02),
    vec2(-0.18, -0.20),
    vec2(0.18, -0.20),
    vec2(-0.18, 0.16),
    vec2(0.18, 0.16)
  );
  for (int i = 0; i < 5; i++) {
    vec2 sp = mid + OFFS[i] * span;
    vec3 cs = txDomeMacro(sp);
    float d = min(length(cs - cMidL), length(cs - cMidR)) * 1.32 + max(luma(cs) - max(luma(cMidL), luma(cMidR)), 0.0) * 0.50;
    float w = pow(max(d - 0.10, 0.0), 1.8) * 22.0;
    sum += sp * w;
    wSum += w;
  }
  return sum / wSum;
}

// Taut, jewel-precise fingerprint contour potential: smooth arched core + ultra-smooth silhouette dome.
float txSubjectPsi(vec2 p, vec2 focal, vec3 cDomeEdge) {
  vec2 q = (p - focal) * uCardK;
  vec2 qArch = vec2(q.x, q.y + 0.16 * q.x * q.x);
  float rSoft = sqrt(dot(qArch, qArch) + 0.0020);
  float swirl = (vnoise(p * uCardK * 3.1 + 2.3) - 0.5) * 0.036
              + (vnoise(p * uCardK * 6.2 + 7.1) - 0.5) * 0.010;
  vec3 cDome = txDomeMacro(p);
  float dome = length(cDome - cDomeEdge);
  return rSoft * 0.74 - dome * 0.11 + luma(cDome) * 0.035 + swirl;
}

// Taut flowing topographic/wave contour potential for mountain skylines and ocean horizons.
float txTerrainPsi(vec2 p) {
  vec2 q = p * uCardK;
  float lum = luma(txDomeMacro(p));
  float wave = (vnoise(vec2(q.x * 2.8, q.y * 4.2) + 4.7) - 0.5) * 0.046
             + sin(q.x * 7.8 + lum * 2.6) * 0.013;
  return q.y * 0.86 + wave + lum * 0.085;
}

// High-purity holographic diffraction spectrum (electric cyan -> sapphire -> violet -> magenta -> gold -> emerald).
vec3 txSpectrum(float h) {
  vec3 s = hsv2rgb(vec3(fract(h), 0.90, 1.0));
  return mix(s, vec3(0.84, 0.96, 1.0), 0.06);
}

vec3 textured(vec3 c, vec2 uv, vec2 t, float L, float lod, vec3 m) {
  vec2 p = tuneFaceUv(uv);
  vec2 pos = uv * uCardK;
  float art = m.r;
  float inkClean = smoothstep(0.32, 0.02, m.b);
  float px = max(length(fwidth(pos)) * 0.7071, 1e-4);
  float scaleInv = 1.0 / max(uTScale, 0.25);

  // ---- Art window die zones (computed only inside the art window to save GPU work on the frame) ----
  vec2 nArt = vec2(0.0, 1.0);
  float slopeArt = 0.0;
  float aaArt = 0.0;
  float crestArt = 0.0;

  if (art > 0.001) {
    vec2 artSpan = max(uArt.zw - uArt.xy, vec2(0.1));
    float yMid = mix(uArt.y, uArt.w, 0.46);
    vec3 cMidL = txMacro(vec2(uArt.x, yMid));
    vec3 cMidR = txMacro(vec2(uArt.z, yMid));
    vec3 cMidEdge = 0.5 * (cMidL + cMidR);

    vec2 focal = txFocalCenter(cMidL, cMidR);
    vec2 pf = tunePattern(focal);

    vec3 cHere = txMacro(p);
    vec3 cL = txMacro(vec2(uArt.x, p.y));
    vec3 cR = txMacro(vec2(uArt.z, p.y));
    float fig = txFigureAt(p, cHere, cL, cR);

    vec3 cDet = txDetailMacro(p);
    float figFine = fig + 0.22 * (min(length(cDet - cL), length(cDet - cR)) - fig) * smoothstep(0.14, 0.26, fig);
    float subZone = smoothstep(0.28, 0.39, figFine);

    vec3 cTop = 0.5 * (txMacro(uArt.xy) + txMacro(vec2(uArt.z, uArt.y)));
    vec3 cBotL = txMacro(vec2(uArt.x, uArt.w));
    vec3 cBotR = txMacro(vec2(uArt.z, uArt.w));

    float seaFloor = smoothstep(0.18, 0.28, min(length(cBotL - cTop), length(cBotR - cTop)));
    float mtnFloor = smoothstep(0.16, 0.28, luma(cMidEdge) - max(luma(cBotL), luma(cBotR)));
    float yInArt = clamp((p.y - uArt.y) / artSpan.y, 0.0, 1.0);

    float mtnMask = mtnFloor * smoothstep(0.10, 0.23, luma(cMidEdge) - luma(cDet)) * smoothstep(0.42, 0.50, yInArt);
    float seaMask = seaFloor * smoothstep(0.595, 0.625, yInArt);
    subZone *= 1.0 - mtnMask * 0.92;
    float terZone = clamp(max(mtnMask, seaMask), 0.0, 1.0) * (1.0 - subZone);
    float rayZone = max(1.0 - subZone - terZone, 0.0);

    float zoneSeam = smoothstep(0.07, 0.0, abs(figFine - 0.335)) + smoothstep(0.15, 0.0, abs(terZone - 0.5)) * (1.0 - subZone);

    const float F_RIDGE = 160.0;
    float eps = 0.0055;

    // 1. Focal Subject: Taut contour-following fingerprint loops (evaluated only where subZone > 0)
    vec2 nSub = vec2(0.0, 1.0);
    float aaSub = 1.0 - smoothstep(0.26, 0.54, F_RIDGE * scaleInv * px);
    float sSub = 0.0, cSub = 0.0;
    if (subZone > 0.002) {
      vec3 cDomeEdge = 0.5 * (txDomeMacro(vec2(uArt.x, p.y)) + txDomeMacro(vec2(uArt.z, p.y)));
      float psiS = txSubjectPsi(p, focal, cDomeEdge);
      // Forward differences cut texture taps in half while keeping smooth analytic slope!
      vec2 gSub = vec2(
        txSubjectPsi(p + vec2(eps, 0.0), focal, cDomeEdge) - psiS,
        txSubjectPsi(p + vec2(0.0, eps), focal, cDomeEdge) - psiS
      ) / (eps * uCardK);
      float gSubLen = max(length(gSub), 0.42);
      nSub = gSub / gSubLen;
      aaSub = 1.0 - smoothstep(0.26, 0.54, F_RIDGE * scaleInv * clamp(gSubLen, 0.60, 1.35) * px);
      float phSub = psiS * F_RIDGE * scaleInv * 6.2831853;
      sSub = -sin(phSub) * aaSub;
      cSub = (0.5 + 0.5 * cos(phSub)) * aaSub;
    }

    // 2. Horizon Terrain / Sea: Flowing topographic/wave contour ridges (evaluated only where terZone > 0)
    vec2 nTer = vec2(0.0, 1.0);
    float aaTer = 0.0, sTer = 0.0, cTer = 0.0;
    if (terZone > 0.002) {
      float psiT = txTerrainPsi(p);
      vec2 gTer = vec2(
        txTerrainPsi(p + vec2(eps, 0.0)) - psiT,
        txTerrainPsi(p + vec2(0.0, eps)) - psiT
      ) / (eps * uCardK);
      float gTerLen = max(length(gTer), 0.42);
      nTer = gTer / gTerLen;
      aaTer = 1.0 - smoothstep(0.26, 0.54, F_RIDGE * scaleInv * clamp(gTerLen, 0.60, 1.35) * px);
      float phTer = psiT * F_RIDGE * scaleInv * 6.2831853;
      sTer = -sin(phTer) * aaTer;
      cTer = (0.5 + 0.5 * cos(phTer)) * aaTer;
    }

    // 3. Background / Sky: Straight radial sunburst rays from behind focal subject (pure ALU, zero taps!)
    vec2 nRay = vec2(1.0, 0.0);
    float aaRay = 0.0, sRay = 0.0, cRay = 0.0;
    if (rayZone > 0.002) {
      vec2 rq = (uv - pf) * uCardK;
      float rr = max(length(rq), 1e-3);
      float ang = atan(rq.y, rq.x);
      const float N_RAY = 144.0;
      nRay = vec2(-rq.y, rq.x) / rr;
      float freq1 = N_RAY / (6.2831853 * max(rr, 0.07));
      float aaRay1 = (1.0 - smoothstep(0.26, 0.54, freq1 * px)) * smoothstep(0.02, 0.08, rr);
      float oct2 = smoothstep(0.28, 0.54, rr);
      float aaRay2 = (1.0 - smoothstep(0.26, 0.54, freq1 * 2.0 * px)) * oct2;
      float oct3 = smoothstep(0.60, 0.90, rr);
      float aaRay3 = (1.0 - smoothstep(0.26, 0.54, freq1 * 4.0 * px)) * oct3;
      sRay = mix(mix(-sin(ang * N_RAY) * aaRay1, -sin(ang * (N_RAY * 2.0)) * aaRay2, oct2 * 0.65), -sin(ang * (N_RAY * 4.0)) * aaRay3, oct3 * 0.55);
      cRay = mix(mix((0.5 + 0.5 * cos(ang * N_RAY)) * aaRay1, (0.5 + 0.5 * cos(ang * (N_RAY * 2.0))) * aaRay2, oct2 * 0.65), (0.5 + 0.5 * cos(ang * (N_RAY * 4.0))) * aaRay3, oct3 * 0.55);
      aaRay = max(aaRay1, max(aaRay2, aaRay3));
    }

    nArt = normalize(nRay * rayZone + nTer * terZone + nSub * subZone + 1e-5);
    slopeArt = sRay * rayZone + sTer * terZone + sSub * subZone;
    aaArt = aaRay * rayZone + aaTer * terZone + aaSub * subZone;
    crestArt = cRay * rayZone + cTer * terZone + cSub * subZone + clamp(zoneSeam, 0.0, 1.0) * 0.30 * aaSub;
  }

  // ---- 4. Frame: Precision 2-way diamond crosshatch (+/-36 deg) ----
  vec2 offArt = max(uArt.xy - p, p - uArt.zw);
  float nameBand = uPlate < 0.5 ? 0.0 : uArt.y < 0.06 ? smoothstep(0.872, 0.888, p.y) : smoothstep(0.0, 0.006, max(offArt.x, offArt.y));
  float frameCalm = 1.0 - 0.88 * nameBand;
  const float F_FRM = 148.0;
  float aaFrm = (1.0 - smoothstep(0.25, 0.53, F_FRM * scaleInv * px)) * frameCalm;
  const vec2 d1 = vec2(0.809017, 0.587785);
  const vec2 d2 = vec2(0.809017, -0.587785);
  float p1 = dot(pos, d1) * F_FRM * scaleInv * 6.2831853;
  float p2 = dot(pos, d2) * F_FRM * scaleInv * 6.2831853;
  float cF1 = 0.5 + 0.5 * cos(p1);
  float cF2 = 0.5 + 0.5 * cos(p2);
  vec2 gradFrm = (-sin(p1) * d1 - sin(p2) * d2) * 0.92 * aaFrm;

  // ---- 5. True 3D Tilted-Surface Optics: Sweeping Light Sheet, Gloss Peaks & Deep Shadows ----
  // Map uTilt (+x right, +y up in stage/model.ts) into card-face UV axes (+x right, +y down)
  // so all 6 tilt directions (left, right, up, down, UL, DR) sweep into their true physical quadrants!
  vec2 tUv = vec2(t.x, -t.y);
  vec2 qCard = (p - 0.5) * uCardK;
  vec2 lightAnchor = (uLight - 0.5) * uCardK * 0.55 + vec2(-0.12, -0.18);
  vec3 Ld = normalize(vec3(lightAnchor - qCard * 0.85 + tUv * 1.20, 0.72));
  vec3 V  = normalize(vec3(-qCard * 0.55 + tUv * 1.40, 1.25));
  vec3 Hv = normalize(Ld + V);

  vec2 grad2 = mix(gradFrm * 1.28, nArt * slopeArt * 1.32, art) * inkClean;
  vec3 N = normalize(vec3(-grad2 * 1.05, 1.0));

  // Focused travelling studio light sheet that sweeps from edge to edge with tilt:
  // soft-bounding diagonal length keeps diagonal tilts squarely on the card's corner quadrants!
  float tiltMag = clamp(length(tUv), 0.0, 1.35);
  vec2 tSweep = tUv / max(1.0, tiltMag * 0.92);
  vec2 sheetCenter = vec2(-0.06, -0.10) * uCardK + tSweep * uCardK * 0.46 + (uLight - 0.5) * uCardK * 0.16;
  vec2 sheetDelta = qCard - sheetCenter;
  vec2 sheetAxis = normalize(tUv + vec2(0.36, 0.44) * (1.0 - smoothstep(0.0, 0.25, tiltMag)));
  vec2 sheetPerp = vec2(-sheetAxis.y, sheetAxis.x);
  float dAlong = dot(sheetDelta, sheetAxis);
  float dAcross = dot(sheetDelta, sheetPerp);
  float sheetPrimary = exp(-(dAlong * dAlong) / 0.16 - (dAcross * dAcross) / 0.78) * 1.24;
  float sheetTrail = exp(-pow(dAlong + 0.58, 2.0) / 0.036 - (dAcross * dAcross) / 0.95) * 0.18;
  float lightSheet = clamp(sheetPrimary + sheetTrail, 0.0, 1.35);

  float tiltDrive = mix(0.42, 1.38, smoothstep(0.0, 0.58, tiltMag));

  // Real 3D bump relief: bright windward slope AND real dark leeward micro-shadow on the SAME ridge!
  float diff = dot(N, Ld) - Ld.z * N.z;
  float artTrough = (1.0 - crestArt) * 0.085 * aaArt;
  float frmTrough = ((1.0 - cF1) + (1.0 - cF2)) * 0.062 * aaFrm;
  float microShadow = mix(1.0, clamp(1.0 + diff * 0.54 - mix(frmTrough, artTrough, art), 0.72, 1.14), inkClean);

  vec2 tauArt = vec2(-nArt.y, nArt.x);
  float grooveGrain = art > 0.001 ? 0.78 + 0.46 * vnoise(vec2(dot(pos, tauArt) * 18.0, dot(pos, nArt) * 52.0) + 3.7) : 1.0;

  float specFacet = pow(max(dot(N, Hv), 0.0), 34.0) * smoothstep(0.08, 0.45, length(grad2));
  vec2 hDir = Hv.xy / max(length(Hv.xy), 1e-4);
  float hStrength = smoothstep(0.03, 0.26, length(Hv.xy));
  float slopeFace = smoothstep(-0.15, 0.55, dot(-grad2, hDir));
  float alignArt = pow(abs(dot(nArt, hDir)), 5.2) * hStrength;
  float peakArt = pow(clamp(crestArt, 0.0, 1.0), 2.55) * (0.28 + 0.92 * slopeFace) * grooveGrain;

  float sheetGate = 0.14 + 1.12 * lightSheet;
  float artSpec = (specFacet * 1.60 * grooveGrain + alignArt * mix(0.62, peakArt * 1.90, aaArt)) * sheetGate * tiltDrive;

  float alignF1 = pow(abs(dot(d1, hDir)), 7.0) * hStrength;
  float alignF2 = pow(abs(dot(d2, hDir)), 7.0) * hStrength;
  float faceF1 = smoothstep(-0.2, 0.6, sin(p1) * dot(d1, hDir));
  float faceF2 = smoothstep(-0.2, 0.6, sin(p2) * dot(d2, hDir));
  float peakF1 = pow(cF1, 2.5) * (0.35 + 0.85 * faceF1) * aaFrm;
  float peakF2 = pow(cF2, 2.5) * (0.35 + 0.85 * faceF2) * aaFrm;
  float frmBoost = mix(1.45, 1.0, smoothstep(0.18, 0.65, L));
  float frmSpec = (specFacet * 0.95 + alignF1 * mix(0.24 * frameCalm, peakF1 * 1.28, aaFrm) + alignF2 * mix(0.24 * frameCalm, peakF2 * 1.28, aaFrm))
                * (0.30 + 0.95 * lightSheet) * mix(0.60, 1.25, smoothstep(0.0, 0.65, tiltMag)) * frmBoost;

  float ridgeSpec = mix(frmSpec, artSpec, art) * inkClean;

  // ---- 6. Sub-Surface Holographic Foil With Physical Thickness Parallax & Full Color Flip ----
  vec2 subPos = pos - tUv * 0.048;
  vec2 grooveN = mix(normalize(d1 * (alignF1 + 0.12) + d2 * (alignF2 + 0.12)), nArt, art);
  float holoPhase = dot(subPos, vec2(0.64, 0.77)) * 1.85
                  + tUv.x * 1.48 + tUv.y * 1.22
                  + dot(grooveN, Hv.xy) * 0.58;
  vec3 rainbow = txSpectrum(holoPhase);
  float holoWave = 0.5 + 0.5 * cos((dot(subPos, vec2(0.74, -0.67)) * 1.45 + tUv.x * 1.65 - tUv.y * 1.25) * 6.2831853);
  float holoBand = pow(holoWave, 2.4);

  float ambientShade = mix(1.0, 0.92 + 0.10 * lightSheet, smoothstep(0.0, 0.7, tiltMag) * art);
  vec3 col = c * microShadow * ambientShade;

  float brightGuard = 1.0 - 0.62 * smoothstep(0.72, 0.97, L);
  float darkGuard = smoothstep(0.02, 0.20, L);
  float foilReach = mix(0.88, (0.08 + 1.08 * lightSheet) * mix(0.45, 1.18, smoothstep(0.0, 0.62, tiltMag)), mix(aaFrm, aaArt, art));
  vec3 underFoil = rainbow * (0.010 + 0.34 * holoBand) * foilReach * mix(0.24 * frameCalm, darkGuard * brightGuard, art) * inkClean;
  col = screen(col, underFoil);

  vec3 holoGlint = rainbow * ridgeSpec * (0.48 + 0.88 * holoBand);
  float clearPeak = pow(max(ridgeSpec - 0.30, 0.0), 1.35) * 0.60;
  vec3 uvGloss = mix(vec3(1.0), rainbow, 0.22) * clearPeak;

  float glintInkScale = mix(0.80, 1.0, smoothstep(0.02, 0.18, L));
  col += (holoGlint * mix(0.68, glintInkScale * (1.0 - 0.32 * smoothstep(0.78, 0.98, L)), art) + uvGloss * mix(0.75, 1.0, art));

  col = mix(col, 0.93 + 0.07 * (1.0 - exp((0.93 - col) / 0.07)), step(0.93, col));

  float frameMix = mix(0.7, 1.0, art);
  float flatGlare = tuneGlare(length((p - uLight) * uCardK), 1.35, 3.0, 0.32) * 0.55;
  return c + (col - c - flatGlare * uTLight * inkClean) / frameMix;
}
`;
