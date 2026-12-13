// Sundog (114): an atmospheric 22-degree ice-crystal solar halo in sub-zero diamond-dust air.
// Spliced into CARD_FS after COMMON and TUNE_GLSL, so hash/vnoise/luma/screen, tunePattern,
// tuneFaceUv, uLight, uTilt, uTime, uLoop, uCardK, uArt, uTLight and uLayer are in scope.
//
// Hexagonal ice prisms deflect rays out of the 22-degree inner cone (leaving the sky inside the
// ring calmer and deeper so the subject reads cleanly) and pile them onto an asymmetric
// minimum-deviation caustic: fiery ruby and amber on the inner edge, fanning outward through jade
// into arctic cyan. A curved white parhelic circle and a vertical sun pillar cross the light;
// where the parhelic arc pierces the ring, horizontal plate crystals focus twin prismatic mock
// suns (sundogs) with long outward tails, while column crystals crown the crest with an upper
// tangent gull-wing arc. Tilting shifts the optical axis in parallax, bends the parhelic horizon
// in perspective, flares the tangent wings and makes the twin sundogs trade specular fire.

export const SUNDOG_SHADER = 114;

export const SUNDOG_GLSL = /* glsl */ `
// A period near \`want\` seconds that an exported loop holds a whole number of times (live: \`want\`).
float sgPeriod(float want) { return uLoop > 0.0 ? uLoop / max(1.0, floor(uLoop / want + 0.5)) : want; }

// Asymmetric prism minimum-deviation caustic at signed radial offset x = r - R_lambda:
// sharp solar-disc cutoff inside (x < 0), bright caustic peak at x = 0, crystal-scatter tail outside.
float sgCaustic(float x, float disc, float tail) {
  float rise = smoothstep(-disc, disc * 0.3, x);
  float pos = max(x, 0.0);
  float fall = exp(-pos / tail) * 0.72 + 0.28 / (1.0 + pos / (tail * 0.48));
  return rise * fall;
}

// Dispersed ice-prism spectrum across radial offset x from the red inner rim:
// ruby inner razor edge -> solar amber -> pale emerald-jade -> arctic cyan-violet outer feather.
vec3 sgSpectrum(float x, float spread) {
  float b0 = sgCaustic(x, 0.0055, 0.0095 * spread);
  float b1 = sgCaustic(x - 0.008 * spread, 0.0065, 0.012 * spread);
  float b2 = sgCaustic(x - 0.0175 * spread, 0.0075, 0.016 * spread);
  float b3 = sgCaustic(x - 0.028 * spread, 0.0095, 0.028 * spread);
  return vec3(1.0, 0.20, 0.12) * b0 * 1.05
       + vec3(1.0, 0.72, 0.16) * b1 * 0.82
       + vec3(0.24, 0.94, 0.66) * b2 * 0.70
       + vec3(0.28, 0.76, 1.00) * b3 * 0.88
       + vec3(0.50, 0.38, 1.00) * sgCaustic(x - 0.040 * spread, 0.012, 0.032 * spread) * 0.38;
}

// Six-ray hexagonal crystal diffraction star (0, 60 and 120 degrees, matching hexagonal ice plates).
float sgHexStar(vec2 f, float r) {
  const vec2 k1 = vec2(0.5, 0.8660254);
  const vec2 k2 = vec2(-0.5, 0.8660254);
  float a0 = smoothstep(r * 0.09, 0.0, abs(f.y)) * smoothstep(r, 0.0, abs(f.x));
  float a1 = smoothstep(r * 0.09, 0.0, abs(dot(f, vec2(-k1.y, k1.x)))) * smoothstep(r, 0.0, abs(dot(f, k1)));
  float a2 = smoothstep(r * 0.09, 0.0, abs(dot(f, vec2(-k2.y, k2.x)))) * smoothstep(r, 0.0, abs(dot(f, k2)));
  return max(a0, max(a1, a2)) + smoothstep(r * 0.24, 0.0, length(f)) * 0.85;
}

// Hexagonal diamond-dust ice plates suspended at two parallax depths; they tumble on a loop-locked
// clock and blaze hardest where they catch the halo ring, the sundogs or the sun pillar.
vec3 sgDust(vec2 p, vec2 t, float guide) {
  float P = sgPeriod(3.0);
  float ph = 6.2831853 * uTime / P;
  vec3 glints = vec3(0.0);
  for (int l = 0; l < 2; l++) {
    float fl = float(l);
    float scale = fl < 0.5 ? 19.0 : 42.0;
    vec2 g = (p + t * (0.04 + 0.05 * fl)) * scale;
    vec2 cell = floor(g);
    float h = hash12(cell + fl * 37.0 + 5.1);
    if (h < (fl < 0.5 ? 0.58 : 0.50)) continue;
    vec2 jit = (hash22(cell + fl * 19.0 + 2.3) - 0.5) * 0.36;
    // Gentle closed orbit in cold air so motes sway without crossing cell walls.
    vec2 drift = vec2(sin(ph + h * 6.2831853), cos(ph + h * 4.17)) * 0.09;
    vec2 f = fract(g) - 0.5 - jit - drift;
    vec2 n = hash22(cell + fl * 11.0 + 8.7) * 2.0 - 1.0;
    float flash = pow(0.5 + 0.5 * cos(ph * (1.0 + step(0.75, h)) + dot(n, t) * 4.8 + h * 12.56637), 6.0);
    float fine = 1.0 - smoothstep(0.45, 0.95, fwidth(g.x));
    float reach = fl < 0.5 ? 0.28 : 0.22;
    float spark = mix(0.05 * flash, sgHexStar(f, reach) * flash, fine);
    vec3 tint = mix(vec3(0.80, 0.94, 1.0), vec3(1.0, 0.88, 0.68), hash12(cell + 71.0));
    glints += tint * spark * (0.10 + 1.75 * guide) * (fl < 0.5 ? 0.95 : 0.65);
  }
  return glints;
}

/** \`art\` is 1 in the art window: crisp arctic air and full halo there, prismatic spill on the frame. */
vec3 sundog(vec3 c, vec2 uv, vec2 t, float L, float art) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 p = (uv - 0.5) * uCardK;
  // Anchor the sky cone between the art window's upper sky and uLight, plus 3D tilt parallax.
  vec2 artMid = (uArt.xy + uArt.zw) * 0.5;
  vec2 skyHome = vec2(artMid.x, mix(uArt.y, uArt.w, 0.40));
  vec2 sun = (tunePattern(mix(skyHome, uLight, 0.68)) - 0.5) * uCardK - t * 0.11;
  vec2 d = p - sun;
  float r = length(d);

  // 22-degree halo radius in short-side card units; widens a touch with tilt slant.
  float slant = min(dot(t, t), 1.6);
  const float R = 0.262;
  float spread = 0.92 + 0.24 * slant;

  // 1. 22-degree spectral halo ring, accentuated at the horizontal & vertical crystal axes.
  float az = atan(d.y, d.x);
  float orient = 0.68 + 0.32 * pow(cos(2.0 * az), 2.0);
  vec3 ring = sgSpectrum(r - R, spread) * orient * 0.70;

  // 2. Curved parhelic circle passing through the sun and both sundogs; bends in perspective with t.y.
  float bend = -0.09 - t.y * 0.36;
  float yPar = bend * d.x * d.x;
  float dyPar = d.y - yPar;
  float parArc = (exp(-abs(dyPar) / 0.0038) * 0.60 + exp(-abs(dyPar) / 0.018) * 0.40)
               * exp(-abs(d.x) / 0.70) * smoothstep(0.015, 0.09, abs(d.x));
  vec3 parhelic = vec3(0.84, 0.93, 1.0) * parArc * (0.30 + 0.18 * slant);

  // 3. Vertical sun pillar from gently rocking horizontal ice plates.
  float dxPil = abs(d.x - t.x * 0.055 * d.y);
  float pil = (exp(-dxPil / 0.006) * 0.56 + exp(-dxPil / 0.024) * 0.44)
            * exp(-abs(d.y) / (0.32 + 0.14 * abs(t.y)));
  vec3 pillar = mix(vec3(1.0, 0.91, 0.74), vec3(1.0, 0.70, 0.56), smoothstep(0.04, 0.28, abs(d.y))) * pil * 0.42;

  // 4. Twin sundogs (parhelia): stand just outside R as elevation grows, and trade fire with sideways tilt.
  // Kept spectrally separated (ruby sunward tip -> golden heart -> cyan-violet comet tail) so they never wash out.
  float rDog = R + 0.010 + 0.028 * t.y * t.y;
  vec3 dogs = vec3(0.0);
  for (int s = -1; s <= 1; s += 2) {
    float side = float(s);
    float align = clamp(1.0 + side * t.x * 0.84, 0.38, 1.85);
    float u = d.x * side - rDog;
    float envY = exp(-(dyPar * dyPar) / (0.00016 + 0.00015 * max(u, 0.0) * 7.5));
    float plumeY = exp(-abs(dyPar) / (0.017 + 0.010 * align)) * exp(-(u * u) / 0.0007);
    vec3 body = sgSpectrum(u, 1.30 + 0.45 * align);
    float tail = smoothstep(0.006, 0.028, u) * exp(-max(u, 0.0) / (0.090 + 0.06 * align));
    vec2 dc = vec2(u - 0.009, dyPar);
    float core = exp(-dot(dc, dc * vec2(1.0, 4.4)) / 0.000075);
    float cross = smoothstep(0.0030, 0.0, abs(dc.x)) * exp(-abs(dc.y) / (0.036 * align))
                + smoothstep(0.0024, 0.0, abs(dc.y)) * exp(-abs(dc.x) / (0.052 * align));
    dogs += (body * (envY * 0.88 + plumeY * 0.34)
          + vec3(0.54, 0.82, 1.0) * tail * envY * 0.36
          + vec3(1.0, 0.97, 0.90) * (core * 0.54 + cross * 0.28 * smoothstep(0.8, 1.45, align))) * align;
  }

  // 5. Upper tangent gull-wing arc kissing the top crest (d.y = -R) of the 22-degree ring.
  float openWing = 0.36 + 0.52 * clamp(0.55 - t.y * 0.55, 0.0, 1.25);
  float yWing = -R - openWing * (d.x * d.x) / R;
  float xWing = (yWing - d.y) * 0.85;
  float wingEnv = exp(-(d.x * d.x) / 0.046) * smoothstep(0.02, 0.11, abs(d.x));
  float wingGain = 0.44 + 0.56 * smoothstep(-0.35, 0.65, -t.y);
  vec3 tangent = sgSpectrum(xWing, 0.95) * wingEnv * wingGain * 0.64;

  // 6. Compact solar aureole at the optical sun axis.
  vec3 aureole = vec3(1.0, 0.95, 0.86) * (exp(-(r * r) / 0.0011) * 0.46 + exp(-r / 0.042) * 0.14);

  vec3 chroma = (ring + dogs + tangent) * uTLight;
  vec3 neutral = (parhelic + pillar + aureole) * uTLight;
  vec3 optical = chroma + neutral;
  float guide = clamp(luma(optical), 0.0, 1.4);
  vec3 dust = sgDust(p, t, guide) * uTLight;

  // Inside the 22-degree ring (away from the central aureole), rays are swept out to the caustic,
  // leaving a crisper, deeper cold sky that frames the subject and makes the ruby inner rim pop.
  float inner = smoothstep(R + 0.006, R - 0.055, r) * (1.0 - exp(-(r * r) / 0.005));
  vec3 air = mix(c, c * vec3(0.93, 0.97, 1.04) + vec3(0.006, 0.012, 0.026) * (1.0 - L), 0.42);
  air *= 1.0 - 0.16 * inner;

  // Complementary absorption under the spectral arcs over bright regions of the picture, so ruby,
  // amber, emerald and cyan stay jewel-vivid over golden sunsets and pale skies instead of clipping white.
  vec3 peak = chroma / max(max(chroma.r, max(chroma.g, chroma.b)), 0.16);
  float chromaAmt = clamp(max(chroma.r, max(chroma.g, chroma.b)) * 0.60, 0.0, 0.66) * smoothstep(0.22, 0.86, L);
  vec3 absorbed = air * (1.0 - chromaAmt * (1.0 - peak * 0.86));
  vec3 litArt = absorbed + chroma * (1.0 - 0.32 * L) + neutral * (1.0 - 0.28 * L) + dust;

  // On the frame, cool the cardstock slightly so prismatic halo & parhelic light visibly tint pale paper,
  // while staying calm behind any text plates so the title and rarity read cleanly.
  float plate = smoothstep(uArt.w - 0.01, uArt.w + 0.02, ruv.y);
  if (uArt.y > 0.06) plate = max(plate, 1.0 - smoothstep(uArt.y - 0.02, uArt.y + 0.01, ruv.y));
  if (uArt.z < 0.9) plate = max(plate, smoothstep(uArt.z - 0.01, uArt.z + 0.02, ruv.x));
  float spill = mix(mix(0.68, 0.18, plate), 1.0, step(0.5, uLayer));
  vec3 frameBase = c * mix(vec3(1.0), vec3(0.93, 0.95, 0.99), 0.55 * (1.0 - plate));
  vec3 frameAbs = frameBase * (1.0 - chromaAmt * 0.55 * spill * (1.0 - peak * 0.82));
  vec3 litFrame = frameAbs + (optical * 0.52 + dust * 0.45) * spill * (1.0 - 0.32 * L);

  vec3 col = mix(litFrame, litArt, art);
  // Soft highlight shoulder so intense mock-sun cores roll off smoothly instead of clipping flat.
  return mix(col, 0.82 + 0.18 * (1.0 - exp((0.82 - col) / 0.18)), step(0.82, col));
}
`;
