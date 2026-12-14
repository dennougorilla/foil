// Shatter: cracked-ice / shattered-mirror trading-card foil. Spliced into CARD_FS after COMMON,
// TUNE_GLSL, RANGE_GLSL and LETTERING_GLSL, so hash12/hash22/hsv2rgb/luma/screen/face,
// tuneFaceUv/tunePattern, uLight, uCardK, uArt, uPlate and uTextMap are in scope.
//
// The card is laminated over a sheet of opaque mirror metal fractured into angular flat shards of
// varied sizes: broad broken-mirror plates alongside clusters of medium angular wedges and fine
// razor splinters wedged between them. Every shard is an optically flat mirror facet with its own
// discrete tilt normal: at any card angle a sweeping cascade of shards blazes brighter than white
// with a thin spectral dispersion fringe along its edges, most shards sit in stepped cool
// silver-steel metal and isolated shards drop into near-black gunmetal shadow. Fine dark hairline
// cracks divide the shards, paired with a crisp bright micro-bevel on the lit lip. Tilting 15
// degrees sweeps a dramatic flash cascade from shard to shard across the card.
// Nothing reads uTime: it moves only with the tilt and the light, so exports loop seamlessly and
// reduced motion holds it still.

export const SHATTER_GLSL = /* glsl */ `
const float SH_PLATES = 6.5;     // large primary mirror plates across the card's short side
const float SH_SPLINTERS = 10.8; // rotated secondary splinter lattice in high-stress fracture zones

vec2 shSeed(vec2 cell, float salt) {
  return 0.13 + 0.74 * hash22(cell * 1.31 + salt);
}

vec3 shSpectrum(float x) {
  return hsv2rgb(vec3(fract(x), 0.94, 1.0));
}

// Evaluates exact straight-edged polygon cell distance, seed center, cell id and inward edge normal.
float shPoly(vec2 p, float salt, out vec2 cell, out vec2 seedPos, out vec2 edgeN) {
  vec2 ip = floor(p), fp = fract(p);
  vec2 mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 r = g + shSeed(ip + g, salt) - fp;
      float d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mg = g;
      }
    }
  }

  float edgeD = 8.0;
  vec2 bestN = vec2(1.0, 0.0);
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 r = g + shSeed(ip + g, salt) - fp;
      vec2 diff = r - mr;
      float l2 = dot(diff, diff);
      if (l2 > 1e-5) {
        vec2 dir = diff * inversesqrt(l2);
        float d = dot(0.5 * (mr + r), dir);
        if (d < edgeD) {
          edgeD = d;
          bestN = -dir;
        }
      }
    }
  }

  cell = ip + mg;
  seedPos = cell + shSeed(cell, salt);
  edgeN = bestN;
  return edgeD;
}

// Multi-scale angular fracture network:
// - Primary polygon lattice (SH_PLATES) establishes broad broken-mirror plates (~36% stay large,
//   with an acute corner splinter chipped off so zero regular convex honeycombs remain).
// - High-stress plates (~64%) shatter further via an intersecting rotated splinter lattice
//   (SH_SPLINTERS) and seed-centered acute wedge bisectors, creating clean dagger splinters
//   between the large plates without tiny 1-2 px crumbs.
// Returns exact perpendicular distance to the nearest straight crack in card short-side units.
float shFracture(vec2 p, out vec2 shardId, out vec2 shardPos, out vec2 crackN, out float isSplinter) {
  vec2 q1 = p * SH_PLATES;
  vec2 cell1, seed1, n1;
  float d1 = shPoly(q1, 19.7, cell1, seed1, n1) / SH_PLATES;

  vec2 local1 = p - seed1 / SH_PLATES;
  float stress = hash12(cell1 * 1.73 + 5.1);

  float angA = hash12(cell1 + 11.3) * 3.14159265;
  vec2 dirA = vec2(cos(angA), sin(angA));
  float spanA = stress < 0.36
    ? (0.045 + 0.023 * hash12(cell1 + 23.9)) * (hash12(cell1 + 29.1) > 0.5 ? 1.0 : -1.0)
    : (hash12(cell1 + 23.9) - 0.5) * 0.076;
  float sA = dot(local1, dirA) - spanA;
  float sideA = sA >= 0.0 ? 1.0 : -1.0;
  float dA = abs(sA);

  float bestD = d1;
  vec2 bestN = n1;
  if (dA < bestD) {
    bestD = dA;
    bestN = dirA * sideA;
  }

  float sub = sideA > 0.0 ? 1.0 : 2.0;
  vec2 cPos = seed1 / SH_PLATES + dirA * (spanA * 0.45 + sideA * 0.022);
  isSplinter = (stress < 0.36 && sideA * sign(spanA) > 0.0) ? 1.0 : 0.0;

  if (stress >= 0.36) {
    const mat2 rot = mat2(0.7986355, -0.6018150, 0.6018150, 0.7986355);
    const mat2 rotT = mat2(0.7986355, 0.6018150, -0.6018150, 0.7986355);
    vec2 q2 = (rot * p) * SH_SPLINTERS;
    vec2 cell2, seed2, n2Rot;
    float d2 = shPoly(q2, 53.3, cell2, seed2, n2Rot) / SH_SPLINTERS;
    vec2 n2 = rotT * n2Rot;

    if (d2 < bestD) {
      bestD = d2;
      bestN = n2;
    }
    vec2 center2 = rotT * (seed2 / SH_SPLINTERS);
    cPos = mix(cPos, center2, 0.68);
    sub += dot(cell2, vec2(7.0, 13.0));
    isSplinter = 0.6;

    // Seed-centered acute dagger bisector inside ~50% of secondary shards (clean wedges, no crumbs).
    float hWedge = hash12(cell2 * 1.41 + cell1 * 0.77 + 81.9);
    if (hWedge > 0.50) {
      float delta = (0.28 + 0.44 * hash12(cell2 + 97.3)) * (hash12(cell2 + 109.1) > 0.5 ? 1.0 : -1.0);
      float angB = angA + delta;
      vec2 dirB = vec2(cos(angB), sin(angB));
      float offB = (hash12(cell2 + 127.7) - 0.5) * 0.016;
      float sB = dot(p - center2, dirB) - offB;
      float sideB = sB >= 0.0 ? 1.0 : -1.0;
      float dB = abs(sB);
      if (dB < bestD) {
        bestD = dB;
        bestN = dirB * sideB;
      }
      sub = sub * 2.0 + (sideB > 0.0 ? 1.0 : 2.0);
      cPos += dirB * (sideB * 0.012);
      isSplinter = 1.0;
    }
  }

  shardId = cell1 * 31.0 + vec2(sub, sub * 0.37 + stress * 17.0);
  shardPos = cPos;
  crackN = bestN;
  return bestD;
}

vec3 shatter(vec3 c, vec2 uv, vec2 t, float L, vec3 mask) {
  vec2 p = uv * uCardK;
  float px = max(fwidth(p.x), 1e-5);

  vec2 shardId, shardPos, crackN;
  float isSplinter;
  float dCrack = shFracture(p, shardId, shardPos, crackN, isSplinter);

  // Constant per-shard mirror properties (flat across each facet).
  vec2 facetTilt = hash22(shardId * 1.17 + 3.9);
  float facetSeed = hash12(shardId * 0.83 + 17.3);
  float facetTone = hash12(shardId * 2.11 + 41.7);
  vec2 fn = facetTilt * 2.0 - 1.0;

  // Macro sweeping reflection front:
  // As the card tilts (+/-15 deg -> |t| ~ 0.82..0.92), an oblique reflection sheet sweeps cleanly
  // across the card face. Inside the front, both bold plates and splinters blaze and surrounding
  // facets gleam bright chrome; on the far flank, shards stay stepped silver-pewter steel with
  // isolated near-black facets (never clumped into a coal-black corner) and rare splinter glints.
  vec2 tUv = vec2(t.x, -t.y);
  vec2 lp = tunePattern(uLight) * uCardK;
  vec2 normPos = shardPos / max(uCardK, vec2(1e-3)) - 0.5;

  float tiltMag = length(tUv);
  vec2 sweepAxis = tiltMag > 0.05 ? normalize(tUv * vec2(1.0, 0.92) + vec2(0.14, -0.11)) : normalize(vec2(0.76, -0.65));
  float sweepCenter = clamp(dot(tUv, sweepAxis) * 0.33, -0.31, 0.31) + dot(lp / max(uCardK, vec2(1e-3)) - 0.5, sweepAxis) * 0.12;
  float bandDist = abs(dot(normPos, sweepAxis) - sweepCenter);
  vec2 focusCenter = clamp(tUv * 0.29, -vec2(0.29), vec2(0.29));
  float focusDist = length(normPos - focusCenter);
  float cascadeWave = clamp(exp(-bandDist * bandDist * 9.5) * 0.70 + exp(-focusDist * focusDist * 4.6) * 0.44, 0.0, 1.0);

  // Non-resonant oblique 2D reflection lookup (constant per shard, zero +/-15 deg modulo aliasing).
  vec2 aim = mat2(0.68, 0.29, -0.27, 0.61) * tUv + (lp - shardPos) * 0.46;
  vec2 refl = fract(aim - facetTilt + 0.5) - 0.5;
  float rSpec = length(refl);

  // Generous blaze window inside the sweeping cascade front so EVERY tilt ignites both bold plates
  // and sharp splinters; quiet outside the front so the directional sweep reads from across a room.
  float blazeRadius = mix(0.052 + 0.042 * isSplinter, 0.268, cascadeWave);
  float blaze = smoothstep(blazeRadius, blazeRadius * 0.52, rSpec);
  float superBlaze = smoothstep(blazeRadius * 0.64, 0.02, rSpec) * (0.35 + 0.65 * cascadeWave);

  vec2 refl2 = fract(aim * 1.39 + facetTilt.yx * 1.23 + 0.5) - 0.5;
  float glintRad = mix(0.038 * isSplinter, 0.14, cascadeWave);
  float secGlint = glintRad > 0.005 ? smoothstep(glintRad, glintRad * 0.36, length(refl2)) * 0.86 : 0.0;
  float fire = max(blaze, secGlint);

  // Off-blaze flat mirror reflectance:
  // Decouple dead-mirror selection (~16% isolated shards) from cascadeWave so shadow flanks stay
  // rich stepped mid-grey steel rather than clumping into large black blotches.
  float envPhase = dot(fn, vec2(1.15, -0.88)) + dot(tUv, vec2(1.42, 1.18)) + dot(normPos, vec2(0.38, -0.30)) + facetSeed * 2.6;
  float rawEnv = 0.5 + 0.5 * cos(envPhase * 3.14159265);
  rawEnv = mix(rawEnv, fract(facetTone + dot(tUv, fn) * 0.65), 0.28);

  float deadMask = (1.0 - smoothstep(0.11, 0.19, rawEnv)) * (1.0 - fire);

  float midEnv = clamp(rawEnv * mix(0.84, 1.16, cascadeWave) + (cascadeWave - 0.38) * 0.12, 0.0, 1.0);
  float rawMid = smoothstep(0.16, 0.92, midEnv);
  float steppedMid = mix(rawMid, floor(rawMid * 5.0 + 0.5) / 5.0, 0.58);
  float midMetal = mix(0.28, 0.86, steppedMid);
  float metalL = mix(midMetal, 0.045 + 0.065 * facetTone, deadMask);

  // Strictly planar linear gradient across each flat mirror plate (constant slope per shard, zero curves).
  vec2 planarDir = normalize(fn + tUv * 0.6 + vec2(0.21, -0.33));
  float planarSlope = clamp(dot(p - shardPos, planarDir) * 2.5, -0.13, 0.13);
  float planeMetalL = clamp(metalL + planarSlope * mix(0.72, 0.18, deadMask), 0.035, 0.96);

  float art = mask.r;
  // Printed typography (uTextMap) and small crisp frame marks (rarity diamonds, TCG set stars, fine
  // print — detected via local frame contrast so both light Paper and dark Ink frames work!) sit as
  // opaque matte ink on top of the foil laminate.
  vec2 ruv = tuneFaceUv(uv);
  vec4 tm = uPlate > 0.5 ? textureLod(uTextMap, ruv, 0.0) : vec4(0.0);
  float frameMark = 0.0;
  if (art < 0.5 && uPlate > 0.5) {
    vec4 fb = face(uv, 3.2);
    vec3 fAvg = fb.rgb / max(fb.a, 1e-4);
    frameMark = smoothstep(0.10, 0.26, length(c - fAvg));
  }
  float textHalo = max(smoothstep(0.08, 0.65, tm.b) * (1.0 - art), frameMark * 0.75);
  fire *= 1.0 - 0.55 * textHalo;
  superBlaze *= 1.0 - 0.65 * textHalo;
  deadMask *= 1.0 - 0.55 * textHalo;

  float keepPigment = smoothstep(0.52, 0.88, L) * art;
  vec3 coolSilver = vec3(0.91, 0.96, 1.05) * planeMetalL;

  // Isolated dead-mirror shards: deep near-black gunmetal under dark/mid ink, warm pigment kept in suns/hearts.
  vec3 deadArt = c * mix(0.19 + 0.16 * planeMetalL, 0.66, keepPigment)
               + vec3(0.011, 0.015, 0.025) * (1.0 - keepPigment);
  vec3 deadFrame = c * (0.28 + 0.18 * planeMetalL) + vec3(0.018, 0.022, 0.032);
  vec3 overDead = mix(deadFrame, deadArt, art);

  // Stepped mid-grey mirror shards: unmistakable cool silver-steel plates across dark and bright art alike.
  vec3 tintHue = mix(vec3(1.0), c / max(L, 0.12), 0.42 * art);
  vec3 foilSheen = coolSilver * mix(vec3(1.0), clamp(tintHue, 0.55, 1.35), 0.44);
  vec3 midArt = c * mix(0.55 + 0.64 * planeMetalL, 0.82 + 0.28 * planeMetalL, keepPigment)
              + foilSheen * mix(0.31, 0.14, keepPigment);
  vec3 midFrame = mix(c * (0.48 + 0.72 * planeMetalL), coolSilver * (0.36 + 0.70 * L), 0.64);
  vec3 overMid = mix(midFrame, midArt, art);

  vec3 col = mix(overMid, overDead, deadMask);

  // Blazing mirror shards:
  // - Interior blasts brighter than picture white (> 1.0), with subtle translucent-ink ghosting on
  //   moderate blazes so art lines gleam through the flash.
  // - Thin electric spectral dispersion fringe right along the blazing shard's edges: bold enough to
  //   gleam vividly around large plates (~3.3 px) while narrowing on splinters (~1.7 px) so even narrow
  //   splinters keep a blinding white-hot mirror core.
  float fringeSpan = px * mix(3.35, 1.70, isSplinter) + mix(0.0017, 0.0006, isSplinter);
  float coreMask = smoothstep(px * 0.85, fringeSpan, dCrack);
  float rimBand = (1.0 - coreMask) * smoothstep(px * 0.25, px * 1.05, dCrack);

  float dispSide = dot(crackN, normalize(refl + vec2(1e-4))) * 0.36;
  float specPhase = facetSeed * 1.7 + dispSide + dCrack * 72.0;
  vec3 fringeCol = shSpectrum(specPhase);

  float planarBlaze = 1.0 + planarSlope * 0.58;
  vec3 inkGlaze = mix(vec3(1.0), clamp(c + 0.44, 0.0, 1.15), 0.24 * art * (1.0 - superBlaze * 0.78));
  vec3 whiteCore = vec3(1.03, 1.05, 1.10) * inkGlaze * uTLight * planarBlaze;

  float coreFire = fire * mix(0.26, 1.0, coreMask);
  float ghostKeep = mix(0.83, 0.97, superBlaze) * coreFire;
  col = mix(col, whiteCore, clamp(ghostKeep, 0.0, 0.96));
  col += whiteCore * (coreFire * 0.40 + superBlaze * coreMask * 0.74);

  vec3 prismEdge = mix(fringeCol, vec3(1.0), 0.12) * uTLight;
  float rimFire = clamp(fire * (1.22 * rimBand + 0.34 * (1.0 - coreMask)), 0.0, 1.0);
  col = mix(col, prismEdge, rimFire * 0.88) + fringeCol * rimFire * 0.24;

  // Fracture micro-relief:
  // 1. Fine dark hairline crack (~0.9 px on quiet mid-grey plates, deeper around blazing & dark facets).
  // 2. Thin bright directional micro-bevel on the light-facing lip of the crack.
  vec2 lightDir = normalize(tUv * 1.25 + (lp - p) + vec2(0.32, -0.46));
  float lipFacing = clamp(dot(crackN, lightDir), 0.0, 1.0);
  float crack = 1.0 - smoothstep(px * 0.26, px * 1.12, dCrack);
  float bevel = smoothstep(px * 0.52, px * 1.20, dCrack) * (1.0 - smoothstep(px * 1.30, px * 2.55, dCrack));
  float bevelLit = bevel * pow(lipFacing, 1.2) * (1.0 - 0.5 * textHalo);

  float crackDepth = mix(0.54, 0.84, max(fire, deadMask)) * mix(0.82, 1.0, art) * (1.0 - 0.45 * textHalo);
  col *= 1.0 - crack * crackDepth;

  vec3 bevelCol = mix(vec3(0.95, 0.98, 1.04), fringeCol, fire * 0.84) * uTLight;
  col += bevelCol * bevelLit * (0.44 + 0.72 * fire + 0.16 * cascadeWave);

  // Opaque matte lettering & crisp frame pips (◆◆◆◇) sit sharp on top of the foil laminate.
  col = mix(col, c, max(tm.r * 0.96, frameMark * 0.90));

  return col;
}
`;
