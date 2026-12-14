// Void: a roguelike "void-touched" black hole punched into the card's art window.
// Spliced into CARD_FS after COMMON, TUNE_GLSL, RANGE_GLSL and LETTERING_GLSL.
//
// A pure #000000 event-horizon disc ringed by a thin, pixel-stepped blazing accretion ring
// (over-white photon inner edge stepping outward through orange and crimson to electric violet)
// warps and stretches the picture toward the hole while small pixel specks spiral inward.
// Tilting slides the hole opposite to the tilt as if set deep behind the card; at a hard tilt
// the ring flares and the nearest frame edge bows inward by a few pixels.

export const VOID_GLSL = /* glsl */ `
// A period near \`want\` seconds that an exported loop (uLoop) holds an exact whole number of times.
float vdPeriod(float want) {
  return uLoop > 0.0 ? uLoop / max(1.0, floor(uLoop / want + 0.5)) : want;
}

// Signed distance to an axis-aligned rounded box (centre mid, half-size halfS, corner radius rad).
float vdBox(vec2 p, vec2 mid, vec2 halfS, float rad) {
  vec2 q = abs(p - mid) - halfS + rad;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
}

// Outward unit normal of the rounded art-window box, so frame pull bends cleanly perpendicular to the border.
vec2 vdBoxNormal(vec2 p, vec2 mid, vec2 halfS, float rad) {
  vec2 d = p - mid;
  vec2 sgn = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
  vec2 q = abs(d) - halfS + rad;
  vec2 w = max(q, 0.0);
  float wl = length(w);
  return wl > 1e-5 ? sgn * (w / wl) : sgn * (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
}

// Undo tuneColor's hue/saturation on the warped picture difference so Shine's Hue/Sat sliders
// recolour the accretion plasma without tinting the picture itself.
vec3 vdUntune(vec3 d) {
  if (uTHue == 0.0 && uTSat == 1.0) return d;
  float s = max(uTSat, 0.02);
  d = (d - (1.0 - s) * luma(d)) / s;
  if (uTHue != 0.0) {
    const vec3 k = vec3(0.57735);
    float a = -uTHue * 6.2831853, ca = cos(a);
    d = d * ca + cross(k, d) * sin(a) + k * dot(k, d) * (1.0 - ca);
  }
  return d;
}

// Chromatic-preserving thermal plasma bands:
// band 0 = over-white photon edge (> 1.0), band 1 = incandescent gold,
// band 2 = fiery solar orange, band 3 = hot crimson-magenta,
// band 4 = bright electric violet, band 5 = deep royal amethyst outer rim.
vec3 vdPlasmaBand(int band, float doppPos) {
  if (band <= 0) return vec3(2.50, 2.42, 2.26) * (1.0 + 0.35 * doppPos);
  if (band == 1) return vec3(1.62, 0.90 + 0.08 * doppPos, 0.11);
  if (band == 2) return vec3(1.38, 0.42 + 0.06 * doppPos, 0.04);
  if (band == 3) return vec3(0.96, 0.12, 0.54);
  if (band == 4) return vec3(0.52, 0.11, 1.00);
  return vec3(0.28, 0.06, 0.76);
}

vec3 voidHole(vec3 c, vec2 uv, vec2 t, float lod, vec3 m) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 p = ruv * uCardK;

  // Art window in isotropic short-side units (never assuming 5:7).
  vec2 artMin = uArt.xy * uCardK;
  vec2 artMax = uArt.zw * uCardK;
  vec2 artMid = 0.5 * (artMin + artMax);
  vec2 artHalf = 0.5 * (artMax - artMin);
  float artRad = 0.03375; // matches face.ts ART_R = 0.075 * 0.45

  // Pixel grid: matches Pixel Art mode when on, coarse enough to stay crisp on mini hand cards.
  float G = uDot > 0.5 ? uDot : (uPlate > 0.5 ? 96.0 : 44.0);
  vec2 cell = floor(p * G);
  vec2 qp = (cell + 0.5) / G;

  // Event-horizon radius: bold enough for mini hand cards, compact enough to keep >95% of the art clear.
  float scaleK = clamp(pow(uTScale, 0.6), 0.62, 1.42);
  float fitK = min(1.0, min(artHalf.x, artHalf.y) / 0.26);
  float R = (uPlate > 0.5 ? 0.076 : 0.088) * scaleK * fitK;

  // Opposite-tilt depth parallax: tilting right (t.x > 0) slides the hole left (-x);
  // tilting up (t.y > 0) slides the hole down (+y), with symmetric closest approach to all 4 edges.
  vec2 slide = vec2(-t.x, t.y);
  float tiltMag = length(slide);
  vec2 ts = (slide / (1.0 + 0.24 * tiltMag)) * 1.16;
  vec2 restP = artMid + vec2(0.0, -0.035 * artHalf.y);
  vec2 stopDist = vec2(R + 0.088);
  vec2 loStop = artMin + stopDist;
  vec2 hiStop = artMax - stopDist;
  vec2 room = vec2(
    ts.x < 0.0 ? max(restP.x - loStop.x, 0.015) : max(hiStop.x - restP.x, 0.015),
    ts.y < 0.0 ? max(restP.y - loStop.y, 0.015) : max(hiStop.y - restP.y, 0.015)
  );
  vec2 clampPad = vec2(R + 0.038);
  vec2 holeP = clamp(restP + ts * room, artMin + clampPad, artMax - clampPad);

  // Hard-tilt factor: quiet during gentle idle Sway, strong on deliberate >= 15-degree tilts.
  float hardTilt = smoothstep(0.46, 0.86, tiltMag);

  // Nearest frame-edge pull at a hard tilt: smoothly bows BOTH the frame stock and its 4*S dark inner rule
  // inward along the border normal by ~5-7 px on all 4 edges, leaving outer rim & nameplate sharp.
  float hasFrame = step(0.005, uArt.x + (1.0 - uArt.z) + uArt.y + (1.0 - uArt.w));
  float sd0 = vdBox(p, artMid, artHalf, artRad);
  vec2 boxOutN = vdBoxNormal(p, artMid, artHalf, artRad);
  vec2 toHoleC = holeP - p;
  float distC = length(toHoleC);
  vec2 dirToHole = toHoleC / max(distC, 1e-4);
  float facingHole = smoothstep(0.15, 0.75, dot(-boxOutN, dirToHole));
  float outerSafe = smoothstep(0.024, 0.044, min(min(p.x, uCardK.x - p.x), min(p.y, uCardK.y - p.y)));
  float textSafe = 1.0 - smoothstep(0.012, 0.028, p.y - artMax.y);
  float borderBand = smoothstep(0.034, 0.0, abs(sd0));
  float holeNearEdge = exp(-(distC * distC) / 0.028) * smoothstep(0.32, 0.14, distC);
  float pullAmt = 0.056 * hardTilt * hasFrame * facingHole * borderBand * holeNearEdge * outerSafe * textSafe;
  vec2 frameShift = boxOutN * pullAmt;

  vec2 pFrame = p + frameShift;
  float sdPulled = vdBox(pFrame, artMid, artHalf, artRad);
  float aa = max(fwidth(sdPulled), 0.0007);
  float inArt = 1.0 - smoothstep(-aa, aa, sdPulled);

  // Outside the deformed art window: sample the smoothly bowed frame + dark inner rule.
  vec4 frSample = textureLod(uFace, clamp(pFrame / uCardK, vec2(0.001), vec2(0.999)), lod);
  vec3 frameCol = frSample.rgb / max(frSample.a, 1e-4);

  // Gravitational lensing & Kerr spiral frame-dragging inside the art window.
  vec2 dCont = p - holeP;
  float rCont = length(dCont);
  float uCont = max(rCont - R, 0.0);
  float lensReach = 0.35 * scaleK;
  float lensEnv = smoothstep(lensReach, R * 1.04, rCont);
  // Strictly monotonic inward pull (dr_src / dr > 0.25 everywhere) so art stretches 3.5x into the ring without folding.
  float radialPull = (0.068 * scaleK) * exp(-uCont / (0.094 * scaleK)) * lensEnv;
  // Frame-dragging twist in the same clockwise direction as the spiraling specks.
  float twist = -0.50 * exp(-uCont / (0.072 * scaleK)) * lensEnv;
  float ct = cos(twist), st = sin(twist);
  vec2 dTwisted = mat2(ct, st, -st, ct) * dCont;
  vec2 dirOut = dTwisted / max(rCont, 1e-4);
  vec2 pLensed = holeP + dTwisted + dirOut * radialPull;
  // Keep art lookup strictly inside the art window so frame/nameplate pixels never bleed into the sky.
  vec2 inset = vec2(1.5 / max(uFaceTexels, 512.0)) * uCardK;
  vec2 artUvClamped = clamp(pLensed, artMin + inset, artMax - inset) / uCardK;
  vec4 artSample = textureLod(uFace, artUvClamped, lod);
  vec3 warpedArt = artSample.rgb / max(artSample.a, 1e-4);

  // 3D gravitational funnel surface relief: directional slope shading & glossy rim highlight where the card curves down.
  vec2 lightDir = normalize((uLight - ruv) * uCardK + vec2(-0.15, -0.22));
  float funnelSlope = exp(-uCont / (0.074 * scaleK)) * lensEnv * (1.0 - smoothstep(R * 1.15, R * 0.85, rCont));
  float rimLit = dot(-dCont / max(rCont, 1e-4), lightDir);
  warpedArt *= 1.0 + funnelSlope * (0.24 * max(rimLit, 0.0) - 0.16 * max(-rimLit, 0.0));
  warpedArt += uTLight * pow(max(rimLit, 0.0), 3.0) * funnelSlope * 0.18;

  vec3 baseCol = mix(frameCol, warpedArt, inArt);

  // Loop-synchronized spiral phase (0..1, exact integer cycles per uLoop, frozen at 0 under reduced motion).
  float P = vdPeriod(1.5);
  float phase = fract(uTime / P);
  float tau = phase * 6.2831853;

  // Pixel-stepped polar coordinates around the hole for the event horizon and blazing accretion ring.
  vec2 dq = qp - holeP;
  float r = length(dq);
  float ang = atan(dq.y, dq.x) - uTAngle;

  // Relativistic Doppler beaming direction: distinct crescent asymmetry at rest, swinging & surging with tilt.
  vec2 beamDir = tiltMag > 0.05 ? normalize(mix(vec2(0.76, -0.65), slide / tiltMag, smoothstep(0.05, 0.28, tiltMag))) : vec2(0.76, -0.65);
  float doppler = dot(dq / max(r, 1e-4), beamDir);
  float doppPos = max(doppler, 0.0);

  // Bold 3-arm + 5-arm logarithmic spiral plasma tongues whipping around the disc (exact integer harmonics in tau,
  // radial winding kept < 1 in d(ringW)/dr so every spiral flame tongue stays connected without detached islands).
  float logR = log(max(r / max(R, 1e-4), 1.0));
  float armWave = 0.5 + 0.5 * sin(ang * 3.0 - logR * 6.5 - tau);
  float fineWave = 0.5 + 0.5 * sin(ang * 5.0 - logR * 9.5 - tau * 2.0);
  float spiralReach = pow(armWave, 1.3) * 0.70 + fineWave * 0.30;

  // Connected hard-tilt flare crests: 2 swept spiral flame tongues swell directly out of ringW on the leading side
  // (zero gap, zero detached dark claws).
  float flareWave = pow(0.5 + 0.5 * sin(ang * 2.0 - logR * 5.5 - tau), 1.5);
  float flareCrest = hardTilt * smoothstep(-0.15, 0.80, doppler) * flareWave;

  float baseW = (uPlate > 0.5 ? 0.032 : 0.042) * scaleK * fitK;
  float crescent = 1.0 + (0.28 + 0.42 * hardTilt) * pow(doppPos, 1.3) - 0.14 * max(-doppler, 0.0);
  float ringW = baseW * crescent * (0.76 + 0.56 * spiralReach) + baseW * 0.62 * flareCrest;
  float dr = r - R;
  float photonW = (1.08 + 0.58 * hardTilt * pow(doppPos, 2.0)) / G;

  // Channel-selective violet aura just outside the quantized ring: absorbs green & part of red while keeping
  // blue luminous, so over yellow suns and coral-red hearts it glows rich royal violet (zero black soot or brown mud).
  float amethystOuter = ringW + 0.92 / G;
  if (dr >= amethystOuter && inArt > 0.2) {
    float aura = exp(-(dr - amethystOuter) / (baseW * 0.58));
    vec3 vFilter = vec3(baseCol.r * 0.44, baseCol.g * 0.12, max(baseCol.b * 0.96, luma(baseCol) * 0.80));
    baseCol = mix(baseCol, vFilter, aura * 0.72);
    vec3 coronaTint = mix(vec3(0.46, 0.10, 0.98), vec3(1.20, 0.38, 0.12), doppPos * (0.26 + 0.48 * hardTilt));
    baseCol += coronaTint * aura * (0.34 + 0.28 * hardTilt);
  }

  // Pixel-stepped accretion ring:
  // over-white inner photon rim -> gold -> fiery solar orange -> crimson -> electric violet -> royal amethyst rim.
  if (dr >= 0.0 && dr < amethystOuter && inArt > 0.25) {
    if (dr < photonW) {
      baseCol = vdPlasmaBand(0, doppPos);
    } else if (dr < ringW) {
      float uOuter = (dr - photonW) / max(ringW - photonW, 1e-4);
      int band = uOuter < 0.24 ? 1 : uOuter < 0.56 ? 2 : uOuter < 0.78 ? 3 : 4;
      baseCol = vdPlasmaBand(band, doppPos);
    } else {
      // 1-cell royal amethyst outer pixel step: blends cleanly with bright & dark art without turning black.
      vec3 ame = vdPlasmaBand(5, doppPos);
      vec3 vBase = vec3(baseCol.r * 0.35, baseCol.g * 0.08, max(baseCol.b, luma(baseCol) * 0.75));
      baseCol = mix(vBase, ame, 0.82);
    }
  }

  // Hard-tilt apex photon flash: crisp integer-snapped white-gold-orange pixel diamond & short cross glint
  // anchored on the leading inner photon rim (bright emissive light only, never darkening).
  if (hardTilt > 0.08 && inArt > 0.35 && r >= R) {
    vec2 flareCell = floor((holeP + beamDir * (R + photonW * 0.5)) * G);
    vec2 df = abs(cell - flareCell);
    float manh = df.x + df.y;
    bool shortCross = (df.x < 0.5 && df.y <= 3.0) || (df.y < 0.5 && df.x <= 3.0);
    if (manh <= 2.0 || (hardTilt > 0.45 && shortCross)) {
      float dMax = max(df.x, df.y);
      vec3 gCol = manh < 0.5
        ? vec3(2.65, 2.56, 2.40)
        : dMax <= 1.0
          ? vec3(2.25, 1.88, 1.05)
          : dMax <= 2.0
            ? vec3(1.58, 0.72, 0.14)
            : vec3(1.30, 0.42, 0.10);
      float w = hardTilt * (dMax <= 1.0 ? 1.0 : dMax <= 2.0 ? 0.85 : 0.65);
      baseCol = mix(baseCol, max(baseCol, gCol), w);
    }
  }

  // Inward-spiraling pixel specks: 9 golden-angle diagonal spiral comets on main cards (pow(s, 1.35) so 6-7 stay
  // clearly visible around the ring in every frame), 6 tight 1-cell sparks on mini hand cards.
  float speckOuter = R + baseW * (uPlate > 0.5 ? 4.2 : 2.35);
  float borderClear = smoothstep(-0.004, -0.026, sdPulled);
  if (r >= R && r < speckOuter + 2.0 / G && borderClear > 0.02) {
    int count = uPlate > 0.5 ? 9 : 6;
    for (int i = 0; i < 9; i++) {
      if (i >= count) break;
      float fi = float(i);
      // Exact 1 cycle per P -> 100% seamless loop closure on uLoop.
      float s = fract(phase + fi / float(count));
      float life = smoothstep(0.03, 0.13, s) * (1.0 - smoothstep(0.88, 0.98, s)) * borderClear;
      if (life <= 0.01) continue;

      float rJitter = (hash12(vec2(fi, 7.3)) - 0.5) * 0.009 * scaleK;
      float rStart = speckOuter - 0.008 + rJitter;
      float rEnd = R + baseW * 0.62;
      float armBase = fi * 2.3999632 + uTAngle + 0.35;
      const float W = 1.75;

      float spow = pow(s, 1.35);
      float rNow = mix(rStart, rEnd, spow);
      float drDs = 1.35 * pow(max(s, 0.06), 0.35) * abs(rStart - rEnd);
      float daDs = W * (1.0 + 1.1 * s);
      float vArc = sqrt(drDs * drDs + (rNow * daDs) * (rNow * daDs));
      float dsStep = (0.82 / G) / max(vArc, 0.02);

      int segs = uPlate < 0.5 ? 1 : (s > 0.34 ? 3 : 2);
      for (int k = 0; k < 3; k++) {
        if (k >= segs) break;
        float sk = clamp(s - float(k) * dsStep, 0.0, 1.0);
        float rk = mix(rStart, rEnd, pow(sk, 1.35));
        float ak = armBase + W * (sk + 0.55 * sk * sk);
        vec2 spCell = floor((holeP + vec2(cos(ak), sin(ak)) * rk) * G);
        if (cell.x == spCell.x && cell.y == spCell.y) {
          vec3 sCol = k == 0
            ? (s > 0.52 ? vec3(2.40, 2.30, 2.12) : vec3(1.72, 1.00, 0.24))
            : k == 1
              ? vec3(1.40, 0.45, 0.07)
              : vec3(0.58, 0.14, 1.00);
          float w = (k == 0 ? 1.0 : k == 1 ? 0.90 : 0.80) * life;
          // Chromatic violet backing instead of dark soot so comets sparkle cleanly on bright yellow/red art too.
          vec3 vBacked = vec3(baseCol.r * 0.35, baseCol.g * 0.08, max(baseCol.b * 0.95, luma(baseCol) * 0.72));
          baseCol = mix(baseCol, max(vBacked, sCol), w);
          break;
        }
      }
    }
  }

  // Event-horizon interior: true #000000 black, cancelling overhead card-stock specular glare inside the hole.
  float holeMask = (r < R ? 1.0 : 0.0) * step(0.5, inArt);
  if (holeMask > 0.5) {
    float glareD = length((ruv - uLight) * uCardK);
    vec3 cancelGlare = uLayer < 0.5
      ? tuneGlare(glareD, 1.35, 3.0, 0.32) * (1.0 - 0.6 * uSpot.y) * uTLight + vec3(0.02)
      : vec3(0.0);
    baseCol = -cancelGlare;
  }

  // Split picture relocation (kept in the picture's own hue/sat) from emissive plasma light (tuned by Hue/Sat),
  // and compensate for shaders.ts's 0.7 frame softening on layer 1 so pulled frame borders never ghost.
  vec3 picBase = mix(frameCol, warpedArt, inArt) * (1.0 - holeMask);
  vec3 finishDelta = baseCol - picBase;
  vec3 target = c + vdUntune(picBase - c) + finishDelta;
  float frameK = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, m.r);
  return c + (target - c) / frameK;
}
`;
