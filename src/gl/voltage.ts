// Voltage (shader 116): an overcharged electric status on the card.
// Spliced into CARD_FS by src/gl/finishes/light.ts after COMMON and TUNE_GLSL, so hash12, hash22,
// vnoise, rgb2hsv, luma, tuneFaceUv, uCardK, uArt, uLight, uTime, uLoop, uDot, uPlate and uLayer
// are in scope.
//
// At rest, the frame reads as a brushed metal housing with a recessed dark rabbet and an inlaid
// conductive metal collar + corner studs around uArt, while thin multi-jag pixel-stepped 3-band
// arcs crawl down the center of the collar and jump across corners on an accented rhythm. Tilting
// builds visible charge toward the high-side launch rail, and past a threshold a 2-octave branching
// 3-band bolt snaps across the picture toward the low side of the tilted card — raking nearby
// picture edges with directional electric rim-light, flashing on impact, leaving a razor-thin
// dashed afterimage and dropping 3-band pixel sparks under gravity from the strike point before
// settling.
// Every clock read goes through vtClock()/vtPeriod(), so exported loops close without a seam and
// reduced motion holds completely still.

export const VOLTAGE_SHADER = 116;

export const VOLTAGE_GLSL = /* glsl */ `
// A period near \`want\` seconds that an exported loop (uLoop > 0) holds a whole number of times.
float vtPeriod(float want) {
  return uLoop > 0.0 ? uLoop / max(1.0, floor(uLoop / want + 0.5)) : want;
}

// Clock in cycles of \`want\` seconds; the sole reader of uTime so every animation closes on uLoop.
float vtClock(float want) {
  return uTime / vtPeriod(want);
}

// Cycle index wrapped to the exported loop so random seeds repeat seamlessly across the loop seam.
float vtCycle(float x, float period) {
  return uLoop > 0.0 ? mod(floor(x), max(1.0, floor(uLoop / period + 0.5))) : floor(x);
}

mat2 vtRot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Euclidean distance from p to line segment a..b.
float vtSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0));
}

// Two-octave lightning knee offset for free-air bolts & corner jumps: broad asymmetric macro dogleg
// plus irregular sharp Z-jags.
float vtKnee(float k, float N, float amp, float seed) {
  float s = k / N;
  if (s <= 0.001 || s >= 0.999) return 0.0;
  float env = pow(sin(3.1415927 * s), 0.65);

  float gs = s * 3.0;
  float gk = floor(gs);
  float gf = fract(gs);
  float m0 = gk <= 0.01 ? 0.0 : (hash12(vec2(gk + 11.0, seed)) - 0.5) * 1.15;
  float m1 = gk >= 1.99 ? 0.0 : (hash12(vec2(gk + 12.0, seed)) - 0.5) * 1.15;
  float macro = mix(m0, m1, gf);

  float h1 = hash12(vec2(k * 1.73, seed + 3.1));
  float h2 = hash12(vec2(k * 2.91 + 7.0, seed));
  float flip = mod(k + step(0.76, h2), 2.0) < 0.5 ? 1.0 : -1.0;
  float fine = flip * (0.24 + 0.52 * h1);

  return (macro * 0.68 + fine * 0.62) * amp * env;
}

// Centered tight zig-zag knee for frame-collar arcs so they dance briskly inside the metal channel
// without drifting off the rail into the art border.
float vtRailKnee(float k, float N, float amp, float seed) {
  float s = k / N;
  if (s <= 0.001 || s >= 0.999) return 0.0;
  float h1 = hash12(vec2(k * 1.91, seed + 2.3));
  float h2 = hash12(vec2(k * 3.17 + 5.0, seed));
  float flip = mod(k + step(0.78, h2), 2.0) < 0.5 ? 1.0 : -1.0;
  return flip * (0.35 + 0.65 * h1) * amp;
}

// O(1) distance to an N-segment jagged polyline from A to B (mode 0 = free bolt, mode 1 = centered rail).
float vtJagDist(vec2 qp, vec2 A, vec2 B, float N, float amp, float seed, int railMode, out float alongOut) {
  vec2 ab = B - A;
  float len = max(length(ab), 1e-4);
  vec2 dir = ab / len;
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 rel = qp - A;
  float u = dot(rel, dir) / len;
  alongOut = u;
  float perp = dot(rel, nrm);
  if (u < -0.05 || u > 1.05 || abs(perp) > amp * 1.35 + 0.055) return 9.0;

  float gu = clamp(u * N, 0.0, N - 0.001);
  float k0 = floor(gu);
  float k1 = clamp(k0 + (fract(gu) < 0.5 ? -1.0 : 1.0), 0.0, N - 1.0);

  float d = 9.0;
  for (int pass = 0; pass < 2; pass++) {
    float k = pass == 0 ? k0 : k1;
    float s0 = k / N, s1 = (k + 1.0) / N;
    float w0 = railMode == 1 ? vtRailKnee(k, N, amp, seed) : vtKnee(k, N, amp, seed);
    float w1 = railMode == 1 ? vtRailKnee(k + 1.0, N, amp, seed) : vtKnee(k + 1.0, N, amp, seed);
    vec2 p0 = A + dir * (s0 * len) + nrm * w0;
    vec2 p1 = A + dir * (s1 * len) + nrm * w1;
    d = min(d, vtSeg(qp, p0, p1));
  }
  return d;
}

// Exact vertex position on the trunk so branches split cleanly without gaps.
vec2 vtTrunkPt(vec2 A, vec2 B, float idx, float N, float amp, float seed) {
  vec2 ab = B - A;
  float len = max(length(ab), 1e-4);
  vec2 dir = ab / len;
  vec2 nrm = vec2(-dir.y, dir.x);
  return A + dir * (len * idx / N) + nrm * vtKnee(idx, N, amp, seed);
}

// Flat color bands: 4 = white core, 3 = electric cyan, 2 = deep cobalt blue, 1 = crisp dark-navy edge (on bright art).
int vtBand(float d, float rCore, float rCyan, float rBlue) {
  if (d <= rCore) return 4;
  if (d <= rCyan) return 3;
  if (d <= rBlue) return 2;
  return 0;
}

vec3 vtBandColor(int b) {
  if (b == 4) return vec3(1.24, 1.26, 1.32); // HDR white-hot core
  if (b == 3) return vec3(0.16, 0.91, 1.0);  // flat electric cyan
  if (b == 2) return vec3(0.05, 0.24, 0.92); // flat deep cobalt blue
  return vec3(0.03, 0.08, 0.36);             // crisp 1px dark-indigo contrast step over white art
}

vec3 voltage(vec3 c, vec2 uv, vec2 t, float L, vec3 m) {
  float art = m.r;
  vec2 ruv = tuneFaceUv(uv);
  vec2 q = ruv * uCardK;
  bool mini = uPlate < 0.5;

  // Pixel grid for all electric shapes: syncs with Pixel art when on, coarser on mini hand cards
  // so arcs and bolts stay chunky, juicy and readable at hand size.
  float px = uDot > 0.5 ? uDot : (mini ? 48.0 : 90.0);
  float cell = 1.0 / px;
  vec2 qp = (floor(q * px) + 0.5) / px;

  // Art window bounds in short-side units; on a frameless card (uArt == 0,0,1,1), inset the collar track.
  vec2 artMin = uArt.xy * uCardK;
  vec2 artMax = uArt.zw * uCardK;
  float hasFrame = step(0.018, min(artMin.x, uCardK.x - artMax.x));
  // Center the conductor rail in the frame border on left/top/right (-0.016) and just above the nameplate (+0.012).
  vec2 railMin = mix(vec2(0.032), max(artMin - 0.0155, vec2(0.022)), hasFrame);
  vec2 railMax = mix(uCardK - vec2(0.032), vec2(min(artMax.x + 0.0155, uCardK.x - 0.022), min(artMax.y + 0.012, uCardK.y - 0.022)), hasFrame);
  vec2 artMid = 0.5 * (artMin + artMax);
  vec2 artHalf = max(0.5 * (artMax - artMin), vec2(0.05));

  // Tilt builds charge; past THRESH (0.53) a bolt snaps across the picture toward the low side.
  // Tight onset smoothstep + clamped bolt width prevents sub-pixel fragments right near threshold!
  float tiltMag = length(t);
  const float THRESH = 0.53;
  float chg = clamp(tiltMag / THRESH, 0.0, 1.0);
  float over = smoothstep(THRESH, THRESH + 0.045, tiltMag);
  // In CARD_VS, tilting pushes (t.x, -t.y) away/down into the table (the low side of the card).
  vec2 lowVec = vec2(t.x, -t.y);
  vec2 lowDir = tiltMag > 1e-4 ? normalize(lowVec) : vec2(0.0, 1.0);

  // ---- 1. Sculptural conductive metal frame & inlaid collar bezel (clean frame-margin reference!) ----
  vec2 lightQ = uLight * uCardK;
  vec2 toLight = lightQ - q;
  float lightDist = length(toLight);
  vec2 lightDir = normalize(toLight + vec2(1e-4, -1e-4));

  vec3 marginRef = face(vec2(0.038 / uCardK.x, 0.52), 1.5).rgb;
  bool isLightFrame = luma(marginRef) > 0.42;
  vec3 stockNear = face(uv, 3.8).rgb;
  vec3 cleanStock = isLightFrame ? max(c, stockNear) : min(c, stockNear);
  float cleanL = luma(cleanStock);
  float signedInk = isLightFrame ? (cleanL - L) : (L - cleanL);
  float chromaInk = max(rgb2hsv(c).y - rgb2hsv(cleanStock).y, 0.0);
  float inkMask = smoothstep(0.12, 0.3, max(signedInk, chromaInk * 0.85)) * (1.0 - art);

  float brush = vnoise(vec2(q.x * 14.0 + q.y * 3.0, q.y * 210.0));
  vec3 darkBody = vec3(0.048, 0.064, 0.105) + (brush - 0.5) * 0.026;
  vec3 lightBody = vec3(0.58, 0.65, 0.74) + (brush - 0.5) * 0.05;
  vec3 housing = mix(darkBody, lightBody, smoothstep(0.08, 0.88, cleanL));
  housing = mix(housing, cleanStock * vec3(0.84, 0.91, 1.0), 0.28);

  float sweepCoord = dot(q - 0.5 * uCardK, vec2(0.76, 0.65)) - dot(t, vec2(0.52, -0.42));
  float satinSweep = pow(0.5 + 0.5 * cos(sweepCoord * 4.8), 6.0);
  housing *= 0.85 + 0.25 * exp(-lightDist * lightDist * 2.2);
  housing += vec3(0.64, 0.88, 1.0) * satinSweep * (0.12 + 0.16 * chg);

  float highPole = clamp(dot(q - artMid, -lowDir) / max(min(artHalf.x, artHalf.y), 0.15), 0.0, 1.0);

  vec2 artBox = abs(q - artMid) - artHalf;
  float dOut = max(artBox.x, artBox.y);
  vec2 boxNrm = abs(artBox.x) > abs(artBox.y) ? vec2(sign(q.x - artMid.x), 0.0) : vec2(0.0, sign(q.y - artMid.y));

  vec3 frameCol = housing;
  if (hasFrame > 0.5 && art < 0.5) {
    // Wider inlaid dark-chrome conductor channel (0.005 .. 0.023 outside uArt) so crawling arcs sit cleanly inside it!
    float rabbet = smoothstep(0.006, 0.001, abs(dOut - 0.0025));
    float onCollar = smoothstep(0.0045, 0.0065, dOut) * (1.0 - smoothstep(0.021, 0.0235, dOut));
    float innerSlope = smoothstep(0.0045, 0.007, dOut) * (1.0 - smoothstep(0.007, 0.01, dOut));
    float outerSlope = smoothstep(0.0185, 0.021, dOut) * (1.0 - smoothstep(0.021, 0.024, dOut));
    float outerSeam = smoothstep(0.027, 0.0225, abs(dOut - 0.0245)) * step(0.022, dOut);

    // Above nameplate on bottom rail, cap collar width slightly tighter so it stays well clear of text.
    if (q.y > artMax.y + 0.019 && abs(artBox.y) >= abs(artBox.x)) {
      onCollar *= 1.0 - smoothstep(0.016, 0.019, dOut);
      outerSlope = 0.0;
      outerSeam = 0.0;
    }

    float perimCoord = abs(artBox.x) > abs(artBox.y) ? qp.y : qp.x;
    float coilRib = step(0.5, fract(perimCoord / (cell * 3.0)));
    vec3 collarMetal = mix(vec3(0.12, 0.18, 0.28), vec3(0.27, 0.37, 0.51), smoothstep(0.1, 0.85, cleanL));
    collarMetal *= 0.82 + 0.28 * coilRib;
    float collarSpec = pow(0.5 + 0.5 * cos(sweepCoord * 6.5 + coilRib * 0.4), 9.0) + exp(-lightDist * lightDist * 7.5) * 0.85;
    float collarCharge = 0.12 + 0.36 * chg * (0.35 + 0.85 * highPole * highPole);
    collarMetal += vec3(0.72, 0.96, 1.06) * (collarSpec * (0.58 + 0.45 * chg) + collarCharge);

    float faceIn = dot(-boxNrm, lightDir);
    float bevelLit = innerSlope * clamp(faceIn, 0.0, 1.0) + outerSlope * clamp(-faceIn, 0.0, 1.0);
    float bevelShad = innerSlope * clamp(-faceIn, 0.0, 1.0) + outerSlope * clamp(faceIn, 0.0, 1.0);

    frameCol = mix(frameCol, collarMetal, onCollar);
    frameCol *= 1.0 - 0.64 * rabbet - 0.44 * outerSeam - 0.44 * bevelShad;
    frameCol += vec3(0.85, 0.98, 1.12) * bevelLit * (0.68 + 0.42 * chg);

    float outerDist = min(min(q.x, uCardK.x - q.x), min(q.y, uCardK.y - q.y));
    vec2 rimNrm = min(q.x, uCardK.x - q.x) < min(q.y, uCardK.y - q.y)
      ? vec2(q.x < 0.5 * uCardK.x ? -1.0 : 1.0, 0.0)
      : vec2(0.0, q.y < 0.5 * uCardK.y ? -1.0 : 1.0);
    float rimFace = dot(-rimNrm, lightDir);
    float rimStep = smoothstep(0.028, 0.016, outerDist);
    frameCol *= 1.0 - 0.35 * rimStep * clamp(-rimFace, 0.0, 1.0);
    frameCol += vec3(0.78, 0.95, 1.05) * rimStep * clamp(rimFace, 0.0, 1.0) * (0.4 + 0.25 * chg);

    vec2 nearCorner = vec2(qp.x < artMid.x ? railMin.x : railMax.x, qp.y < artMid.y ? railMin.y : railMax.y);
    vec2 cd = abs(qp - nearCorner);
    if (max(cd.x, cd.y) <= cell * 2.2) {
      frameCol = vec3(0.07, 0.13, 0.25);
    }
    if (max(cd.x, cd.y) <= cell * 1.1) {
      frameCol = mix(vec3(0.45, 0.9, 1.02), vec3(1.08, 1.14, 1.2), 0.38 + 0.62 * chg);
    }
  }

  frameCol = mix(frameCol, c, inkMask);

  // ---- 2. Centered multi-jag crawling frame arcs & corner jumps ----
  float Pc = vtPeriod(2.0);
  float xCrawl = vtClock(2.0);
  float crawlTick = floor(fract(xCrawl) * 16.0);
  float crawlCyc = vtCycle(xCrawl, Pc);

  int arcBand = 0;
  float arcHalo = 0.0;

  bool inNameBand = hasFrame > 0.5 && q.y > railMax.y + cell * 1.5;

  float dLeft = abs(qp.x - railMin.x);
  float dRight = abs(qp.x - railMax.x);
  float dTop = abs(qp.y - railMin.y);
  float dBot = abs(qp.y - railMax.y);
  float minRail = min(min(dLeft, dRight), min(dTop, dBot));
  bool inRailSpan = qp.x >= railMin.x - 0.04 && qp.x <= railMax.x + 0.04 && qp.y >= railMin.y - 0.04 && qp.y <= railMax.y + 0.04;

  if (minRail < 0.044 && inRailSpan && !inNameBand && inkMask < 0.35) {
    int side = dTop <= min(dRight, min(dBot, dLeft)) ? 0 : dRight <= min(dBot, dLeft) ? 1 : dBot <= dLeft ? 2 : 3;
    vec2 rA = side == 0 ? vec2(railMin.x, railMin.y) : side == 1 ? vec2(railMax.x, railMin.y) : side == 2 ? vec2(railMax.x, railMax.y) : vec2(railMin.x, railMax.y);
    vec2 rB = side == 0 ? vec2(railMax.x, railMin.y) : side == 1 ? vec2(railMax.x, railMax.y) : side == 2 ? vec2(railMin.x, railMax.y) : vec2(railMin.x, railMin.y);

    // Centered rail mode (1) keeps nimble pixel zig-zags dancing down the middle of the metal collar!
    float alongRail = 0.0;
    float jagAmp = cell * (side == 2 ? 1.05 + 0.65 * chg : 1.45 + 1.05 * chg);
    float dRail = vtJagDist(qp, rA, rB, 30.0, jagAmp, crawlTick * 3.7 + float(side) * 19.3 + crawlCyc * 0.0, 1, alongRail);

    float launchBias = clamp(dot(normalize(qp - artMid + 1e-4), -lowDir) * 0.5 + 0.5, 0.0, 1.0);
    float localChg = chg * (0.45 + 0.95 * launchBias * launchBias) + (mini ? 0.28 : 0.0);
    float packets = localChg > 0.38 ? 2.0 : 1.0;
    float travel = fract(alongRail * packets - crawlTick / 16.0 + float(side) * 0.29 + 0.14);
    float duty = (packets < 1.5 ? 0.34 : 0.3) + 0.26 * clamp(localChg, 0.0, 1.15);
    if (travel < duty) {
      float tip = smoothstep(0.0, 0.22, min(travel, duty - travel) / max(duty * 0.5, 1e-3));
      float rC = cell * (0.64 + 0.32 * localChg) * tip;
      float rCy = cell * max(0.82, (1.22 + 0.54 * localChg) * (0.55 + 0.45 * tip));
      float rBl = cell * max(1.32, (1.9 + 0.76 * localChg) * (0.58 + 0.42 * tip));
      arcBand = max(arcBand, vtBand(dRail, rC, rCy, rBl));
    }
    arcHalo = max(arcHalo, exp(-dRail / 0.016) * (0.12 + 0.26 * localChg));
  }

  // Pre-threshold high-side launch corona: gathers energy along the high-side rail before strike!
  if (chg > 0.36 && over < 0.5 && !inNameBand && inkMask < 0.35) {
    float preK = smoothstep(0.36, 0.98, chg);
    vec2 tBoxPre = artHalf / max(abs(lowDir), vec2(1e-4));
    vec2 preAnchor = artMid - lowDir * min(tBoxPre.x, tBoxPre.y);
    vec2 preTang = vec2(-lowDir.y, lowDir.x);
    vec2 pA = preAnchor - preTang * (0.16 + 0.1 * preK);
    vec2 pB = preAnchor + preTang * (0.16 + 0.1 * preK);
    float pAlong = 0.0;
    float dPre = vtJagDist(qp, pA, pB, 10.0, cell * (2.4 + 1.6 * preK), crawlTick * 7.1 + 41.0, 0, pAlong);
    float pTip = smoothstep(0.0, 0.22, min(pAlong, 1.0 - pAlong));
    arcBand = max(arcBand, vtBand(dPre, cell * 0.95 * preK * pTip, cell * 1.85 * preK * (0.5 + 0.5 * pTip), cell * 2.75 * preK * (0.5 + 0.5 * pTip)));
    arcHalo = max(arcHalo, exp(-length(qp - preAnchor) / 0.08) * 0.45 * preK);
  }

  // Rhythmic corner-jump arcs: 1 corner at a time at rest on full card, 2 opposite corners on mini hand
  // cards (or when charged) so Voltage pops unmistakably at hand size without broken mid-art fragments!
  float jumpPhase = fract(vtClock(3.0) + 0.07);
  float jumpSlot = floor(jumpPhase * 4.0);
  float jumpLocal = fract(jumpPhase * 4.0);
  float jumpTick = floor(jumpLocal * 8.0);
  float jumpDuty = 0.42 + 0.24 * chg;

  int cIdx = qp.y < artMid.y ? (qp.x < artMid.x ? 0 : 1) : (qp.x >= artMid.x ? 2 : 3);
  bool cornerFires = (float(cIdx) == jumpSlot && jumpLocal < jumpDuty) ||
                     ((chg > 0.4 || mini) && mod(float(cIdx) + 2.0, 4.0) == jumpSlot && jumpLocal < (mini ? 0.8 : jumpDuty * 0.85));
  if (cornerFires && !inNameBand && inkMask < 0.35) {
    float span = min(artHalf.x, artHalf.y) * ((mini ? 0.38 : 0.3) + 0.08 * chg);
    vec2 cCorner = vec2(cIdx == 0 || cIdx == 3 ? railMin.x : railMax.x, cIdx < 2 ? railMin.y : railMax.y);
    vec2 sgn = vec2(cIdx == 0 || cIdx == 3 ? 1.0 : -1.0, cIdx < 2 ? 1.0 : -1.0);
    vec2 jA = cCorner + vec2(sgn.x * span, 0.0);
    vec2 jB = cCorner + vec2(0.0, sgn.y * span);
    if (length(qp - cCorner) < span * 1.28) {
      float jAlong = 0.0;
      float dJump = vtJagDist(qp, jA, jB, 7.0, cell * (2.2 + 0.9 * chg), jumpTick * 5.3 + float(cIdx) * 11.0, 0, jAlong);
      float pinch = smoothstep(0.0, 0.2, min(jAlong, 1.0 - jAlong));
      float jScale = (mini ? 1.04 : 0.88) + 0.32 * chg;
      int jb = vtBand(dJump, cell * 0.72 * jScale * pinch, cell * max(0.86, 1.36 * jScale * (0.5 + 0.5 * pinch)), cell * max(1.34, 2.08 * jScale * (0.5 + 0.5 * pinch)));
      arcBand = max(arcBand, jb);
      arcHalo = max(arcHalo, exp(-dJump / 0.022) * (0.24 + 0.16 * chg));
    }
  }

  // ---- 3. Threshold 2-octave branching bolt across the picture toward the low side ----
  int boltBand = 0;
  float boltGlow = 0.0;
  vec2 boltVec = vec2(0.0);
  float strikeFlash = 0.0;
  vec2 strikePt = artMid;
  int afterBand = 0;
  int sparkBand = 0;

  bool insideCollar = qp.x >= railMin.x - cell && qp.x <= railMax.x + cell && qp.y >= railMin.y - cell && qp.y <= railMax.y + cell && !inNameBand;

  if (over > 0.02) {
    // Once triggered, bolt bands stay at >= 85% full pixel width so they never break into sub-pixel specks!
    float bStr = mix(0.85, 1.0, over);
    float Ps = vtPeriod(1.5);
    float xS = vtClock(1.5) + 0.22;
    float u = fract(xS);
    float sCyc = vtCycle(xS, Ps);
    float sector = floor((atan(lowDir.y, lowDir.x) / 6.2831853 + 0.5) * 8.0 + 0.5);
    float strikeSeed = sCyc * 13.7 + sector * 29.1;

    vec2 tBox = artHalf / max(abs(lowDir), vec2(1e-4));
    float reach = min(tBox.x, tBox.y);
    vec2 lowSideTang = vec2(-lowDir.y, lowDir.x);
    float jitterB = (hash12(vec2(sCyc, sector + 2.0)) - 0.5) * 0.22 * min(artHalf.x, artHalf.y);
    float jitterA = (hash12(vec2(sCyc, sector + 5.0)) - 0.5) * 0.3 * min(artHalf.x, artHalf.y);
    vec2 B = clamp(artMid + lowDir * reach + lowSideTang * jitterB, artMin + cell, artMax - cell);
    vec2 A = clamp(artMid - lowDir * reach + lowSideTang * jitterA, artMin + cell, artMax - cell);
    A = (floor(A * px) + 0.5) / px;
    B = (floor(B * px) + 0.5) / px;
    strikePt = B;

    if (u < 0.048) {
      strikeFlash = (1.0 - u / 0.048 * 0.25) * over;
    }

    if (u < 0.66 && insideCollar) {
      float crackle = u < 0.4 ? floor(u * 15.0) : 5.0;
      float geomSeed = strikeSeed + crackle * 7.3;
      float trunkAmp = cell * 9.5;
      const float N_TRUNK = 14.0;

      float trunkAlong = 0.0;
      float dTrunk = vtJagDist(qp, A, B, N_TRUNK, trunkAmp, geomSeed, 0, trunkAlong);

      vec2 abDir = normalize(B - A);
      float abLen = length(B - A);
      vec2 nearOnAxis = A + abDir * (clamp(trunkAlong, 0.0, 1.0) * abLen);
      boltVec = normalize(nearOnAxis - q + 1e-4);

      float dFork1 = 9.0, dFork2 = 9.0, dFork3 = 9.0;
      float aF1 = 0.0, aF2 = 0.0, aF3 = 0.0;
      float ang1 = 0.58 + (hash12(vec2(strikeSeed, 1.0)) - 0.5) * 0.22;
      float ang2 = -0.68 + (hash12(vec2(strikeSeed, 2.0)) - 0.5) * 0.22;
      float ang3 = 0.52 + (hash12(vec2(strikeSeed, 3.0)) - 0.5) * 0.24;

      vec2 f1A = vtTrunkPt(A, B, 4.0, N_TRUNK, trunkAmp, geomSeed);
      vec2 f1B = clamp(f1A + (vtRot(ang1) * abDir) * (abLen * 0.36), artMin + cell, artMax - cell);
      dFork1 = vtJagDist(qp, f1A, f1B, 7.0, cell * 4.6, geomSeed + 31.0, 0, aF1);

      vec2 f2A = vtTrunkPt(A, B, 8.0, N_TRUNK, trunkAmp, geomSeed);
      vec2 f2B = clamp(f2A + (vtRot(ang2) * abDir) * (abLen * 0.34), artMin + cell, artMax - cell);
      dFork2 = vtJagDist(qp, f2A, f2B, 7.0, cell * 4.3, geomSeed + 47.0, 0, aF2);

      vec2 f3A = vtTrunkPt(A, B, 10.0, N_TRUNK, trunkAmp, geomSeed);
      vec2 f3B = clamp(f3A + (vtRot(ang3) * abDir) * (abLen * 0.25), artMin + cell, artMax - cell);
      dFork3 = vtJagDist(qp, f3A, f3B, 5.0, cell * 3.3, geomSeed + 63.0, 0, aF3);

      if (u < 0.4) {
        float taper = mix(1.06, 0.86, clamp(trunkAlong, 0.0, 1.0));
        float pulse = (0.94 + 0.14 * step(0.5, fract(u * 24.0))) * bStr * taper;
        float rBlueMain = cell * 3.35 * pulse;
        boltBand = max(boltBand, vtBand(dTrunk, cell * 1.22 * pulse, cell * 2.3 * pulse, rBlueMain));
        if (boltBand == 0 && L > 0.62 && dTrunk <= rBlueMain + cell * 0.9) boltBand = 1;

        float t1 = (1.0 - 0.76 * clamp(aF1, 0.0, 1.0)) * bStr;
        float t2 = (1.0 - 0.76 * clamp(aF2, 0.0, 1.0)) * bStr;
        float t3 = (1.0 - 0.8 * clamp(aF3, 0.0, 1.0)) * bStr;
        float c1 = smoothstep(0.75, 0.15, aF1), c2 = smoothstep(0.75, 0.15, aF2), c3 = smoothstep(0.65, 0.1, aF3);
        boltBand = max(boltBand, vtBand(dFork1, cell * 0.8 * t1 * c1, cell * 1.62 * t1, cell * 2.48 * t1));
        boltBand = max(boltBand, vtBand(dFork2, cell * 0.8 * t2 * c2, cell * 1.62 * t2, cell * 2.48 * t2));
        boltBand = max(boltBand, vtBand(dFork3, cell * 0.7 * t3 * c3, cell * 1.42 * t3, cell * 2.18 * t3));
        if (boltBand == 0 && L > 0.62 && min(dFork1, min(dFork2, dFork3)) <= cell * 2.28 * bStr) boltBand = 1;

        float dMin = min(min(dTrunk, dFork1), min(dFork2, dFork3));
        boltGlow = exp(-dMin / 0.055) * 0.58 * over;

        vec2 imp = abs(qp - B);
        float starArm = max(
          step(imp.x, cell * 0.8) * step(imp.y, cell * 4.4),
          step(imp.y, cell * 0.8) * step(imp.x, cell * 4.4)
        );
        if (max(imp.x, imp.y) <= cell * 1.5 || starArm > 0.5) boltBand = 4;
        else if (max(imp.x, imp.y) <= cell * 2.5) boltBand = max(boltBand, 3);
        else if (max(imp.x, imp.y) <= cell * 3.4) boltBand = max(boltBand, 2);
        boltGlow += exp(-length(qp - B) / 0.075) * 0.52 * over;
      } else {
        float af = clamp(1.0 - (u - 0.4) / 0.24, 0.0, 1.0);
        float segKeep = step(1.0 - af * 0.92, hash12(vec2(floor(trunkAlong * 18.0), strikeSeed + 3.0)));
        if (segKeep > 0.5 && trunkAlong >= 0.0 && trunkAlong <= 1.0) {
          if (af > 0.52 && dTrunk <= cell * 0.78 * bStr) afterBand = 3;
          else if (dTrunk <= cell * (0.85 + 0.65 * af) * bStr) afterBand = 2;
        }
        float fKeep = step(1.0 - af * 0.75, hash12(vec2(floor(aF1 * 7.0), strikeSeed + 9.0)));
        if (fKeep > 0.5 && min(dFork1, dFork2) <= cell * 0.85 * bStr) {
          afterBand = max(afterBand, 2);
        }
        boltGlow = exp(-dTrunk / 0.038) * 0.2 * af * over;
      }
    }

    // Beat 3b: 6 full 3-band '+' pixel sparks arcing downward under gravity (crisp on white & dark art!).
    if (u >= 0.06 && u < 0.84 && insideCollar) {
      float st = (u - 0.06) * Ps;
      vec2 inward = -lowDir;
      vec2 tang = vec2(-inward.y, inward.x);
      if (abs(qp.x - B.x) < 0.48 && qp.y > B.y - 0.36 && qp.y < B.y + 0.58) {
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          vec2 h = hash22(vec2(fi * 4.3, strikeSeed + 17.0));
          float life = 0.52 + 0.48 * h.y;
          if (st > life) continue;
          float age = st / life;
          float fan = ((fi + 0.5) / 6.0 - 0.5) * 2.1 + (h.x - 0.5) * 0.26;
          float speed = 0.3 + 0.22 * fract(h.x + fi * 0.37);
          vec2 v0 = normalize(inward + tang * fan * 0.85) * speed + vec2(0.0, -0.22 - 0.14 * h.y);
          vec2 sp = B + v0 * (1.0 - exp(-st * 3.3)) * 0.7 + vec2(0.0, 0.85 * st * st);
          float stPrev = max(st - 0.044, 0.0);
          vec2 spPrev = B + v0 * (1.0 - exp(-stPrev * 3.3)) * 0.7 + vec2(0.0, 0.85 * stPrev * stPrev);
          vec2 qHead = (floor(sp * px) + 0.5) / px;
          vec2 qTail = (floor(spPrev * px) + 0.5) / px;
          vec2 dHead = abs(qp - qHead);
          vec2 dTail = abs(qp - qTail);
          // 1x1 white center -> 4-connected '+' cyan arms -> 1px deep-blue corner/tail edge!
          if (max(dHead.x, dHead.y) <= cell * 0.56) {
            sparkBand = max(sparkBand, age < 0.65 ? 4 : 3);
          } else if ((dHead.x + dHead.y) <= cell * 1.16 && age < 0.84) {
            sparkBand = max(sparkBand, age < 0.56 ? 3 : 2);
          } else if (max(dHead.x, dHead.y) <= cell * 1.16 && age < 0.78) {
            // Diagonal corners of the 3x3 spark carry deep cobalt blue (or dark indigo on bright art) so sparks pop on white!
            sparkBand = max(sparkBand, L > 0.62 ? 1 : 2);
          } else if (max(dTail.x, dTail.y) <= cell * 0.56 && age < 0.9) {
            sparkBand = max(sparkBand, age < 0.36 ? 3 : 2);
          }
        }
      }
    }
  }

  // ---- 4. Compose picture (with directional bolt-facing rim glint!) & conductive frame ----
  float detail = abs(L - luma(face(uv, 3.0).rgb));
  vec3 artCol = c;
  if (boltGlow > 0.001) {
    vec2 stepUv = vec2(0.004 / uCardK.x, 0.004 / uCardK.y);
    vec2 gradL = vec2(
      luma(face(uv + vec2(stepUv.x, 0.0), 1.5).rgb) - luma(face(uv - vec2(stepUv.x, 0.0), 1.5).rgb),
      luma(face(uv + vec2(0.0, stepUv.y), 1.5).rgb) - luma(face(uv - vec2(0.0, stepUv.y), 1.5).rgb)
    );
    float rimFacing = clamp(dot(gradL, boltVec) * 4.5, 0.0, 1.0);
    artCol += vec3(0.22, 0.86, 1.05) * boltGlow * (0.24 + 1.15 * smoothstep(0.04, 0.22, detail) + 1.35 * rimFacing) * (1.0 - 0.5 * smoothstep(0.65, 0.95, L));
  }
  artCol += vec3(0.14, 0.74, 1.0) * arcHalo * 0.45;

  vec3 col = mix(frameCol, artCol, art);
  col += vec3(0.16, 0.78, 1.0) * arcHalo * (1.0 - art) * (1.0 - inkMask) * 0.48;

  if (strikeFlash > 0.0) {
    float radial = exp(-length(q - strikePt) / 0.65);
    float edgePop = smoothstep(0.04, 0.2, detail);
    vec3 flashTone = mix(vec3(0.12, 0.34, 0.82), vec3(0.95, 1.02, 1.12), clamp(L * 0.75 + edgePop * 0.65 + radial * 0.45 + boltGlow * 0.9, 0.0, 1.0));
    col = mix(col, flashTone, strikeFlash * (0.82 - 0.55 * inkMask));
  }

  int topBand = max(max(boltBand, arcBand), max(sparkBand, afterBand));
  if (topBand > 0) {
    col = vtBandColor(topBand);
  }

  // Exact compensation for the core card shader's 0.7 frame mix on layer 1 (without touching shaders.ts).
  float coreFrameMix = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  return c + (col - c) / coreFrameMix;
}
`;
