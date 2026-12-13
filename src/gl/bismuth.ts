// Bismuth (106): stepped rectangular bismuth hopper crystals tarnished in a thin oxide film.
// Spliced into CARD_FS after COMMON and TUNE_GLSL, so hash/luma/screen, tuneFaceUv, tunePattern,
// uLight, uCardK, uArt and uLayer are in scope.
//
// Each crystal grows as a sunken right-angled staircase of flat metallic terraces (Chebyshev
// rectangles with asymmetric nesting, a rectangular side breach and a corner twin), truncated
// along straight crystal seams where neighboring domains meet. Thin-film interference gives each
// flat terrace step its own discrete oxide hue (champagne gold, rose-magenta, royal violet,
// peacock blue and emerald), and tilting shifts the optical path through the film so the colors
// march from step to step while whole crystal cleavage planes flash in turn. Every 90-degree step
// riser faces one of the crystal's four axes: tilting lights the ledges facing the light and drops
// the opposite walls into gunmetal shadow.
// Nothing reads the shader clock: it moves only with the tilt and the light, so it holds still
// under reduced motion and every export loop closes by itself.

export const BISMUTH_SHADER = 106;

export const BISMUTH_GLSL = /* glsl */ `
const float BI_CELLS = 3.8; // crystal domains across the card's short side
const float BI_STEPS = 5.6; // hopper staircase steps across a crystal radius

// Thin-film interference palette of bismuth oxide (Bi2O3 over silver-pewter bismuth metal):
// champagne silver-gold -> burnished gold -> rose-magenta -> royal violet -> peacock blue -> emerald.
vec3 biOxide(float k) {
  float x = fract(k) * 6.0;
  const vec3 C0 = vec3(1.00, 0.91, 0.64); // champagne gold
  const vec3 C1 = vec3(1.00, 0.68, 0.12); // burnished gold
  const vec3 C2 = vec3(0.98, 0.22, 0.58); // rose-magenta
  const vec3 C3 = vec3(0.54, 0.18, 0.96); // royal violet
  const vec3 C4 = vec3(0.06, 0.60, 1.00); // peacock blue
  const vec3 C5 = vec3(0.10, 0.90, 0.72); // cyan-emerald
  if (x < 1.0) return mix(C0, C1, smoothstep(0.0, 1.0, x));
  if (x < 2.0) return mix(C1, C2, smoothstep(0.0, 1.0, x - 1.0));
  if (x < 3.0) return mix(C2, C3, smoothstep(0.0, 1.0, x - 2.0));
  if (x < 4.0) return mix(C3, C4, smoothstep(0.0, 1.0, x - 3.0));
  if (x < 5.0) return mix(C4, C5, smoothstep(0.0, 1.0, x - 4.0));
  return mix(C5, C0, smoothstep(0.0, 1.0, x - 5.0));
}

// Inward-facing 2D normal of a Chebyshev rectangle max(|q.x|, |q.y|) in card coordinates (cx, cy).
vec2 biRectNormal(vec2 q, vec2 cx, vec2 cy) {
  return abs(q.x) > abs(q.y) ? -sign(q.x) * cx : -sign(q.y) * cy;
}

/** \`art\` is 1 in the art window: etched hopper foil with grown crystal margins there, solid on the frame. */
vec3 bismuth(vec3 c, vec2 uv, vec2 t, float L, float art) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 p = (uv - 0.5) * uCardK;
  vec2 gp = p * BI_CELLS;
  vec2 ip = floor(gp), fp = fract(gp);

  // Interlocking rectilinear crystal domains (per-seed rotated Chebyshev Voronoi).
  float d1 = 9.0, d2 = 9.0;
  vec2 id = vec2(0.0);
  vec2 wqr = vec2(0.0);
  vec2 wcx = vec2(1.0, 0.0), wcy = vec2(0.0, 1.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 b = vec2(float(x), float(y));
      vec2 cid = ip + b;
      vec2 h2 = hash22(cid * 1.37 + 5.1);
      vec2 rel = fp - (b + 0.16 + 0.68 * h2);
      float ha = hash12(cid + 11.3);
      // Sub-parallel crystallographic twins: slight cant around the two orthogonal axes.
      vec2 ax = normalize(vec2(1.0, (ha - 0.5) * 0.42));
      vec2 cx = ha > 0.5 ? ax : vec2(-ax.y, ax.x);
      vec2 cy = vec2(-cx.y, cx.x);
      vec2 q = vec2(dot(rel, cx), dot(rel, cy));
      vec2 stretch = vec2(0.80 + 0.42 * hash12(cid + 2.7), 0.80 + 0.42 * hash12(cid + 7.9));
      vec2 qr = q / stretch;
      float r = max(abs(qr.x), abs(qr.y));
      if (r < d1) {
        d2 = d1;
        d1 = r;
        id = cid;
        wqr = qr;
        wcx = cx;
        wcy = cy;
      } else if (r < d2) {
        d2 = r;
      }
    }
  }

  float hc = hash12(id + 3.7);
  float hs = hash12(id + 19.1);
  // Screen pixel size in crystal units, so sub-pixel risers fade cleanly on tiny hand cards.
  float px = max(length(fwidth(gp)), 1e-4);
  float detail = 1.0 - smoothstep(0.09, 0.24, px);

  // Asymmetric hopper nesting: one wall crowds into tight steps while the opposite opens wide flat treads.
  float sideIdx = floor(hs * 4.0);
  vec2 sideDir = sideIdx < 1.0 ? vec2(1.0, 0.0) : sideIdx < 2.0 ? vec2(-1.0, 0.0) : sideIdx < 3.0 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
  vec2 sidePerp = vec2(-sideDir.y, sideDir.x);
  vec2 qe = wqr + sideDir * (0.14 * (1.0 - clamp(d1 * 1.3, 0.0, 1.0)));
  float rMain = max(abs(qe.x), abs(qe.y));

  // Staircase terrace coordinates: integer step index (0 = flat mirror floor at pit core, rising outward).
  float s = rMain * BI_STEPS;
  float stepIdx = floor(s);
  float f = fract(s);
  float hasInnerStep = step(0.5, stepIdx); // step 0 is a flat mirror well with no center pinhole
  vec2 nWall = biRectNormal(qe, wcx, wcy);

  // Rectangular hopper breach channel cutting 1 step into one wall (creates C- and G-shaped Greek-key arms).
  vec2 gateOff = sideDir * 0.34 + sidePerp * ((hash12(id + 23.4) - 0.5) * 0.18);
  vec2 gateSpan = abs(sideDir) * 0.26 + abs(sidePerp) * (0.085 + 0.045 * hc);
  vec2 qg = (wqr - gateOff) / gateSpan;
  float rg = max(abs(qg.x), abs(qg.y));
  float inGate = (1.0 - smoothstep(1.0 - px * 2.5, 1.0 + px * 2.5, rg)) * hasInnerStep;

  // Secondary corner twin sub-hopper rising 1 step on one corner of larger crystals.
  vec2 twinCorner = (sideDir - sidePerp) * 0.32;
  vec2 qt = (wqr - twinCorner) / vec2(0.18 + 0.05 * hs);
  float rt = max(abs(qt.x), abs(qt.y));
  float hasTwin = step(0.32, hc);
  float inTwin = hasTwin * (1.0 - smoothstep(1.0 - px * 2.8, 1.0 + px * 2.8, rt));
  float subStep = step(rt, 0.52) * inTwin;

  float level = stepIdx - inGate + inTwin + subStep;

  // Step risers: razor-crisp 90-degree metallic cliff walls at every terrace boundary, gate wall and twin wall.
  float rw = clamp(0.055 + px * 1.8, 0.055, 0.24);
  float innerDrop = (1.0 - smoothstep(0.0, rw, f)) * hasInnerStep;
  float outerLip = (1.0 - smoothstep(0.0, rw * 0.65, 1.0 - f)) * 0.45;
  float mainRiser = clamp(innerDrop + outerLip, 0.0, 1.0) * (1.0 - inGate * 0.5);
  float gateRiser = (1.0 - smoothstep(0.0, px * 3.0 + 0.055, abs(rg - 1.0))) * hasInnerStep;
  float twinRiser = hasTwin * (1.0 - smoothstep(0.0, px * 3.2 + 0.06, abs(rt - 1.0)));
  float twinInner = inTwin * (1.0 - smoothstep(0.0, px * 3.2 + 0.06, abs(rt - 0.52)));

  // Pick the active cliff normal: gate wall (inward), twin wall (outward), or main hopper riser (inward).
  vec2 nCliff = nWall;
  float riser = mainRiser;
  if (gateRiser > riser) {
    riser = gateRiser;
    nCliff = biRectNormal(qg, wcx, wcy);
  }
  if (max(twinRiser, twinInner) > riser) {
    riser = max(twinRiser, twinInner);
    nCliff = -biRectNormal(qt, wcx, wcy);
  }
  // Straight cleavage seam where two neighboring crystals meet.
  float seam = 1.0 - smoothstep(0.0, px * 2.0 + 0.022, d2 - d1);
  riser *= (0.5 + 0.5 * detail) * (1.0 - 0.55 * seam);

  // Light direction across the card, swung strongly by the tilt so opposing hopper walls trade fire and shadow.
  vec2 toLight = (uLight - ruv) * uCardK;
  float distL = length(toLight);
  vec2 L2 = normalize(toLight * 1.15 + t * 1.65 + vec2(-0.24, -0.30));
  float wallDot = dot(nCliff, L2);
  float riserLit = pow(max(wallDot, 0.0), 1.4) * riser;
  float riserShade = max(-wallDot, 0.0) * riser;
  // Crisp cast shadow on the lower tread just below a shaded cliff.
  float treadShadow = smoothstep(0.24, 0.0, f) * hasInnerStep * max(-dot(nWall, L2), 0.0) * (0.4 + 0.6 * detail);

  // Per-crystal 3D cleavage plane reflection: crystals sit at slight twin angles and flash in turn as the card tilts.
  vec2 cTilt = (hash22(id + 31.7) - 0.5) * 0.72;
  vec2 refl = toLight * 1.05 + t * 1.15 - cTilt;
  float cleave = exp(-dot(refl, refl) * 5.2);
  // A studio softbox strip sweeping across the crystal terraces with the tilt.
  float stripCoord = dot(p - cTilt * 0.16, vec2(0.40, 0.916)) + dot(t, vec2(0.75, 1.15)) * 0.85;
  float strip = smoothstep(0.15, 0.025, abs(stripCoord + 0.12)) * (0.55 + 0.45 * cleave);

  // Discrete thin-film interference per flat terrace step, marching from step to step as tilt changes cos(theta).
  float filmPhase = hc * 0.65 + level * 0.215 + f * 0.02
                  + dot(t, vec2(0.68, -0.54) + cTilt * 0.6) * 0.66
                  + distL * 0.20;
  vec3 oxide = biOxide(filmPhase);
  vec3 rimOxide = biOxide(filmPhase + 0.15);

  // Solid metallic bismuth (dark gunmetal-pewter in shadow, vivid thin-film oxide & mirror silver when lit).
  vec3 pewterDark = vec3(0.045, 0.048, 0.068);
  vec3 pewterBright = vec3(0.90, 0.89, 0.94);
  float bodyLit = clamp(0.20 + 0.64 * cleave + 0.44 * strip - 0.28 * treadShadow, 0.0, 1.0);
  vec3 metal = mix(pewterDark + oxide * oxide * 0.24, mix(oxide, pewterBright, 0.16) * 1.12, bodyLit);
  metal *= (1.0 - 0.68 * riserShade) * (1.0 - 0.60 * seam);
  vec3 glintCol = mix(rimOxide, vec3(1.0, 0.98, 0.94), 0.5 + 0.35 * cleave);
  metal += glintCol * riserLit * (0.95 + 0.80 * cleave + 0.55 * strip);

  // ---- Frame: solid grown bismuth, bevelled at the art window, calm behind the nameplate ----
  vec2 offArt = max(max(uArt.xy - ruv, ruv - uArt.zw), 0.0) * uCardK;
  float artBevel = smoothstep(0.0, 0.024, length(offArt));
  float plate = uPlate < 0.5 ? 0.0
              : uArt.y * uCardK.y < 0.08 ? smoothstep(0.004, 0.024, (ruv.y - uArt.w) * uCardK.y)
              : smoothstep(0.0, 0.008, max(offArt.x, offArt.y));
  vec3 calmMetal = mix(pewterDark + oxide * 0.25, mix(oxide, pewterBright, 0.28), 0.32 + 0.34 * cleave);
  vec3 frameMetal = mix(metal, calmMetal, plate * 0.88);
  // Keep the frame's own light and dark so dark or light lettering stays effortless to read on every frame color.
  vec3 solidFrame = frameMetal * mix(0.20, 1.06, pow(L, 0.85)) * (0.58 + 0.42 * artBevel);
  solidFrame += mix(rimOxide, vec3(1.0), 0.45) * (1.0 - artBevel) * (1.0 - art) * (0.26 + 0.40 * max(dot(normalize(offArt + 1e-5), -L2), 0.0));

  // ---- Art window: stepped 90-degree crystal crucible rim, dark-toned metallic hopper inlay in shadows,
  //      and translucent iridescent hopper foil over the picture so silhouettes and colors stay clear ----
  vec2 inArt = max(min(ruv - uArt.xy, uArt.zw - ruv), 0.0) * uCardK;
  float rimDist = min(inArt.x, inArt.y);
  // Edge crystals jut into the art along their own quantized rectangular terrace steps, never as a soft box blur.
  float rimBudget = 0.030 + 0.044 * hc - rimDist;
  float rimSteps = floor(rimBudget / 0.018 + (0.55 - clamp(rMain, 0.0, 0.7)) * 1.8);
  float rimGrow = smoothstep(-0.15, 0.35, rimSteps) * smoothstep(0.095, 0.015, rimDist);
  // Crisp terminal ledge highlight where a rim crystal step ends over the picture.
  float rimEdge = rimGrow * (1.0 - rimGrow) * 3.2;

  // Over the picture: keep its own lights, darks and silhouettes (so dark mountains stay dark against a sunset),
  // while inlaying the shadows with dark oxidized bismuth terraces and flashing every 90-degree ledge in light.
  float brightKeep = smoothstep(0.55, 0.95, L);
  float shadowInlay = (1.0 - smoothstep(0.08, 0.46, L)) * 0.55;
  vec3 darkTerrace = metal * (0.18 + 0.85 * L);
  vec3 artBase = mix(c, darkTerrace, shadowInlay);
  // Etched step relief across the picture: subtle shaded cliffs and bright directional 90-degree ledge glints.
  artBase *= 1.0 - 0.20 * (riserShade + treadShadow * 0.55 + seam * 0.45) * (1.0 - 0.65 * brightKeep);
  float foilReflect = (0.06 + 0.42 * cleave + 0.46 * strip) * (1.0 - 0.62 * brightKeep);
  vec3 artFoil = screen(artBase, oxide * foilReflect);
  artFoil += glintCol * (riserLit * mix(0.82, 0.28, brightKeep) + rimEdge * 0.35);

  vec3 artCol = mix(artFoil, metal, rimGrow * 0.88);
  vec3 col = mix(solidFrame, artCol, art);

  // Soft highlight roll-off so bright terrace flashes stay metallic and colorful instead of clipping flat white.
  col = mix(col, 0.84 + 0.16 * (1.0 - exp((0.84 - col) / 0.16)), step(0.84, col));

  // The core shader softens finishes to 70% on the frame in layer 1 and adds a round glare hotspot;
  // Bismuth's crystal cleavage planes already mirror the light, so temper that round hotspot and keep the frame solid.
  float frameMix = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  float coreGlare = uLayer > 0.5 ? 0.0 : tuneGlare(distL, 1.35, 3.0, 0.18);
  return c + (col - c - coreGlare * uTLight) / frameMix;
}
`;
