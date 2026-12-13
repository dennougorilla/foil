// Ghost finish: the ghost-rare print treatment of collectible card games.
//
// Inside the art window the picture loses almost all of its ink and becomes a two-finish metallic
// relief: luminous satin-frosted silvery-white embossed plateaus floating in 3D over a sunken,
// optically smooth mirror-polished volume-hologram well. Straight on it looks almost colorless and
// ghostly; at an angle the mirror well drops into deep obsidian-cobalt shade while an asymmetric
// blazed cold Bragg hologram (flipping completely between emerald green, sapphire blue and
// electric violet with tilt direction), sequential per-tier facet flashes, a sleek specular studio
// reflection bar, and a displaced subsurface holographic ghost phantom blaze out of real depth.
// The card frame and printed words keep their normal print. Spliced into metal.ts after RELIEF_GLSL.

export const GHOST_GLSL = /* glsl */ `
const float GH_PARALLAX = 0.040;
const float GH_FOCUS = 0.22;

// Undo tuneColor on the bleached silver relief itself so Hue and Saturation in Shine steer only
// the cold holographic bloom while the bleached ghost art stays silvery-white.
vec3 ghUntune(vec3 d) {
  float s = max(uTSat, 0.02);
  d = (d - (1.0 - s) * luma(d)) / s;
  if (uTHue != 0.0) {
    const vec3 k = vec3(0.57735);
    float a = -uTHue * 6.2831853, ca = cos(a);
    d = d * ca + cross(k, d) * sin(a) + k * dot(k, d) * (1.0 - ca);
  }
  return d;
}

// Pure cold laser-hologram wavelengths: royal sapphire, laser cyan, vivid ghost emerald,
// deep indigo and electric amethyst-violet. Never visits warm yellow, orange or red.
vec3 ghCold(float phase) {
  float x = fract(phase) * 5.0;
  vec3 c0 = vec3(0.08, 0.36, 1.00); // royal sapphire blue
  vec3 c1 = vec3(0.02, 0.90, 0.94); // laser cyan
  vec3 c2 = vec3(0.02, 0.98, 0.50); // vivid ghost emerald
  vec3 c3 = vec3(0.24, 0.18, 0.98); // deep indigo
  vec3 c4 = vec3(0.64, 0.16, 1.00); // electric violet
  return x < 1.0 ? mix(c0, c1, smoothstep(0.0, 1.0, x))
       : x < 2.0 ? mix(c1, c2, smoothstep(0.0, 1.0, x - 1.0))
       : x < 3.0 ? mix(c2, c3, smoothstep(0.0, 1.0, x - 2.0))
       : x < 4.0 ? mix(c3, c4, smoothstep(0.0, 1.0, x - 3.0))
                 : mix(c4, c0, smoothstep(0.0, 1.0, x - 4.0));
}

vec3 ghFaceCol(vec2 q, float k) {
  vec4 f = textureLod(uFace, q, k);
  return f.rgb / max(f.a, 1e-4);
}

vec2 ghClampArt(vec2 q, vec2 pad) {
  if (uLayer > 0.5 || uArt.y < 0.005) return clamp(q, pad, 1.0 - pad);
  vec2 qc = clamp(q, uArt.xy + vec2(pad.x, pad.y * 1.25), uArt.zw - pad);
  // Keep shifted samples inside the art window's rounded corners (ART_R = 0.03375 short sides).
  vec2 kc = qc * uCardK, lo = uArt.xy * uCardK + 0.038, hi = uArt.zw * uCardK - 0.038;
  vec2 dv = kc - clamp(kc, lo, hi);
  float d2 = dot(dv, dv);
  if (d2 > 0.000729) kc -= dv * (1.0 - 0.027 * inversesqrt(d2));
  return kc / uCardK;
}

// Smooth flat-topped bas-relief 3D height (0.04 = sunken mirror-hologram well, 1 = nearest foreground).
float ghDepth(vec2 q, float gain, vec2 mt, vec2 pad, float unflooded, vec3 bgCol) {
  vec2 qc = ghClampArt(q, pad);
  vec2 d1 = mt * 0.85;
  vec4 rm = 0.5 * (texture(uReliefMap, ghClampArt(qc + d1, pad)) + texture(uReliefMap, ghClampArt(qc - d1, pad)));
  vec2 qa = clamp((qc - uArt.xy) / max(uArt.zw - uArt.xy, vec2(1e-3)), 0.0, 1.0);
  float macro = clamp((reliefLum(qc, 5.0) - uRelief.x) * gain, 0.0, 1.0);

  float colRescue = unflooded < 0.98 ? (1.0 - unflooded) * smoothstep(0.22, 0.34, length(ghFaceCol(qc, 4.2) - bgCol)) : 0.0;
  float skyField = 0.0;
  float darkFg = 0.0;
  if (unflooded > 0.02 || qa.y > 0.48) {
    float broad = clamp((reliefLum(qc, 6.0) - uRelief.x) * gain, 0.0, 1.0);
    skyField = unflooded * (1.0 - smoothstep(0.38, 0.64, qa.y)) * (1.0 - smoothstep(0.55, 0.82, macro)) * (1.0 - smoothstep(0.08, 0.24, abs(macro - broad)));
    darkFg = smoothstep(0.50, 0.94, qa.y) * smoothstep(0.02, 0.22, broad - macro + 0.14) * (0.48 + 0.42 * (1.0 - macro));
  }
  float subjectMask = max(smoothstep(0.18, 0.78, rm.r), colRescue) * (1.0 - 0.85 * skyField);
  float sub = max(0.36 + 0.56 * mix(rm.g, macro, 0.30), darkFg);
  return clamp(mix(0.04, sub, subjectMask), 0.0, 1.0);
}

// Rigid front-to-back raymarch across the embossed relief over the continuous mirror-hologram well.
vec2 ghMarch(vec2 at, vec2 span, float gain, vec2 pad, vec2 mt, float unflooded, vec3 bgCol, out float hitH) {
  if (dot(span, span) < 1e-9) {
    hitH = ghDepth(at, gain, mt, pad, unflooded, bgCol);
    return ghClampArt(at, pad);
  }
  const int N = 6;
  float hPrev = 1.0;
  for (int i = 0; i <= N; i++) {
    float h = 1.0 - float(i) / float(N);
    vec2 cand = ghClampArt(at + span * (GH_FOCUS - h), pad);
    if (ghDepth(cand, gain, mt, pad, unflooded, bgCol) >= h) {
      float lo = h, hi = hPrev;
      if (i > 0) {
        for (int j = 0; j < 2; j++) {
          float mid = 0.5 * (lo + hi);
          if (ghDepth(ghClampArt(at + span * (GH_FOCUS - mid), pad), gain, mt, pad, unflooded, bgCol) >= mid) lo = mid;
          else hi = mid;
        }
      }
      hitH = lo;
      return ghClampArt(at + span * (GH_FOCUS - lo), pad);
    }
    hPrev = h;
  }
  hitH = 0.04;
  return ghClampArt(at + span * GH_FOCUS, pad);
}

vec3 ghost(vec3 c, vec2 puv, vec2 t, float lod, float art) {
  vec2 p = tuneFaceUv(puv);
  float place = uLayer > 0.5 ? 1.0 : art;
  if (place < 0.004) return c;

  vec2 texel = 1.0 / vec2(textureSize(uFace, 0));
  vec2 mt = 1.0 / vec2(textureSize(uReliefMap, 0));
  vec2 pad = uLayer > 0.5 ? texel * 2.0 : texel * 6.0;
  vec2 fw = max(fwidth(vUv), texel * 0.25);
  float px = max(log2(max(fw.x / texel.x, fw.y / texel.y)), lod);
  float gain = 1.0 / max(uRelief.y - uRelief.x, 0.28);

  // Sample two upper-interior backdrop points (clear of corner card indices) to detect flooded backdrops.
  vec2 bgUv1 = mix(uArt.xy, uArt.zw, vec2(0.26, 0.06));
  vec2 bgUv2 = mix(uArt.xy, uArt.zw, vec2(0.74, 0.06));
  float unflooded = smoothstep(0.30, 0.75, min(texture(uReliefMap, bgUv1).r, texture(uReliefMap, bgUv2).r));
  vec3 bgCol = 0.5 * (ghFaceCol(bgUv1, 5.0) + ghFaceCol(bgUv2, 5.0));

  float tiltLen = length(t);
  vec2 tc = t * min(1.0, 1.35 / max(tiltLen, 1e-4));
  vec2 eye = vec2(-tc.x, tc.y);
  vec2 span = (eye * GH_PARALLAX * min(uIntensity, 1.4) * pow(uTScale, 0.35)) / uCardK;

  float depth;
  vec2 q = ghMarch(p, span, gain, pad, mt, unflooded, bgCol, depth);

  vec4 rm = texture(uReliefMap, q);
  vec3 cq = ghFaceCol(q, lod);
  float rawL = luma(cq);
  float Lraw = clamp((rawL - uRelief.x) * gain, 0.0, 1.0);

  // Shape-adaptive 2x2 pixel-art block Bayer-cancelling filter + raw-luminance soft coring:
  // cancels all 16 thresholds of 4x4 Bayer dithering on every card shape while keeping Moon craters,
  // Sun stripes, mountain ridges, 'A' emblems, shine slashes and clean illustration lines crisp.
  float kClean = max(px + 1.35, 2.45);
  float kForm = max(px + 3.45, 4.95);
  float kBroad = max(px + 4.45, 5.85);
  float halfBlock = uLayer > 0.5 ? 5.6 : max((uArt.z - uArt.x) / (texel.x * 144.0), (uArt.w - uArt.y) / (texel.y * 192.0));
  vec2 bOff = texel * max(halfBlock, exp2(px) * 1.4);
  vec2 bStep = bOff * 2.0;

  // Shared 3x3 lattice spaced by 1 pixel-art block (2 * bOff) gives the center and 4 neighbor 2x2
  // block averages in 9 taps instead of 20 taps.
  float t00 = reliefLum(ghClampArt(q - bStep, pad), kClean);
  float t10 = reliefLum(ghClampArt(q + vec2(0.0, -bStep.y), pad), kClean);
  float t20 = reliefLum(ghClampArt(q + vec2(bStep.x, -bStep.y), pad), kClean);
  float t01 = reliefLum(ghClampArt(q + vec2(-bStep.x, 0.0), pad), kClean);
  float t11 = reliefLum(ghClampArt(q, pad), kClean);
  float t21 = reliefLum(ghClampArt(q + vec2(bStep.x, 0.0), pad), kClean);
  float t02 = reliefLum(ghClampArt(q + vec2(-bStep.x, bStep.y), pad), kClean);
  float t12 = reliefLum(ghClampArt(q + vec2(0.0, bStep.y), pad), kClean);
  float t22 = reliefLum(ghClampArt(q + bStep, pad), kClean);

  float cNW = 0.25 * (t00 + t10 + t01 + t11);
  float cNE = 0.25 * (t10 + t20 + t11 + t21);
  float cSW = 0.25 * (t01 + t11 + t02 + t12);
  float cSE = 0.25 * (t11 + t21 + t12 + t22);
  float rawCleanC = 0.25 * (cNW + cNE + cSW + cSE);
  float rawCleanR = 0.5 * (cNE + cSE);
  float rawCleanL = 0.5 * (cNW + cSW);
  float rawCleanB = 0.5 * (cSW + cSE);
  float rawCleanU = 0.5 * (cNW + cNE);
  float cleanC = clamp((rawCleanC - uRelief.x) * gain, 0.0, 1.0);
  vec2 cleanGrad = vec2(rawCleanR - rawCleanL, rawCleanB - rawCleanU) * gain / bStep;

  vec3 formRaw = reliefTone(q, kForm, texel);
  vec3 form = vec3(clamp((formRaw.x - uRelief.x) * gain, 0.0, 1.0), formRaw.yz * gain);
  vec3 broadRaw = reliefTone(q, kBroad, texel);
  vec3 broadT = vec3(clamp((broadRaw.x - uRelief.x) * gain, 0.0, 1.0), broadRaw.yz * gain);

  float rawStep = max(abs(rawCleanC - formRaw.x), 0.72 * length(vec2(rawCleanR - rawCleanL, rawCleanB - rawCleanU)));
  float detailKeep = smoothstep(0.056, 0.106, rawStep);
  cleanGrad *= detailKeep;

  // High-contrast bright graphics (corner 'A' emblems, crisp star pinpoints, specular shine slashes)
  // tested in raw un-gained luminance so mid-tone Bayer dither never triggers it.
  float brightPin = smoothstep(0.68, 0.84, rawL) * smoothstep(0.22, 0.42, rawL - rawCleanC);

  vec2 dStep = mt * 2.0;
  float hR = ghDepth(ghClampArt(q + vec2(dStep.x, 0.0), pad), gain, mt, pad, unflooded, bgCol);
  float hL = ghDepth(ghClampArt(q - vec2(dStep.x, 0.0), pad), gain, mt, pad, unflooded, bgCol);
  float hB = ghDepth(ghClampArt(q + vec2(0.0, dStep.y), pad), gain, mt, pad, unflooded, bgCol);
  float hU = ghDepth(ghClampArt(q - vec2(0.0, dStep.y), pad), gain, mt, pad, unflooded, bgCol);
  vec2 dGrad = vec2((hR - hL) / (2.0 * dStep.x), (hB - hU) / (2.0 * dStep.y));

  vec2 dEdge = min(p - uArt.xy, uArt.zw - p) * uCardK;
  vec2 qEdge = min(q - uArt.xy, uArt.zw - q) * uCardK;
  float edgeClear = uLayer > 0.5 ? 1.0 : smoothstep(0.008, 0.026, min(dEdge.x, dEdge.y));
  float qClear = uLayer > 0.5 ? 1.0 : smoothstep(0.016, 0.042, min(qEdge.x, qEdge.y)) * edgeClear;
  float qTopClear = uLayer > 0.5 ? 1.0 : smoothstep(0.028, 0.056, (q.y - uArt.y) * uCardK.y);
  float mapClear = qClear * qTopClear;

  // Two-finish physical material: Luminous Frosted-Silver Subject vs Optically Smooth Mirror Well
  float isSubject = clamp(max(smoothstep(0.14, 0.40, depth), brightPin * 0.86), 0.0, 1.0);

  vec2 subjSlope = (dGrad * 0.012 * mapClear + (form.yz * 0.0085 + cleanGrad * (0.0055 * isSubject + 0.0012)) * qClear) / uCardK;
  vec3 N = normalize(vec3(-subjSlope, 1.0));
  vec3 Nmirror = normalize(vec3((-broadT.yz * 0.0020 * qClear) / uCardK, 1.0));

  float coredCleanC = mix(mix(form.x, rm.g, 0.25), cleanC, detailKeep);
  float subjCleanL = mix(coredCleanC, Lraw, brightPin * 0.85);
  float fieldCleanL = mix(form.x, subjCleanL, clamp(brightPin + 0.20 * detailKeep, 0.0, 1.0));
  float baseL = mix(fieldCleanL, subjCleanL, isSubject);
  float smoothL = clamp(baseL + (form.x - broadT.x) * 0.38 * isSubject, 0.0, 1.0);

  vec2 lp = (uLight - p) * uCardK;
  vec3 Ld = normalize(vec3(lp * 1.25 + vec2(-0.26, -0.34) - eye * 0.52, 0.48));
  vec3 V = normalize(vec3(uCardK * 0.5 - p * uCardK - tc * 1.28, 2.28));
  vec3 Hv = normalize(Ld + V);

  float bevel = dot(N, Ld) - Ld.z;
  float slopeMag = length(subjSlope);
  float edgeSteep = smoothstep(0.05, 0.36, slopeMag);
  float crease = clamp((form.x - cleanC) * 3.2, 0.0, 1.0) * detailKeep * isSubject;

  vec2 lightStep = normalize(Ld.xy + 1e-5) / uCardK;
  float hTowardLight = ghDepth(ghClampArt(q + lightStep * 0.012, pad), gain, mt, pad, unflooded, bgCol);
  float castOcc = clamp((hTowardLight - depth - 0.08) * 3.4, 0.0, 1.0) * mapClear;

  vec3 Rm = reflect(-V, Nmirror);
  vec2 r2 = Rm.xy / max(Rm.z, 0.25);
  float studioStrip = exp(-pow((dot(r2, vec2(0.78, -0.62)) + 0.12) / 0.085, 2.0));
  float studioSoft = exp(-dot(r2 - vec2(-0.16, -0.20), r2 - vec2(-0.16, -0.20)) / 0.06);
  float mirrorSheen = (studioStrip * 0.48 + studioSoft * 0.26) * uTGlare;
  float bevelPeak = pow(max(dot(N, Hv), 0.0), mix(28.0, 98.0, clamp(uTSharp / 2.0, 0.0, 1.0))) * edgeSteep * uTGlare;

  // Quantized micro-grating ruling per relief plateau (4 discrete azimuths: facets flash in sequence!).
  float tierIdx = floor(clamp(rm.g, 0.0, 0.999) * 4.0);
  float gratAng = tierIdx * 0.7854 + 0.35;
  vec2 gratDir = vec2(cos(gratAng), sin(gratAng));
  vec2 tp = asTrading(puv);
  float gratCoord = dot(tp, gratDir) * 230.0;
  float gratAA = 1.0 - smoothstep(0.20, 0.46, fwidth(gratCoord));
  float frostGrain = (vnoise(vec2(gratCoord, dot(tp, vec2(-gratDir.y, gratDir.x)) * 28.0)) - 0.5) * 0.028 * gratAA;

  float subjTone = mix(0.56, 0.88, pow(smoothL, 0.78)) + frostGrain;
  float fieldTone = mix(0.42, 0.58, smoothL) + mirrorSheen * 0.22;
  float baseTone = mix(fieldTone, subjTone, isSubject);

  float litWall = max(bevel, 0.0) * 1.35;
  float darkWall = max(-bevel, 0.0) * 1.45;

  vec3 traceInk = mix(vec3(smoothL), cq, 0.035);
  vec3 deepShadow = vec3(0.08, 0.10, 0.15);
  vec3 paleSilver = vec3(0.93, 0.95, 0.99);
  vec3 silver = mix(vec3(0.24, 0.28, 0.36), paleSilver, clamp(baseTone + litWall * 0.48, 0.0, 1.0));
  silver = mix(silver, silver * (0.90 + 0.20 * traceInk), 0.24);
  float shadowAmt = clamp(darkWall * 0.66 + crease * 0.62 + castOcc * (0.34 + 0.34 * (1.0 - isSubject)), 0.0, 0.85);
  silver = mix(silver, deepShadow, shadowAmt);
  silver += vec3(0.98, 0.99, 1.0) * (bevelPeak * 0.68 + litWall * edgeSteep * 0.24);

  // ---- Angle-triggered Cold Bragg Volume Hologram (15°+ Event & Complete Left/Right Color Flip!) ----
  float wake = smoothstep(0.035, 0.28, tiltLen);

  vec2 kp = (puv - 0.5) * uCardK;
  vec2 tiltDir = tiltLen > 1e-4 ? t / tiltLen : vec2(1.0, 0.0);

  float blaze = t.x * 0.68 + t.y * 0.46;
  float sweepCoord = dot(kp, vec2(0.82, 0.57)) * 1.12 - blaze * 2.05 + depth * 0.34;
  float crossCoord = dot(kp, vec2(-0.55, 0.83)) * 1.02 - (t.y * 1.40 - t.x * 0.82) + depth * 0.26;

  float curtain1 = pow(0.5 + 0.5 * cos(sweepCoord * 6.2831853), 2.8);
  float curtain2 = pow(0.5 + 0.5 * cos(crossCoord * 6.2831853 + 1.4), 3.6);

  float hueBase = 0.64 + blaze * 0.44 + (t.y * 0.24 - t.x * 0.14) + kp.x * 0.25 + kp.y * 0.18 + depth * 0.15;
  vec3 braggCol = ghCold(hueBase);
  vec3 crossCol = ghCold(hueBase + 0.38);

  float facetWave = cos(dot(gratDir, t) * 5.2 + tierIdx * 1.35 - dot(kp, gratDir) * 2.0);
  float tierFlash = pow(clamp(0.5 + 0.5 * facetWave, 0.0, 1.0), 5.0) * isSubject * wake;
  vec3 facetCol = ghCold(hueBase + 0.20 + tierIdx * 0.18);

  float bevelCatch = pow(clamp(dot(normalize(N.xy + 1e-5), tiltDir), 0.0, 1.0), 1.7) * edgeSteep * wake;

  // Displaced subsurface 3D holographic ghost phantom floating deeper inside the dark mirror cavity,
  // faded cleanly by qGhost's own margin from uArt so uReliefMap's inset box never leaves a line.
  vec2 qGhost = p + span * (1.18 - GH_FOCUS);
  vec2 gEdge = min(qGhost - uArt.xy, uArt.zw - qGhost) * uCardK;
  float gTopClear = uLayer > 0.5 ? 1.0 : smoothstep(0.036, 0.068, (qGhost.y - uArt.y) * uCardK.y);
  float ghostClear = (uLayer > 0.5 ? 1.0 : smoothstep(0.024, 0.054, min(gEdge.x, gEdge.y)) * gTopClear * edgeClear) * step(0.01, wake);
  float ghostH = ghostClear > 0.004 ? ghDepth(qGhost, gain, mt, pad, unflooded, bgCol) : 0.0;
  float ghostEcho = clamp((ghostH - depth - 0.12) * 3.2, 0.0, 1.0) * (1.0 - isSubject * 0.82) * wake * ghostClear;
  float gHR = ghostClear > 0.004 ? ghDepth(ghClampArt(qGhost + vec2(mt.x * 1.8, 0.0), pad), gain, mt, pad, unflooded, bgCol) : 0.0;
  float gHB = ghostClear > 0.004 ? ghDepth(ghClampArt(qGhost + vec2(0.0, mt.y * 1.8), pad), gain, mt, pad, unflooded, bgCol) : 0.0;
  float ghostRim = clamp(length(vec2(gHR - ghostH, gHB - ghostH)) * 3.8, 0.0, 1.0) * (1.0 - isSubject * 0.75) * wake * ghostClear;

  float subjectKeep = mix(0.13, mix(0.68, 0.88, smoothL), isSubject);
  vec3 tiltedBase = silver * mix(vec3(1.0), vec3(0.82, 0.88, 1.0) * subjectKeep, wake);
  tiltedBase *= 1.0 - 0.24 * shadowAmt * wake;

  vec3 holo = braggCol * (curtain1 * mix(1.24, 0.22, isSubject) + 0.08 * (1.0 - isSubject)) * wake;
  holo += crossCol * (curtain2 * mix(0.94, 0.15, isSubject)) * wake;
  holo += mix(facetCol, vec3(0.88, 0.96, 1.0), 0.28) * tierFlash * (0.48 + 0.34 * edgeSteep);
  holo += mix(braggCol, vec3(0.94, 0.99, 1.0), 0.45) * bevelCatch * 0.98;
  holo += ghCold(hueBase + 0.50) * (ghostEcho * 0.46 + ghostRim * 0.72);

  float mirrorBar = mirrorSheen * mix(0.85, 0.22, isSubject) * wake;
  vec3 specPeak = mix(vec3(0.94, 0.98, 1.0), braggCol, 0.20) * (mirrorBar + bevelPeak * wake * 0.76) * edgeClear;

  float frameShadow = uLayer > 0.5 ? 0.0 : (1.0 - smoothstep(0.0, 0.013, min(dEdge.x, dEdge.y))) * (0.34 + 0.18 * wake);
  tiltedBase *= 1.0 - frameShadow;

  vec3 restWhisper = vec3(-0.008, 0.002, 0.015) * (1.0 - wake);
  vec3 ghostRest = clamp(tiltedBase + restWhisper, 0.0, 1.0);

  vec3 combined = screen(ghostRest, clamp(holo * 0.90, 0.0, 1.0)) + holo * 0.14;
  // Keep etched grooves (Moon craters, Sun stripes, ridge creases) legible even at peak facet flash.
  combined *= 1.0 - 0.26 * crease * wake;
  combined = mix(combined, 0.87 + 0.13 * (1.0 - exp(-(combined - 0.87) / 0.13)), step(vec3(0.87), combined));
  combined = clamp(combined + specPeak * (1.0 - frameShadow), 0.0, 1.0);

  float coreGlare = tuneGlare(length((p - uLight) * uCardK), 1.35, 3.0, 0.32) * (1.0 - 0.6 * uSpot.y);

  float word = uLayer > 0.5 ? 0.0 : smoothstep(0.15, 0.65, textureLod(uTextMap, p, 0.0).r);
  float mask = place * (1.0 - word);

  vec3 baseTarget = mix(c, ghostRest, mask);
  vec3 holoDelta = (combined - ghostRest - coreGlare * uTLight * 0.85) * mask;
  return c + ghUntune(baseTarget - c) + holoDelta;
}
`;
