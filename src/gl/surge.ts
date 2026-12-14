// Surge: the surge foil of trading cards — tight parallel wavy ripples, like wind ripples on wet
// sand or a flowing moire of liquid lines, pressed into mirror foil across the whole card (frame
// included), with broad rainbow bands rolling along the waves as the card tilts.
// Spliced into CARD_FS after COMMON, TUNE_GLSL and LETTERING_GLSL.
//
// Two slightly sheared undulating wave trains interfere to form interlocking, pinching-and-swelling
// ripple tongues: each ripple pairs an incandescent mirror-lit flank (> 1.0 inside the rolling
// surge front) with a dark leeward micro-trough, riding over a lush subsurface prismatic diffraction
// sheet. Lateral tilts counter-shear the two trains so specular tongues glide along the channels
// while vertical tilts roll the surge down the card. Smooth coarse-mip macro luminance bends the
// ripple stream gently around the picture's main shapes without dither blisters or frame bleed, and
// tight stroke-hugging glyph/pip protection keeps words crisp with zero rectangular cutout or halo.
// Nothing reads uTime: it moves only with tilt and light, so exports loop seamlessly and reduced
// motion holds it still.

export const SURGE_GLSL = /* glsl */ `
// Primary (~12 deg) and sheared secondary (~22 deg) wave axes whose interference creates
// tight wind-ripple tongues and a flowing moire of embossed mirror-foil lines.
const vec2 SG_A_ACROSS = vec2(0.2079117, 0.9781476);
const vec2 SG_A_ALONG  = vec2(0.9781476, -0.2079117);
const vec2 SG_B_ACROSS = vec2(0.3746066, 0.9271839);
const vec2 SG_B_ALONG  = vec2(0.9271839, -0.3746066);
const float SG_FREQ_A  = 26.5;
const float SG_FREQ_B  = 22.0;

// Rich thin-film metallic diffraction palette (royal sapphire, cyan, emerald, gold, crimson, violet).
vec3 sgSpectrum(float h) {
  vec3 c = hsv2rgb(vec3(fract(h), 0.88, 1.0));
  return clamp(pow(c, vec3(1.10)) * 1.15, 0.0, 1.24);
}

// Warped wave phases (in radians) for the two interfering wind-ripple trains at isotropic position p.
vec2 sgWavePhases(vec2 p, float shapeBend) {
  float uA = dot(p, SG_A_ALONG);
  float vA = dot(p, SG_A_ACROSS);
  float uB = dot(p, SG_B_ALONG);
  float vB = dot(p, SG_B_ACROSS);

  float drift = (vnoise(vec2(uA * 1.85 + 3.4, vA * 2.45 + 6.7)) - 0.5) * 0.046;
  float warpA = vA + 0.054 * sin(uA * 4.2 + vA * 2.1 + 0.35) + 0.023 * sin(uA * 8.1 - vA * 3.4 + 1.6) + drift + shapeBend;
  float warpB = vB + 0.044 * cos(uB * 3.7 - vB * 2.3 + 1.10) + drift * 0.85 + shapeBend * 0.92;
  return vec2(warpA * SG_FREQ_A, warpB * SG_FREQ_B) * 6.2831853;
}

vec3 surge(vec3 c, vec2 uv, vec2 t, float L, float lod, vec3 m) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 p = (uv - 0.5) * uCardK;
  float art = m.r;
  // Physical 2D tilt in card-face orientation (+x right, +y down).
  vec2 tUv = vec2(t.x, -t.y);

  // Screen-space Nyquist anti-aliasing across full stage, wide cards and mini hand cards.
  float px = max(length(fwidth(p)), 0.0005);
  float nyq = SG_FREQ_A * px;
  float aa1 = 1.0 - smoothstep(0.28, 0.56, nyq);
  float aa2 = 1.0 - smoothstep(0.14, 0.28, nyq);

  // Gentle stream bending around the picture's macro shapes using coarse mip 6.8 (~110 face px,
  // smooth across 4x4 pixel-art dither and individual stars), clamped strictly inside uArt.
  float shapeBend = 0.0;
  if (art > 0.001) {
    vec2 span = max(uArt.zw - uArt.xy, vec2(0.04));
    vec2 pad = min(vec2(0.068) / uCardK, span * 0.38);
    vec2 cl0 = uArt.xy + pad;
    vec2 cl1 = uArt.zw - pad;
    vec2 d = vec2(0.042) / uCardK;
    float mip = max(6.8, lod + 4.0);
    float mL = luma(textureLod(uFace, clamp(ruv - vec2(d.x, 0.0), cl0, cl1), mip).rgb);
    float mR = luma(textureLod(uFace, clamp(ruv + vec2(d.x, 0.0), cl0, cl1), mip).rgb);
    float mU = luma(textureLod(uFace, clamp(ruv - vec2(0.0, d.y), cl0, cl1), mip).rgb);
    float mD = luma(textureLod(uFace, clamp(ruv + vec2(0.0, d.y), cl0, cl1), mip).rgb);
    float macroL = 0.25 * (mL + mR + mU + mD);
    float edgeX = min(ruv.x - uArt.x, uArt.z - ruv.x) * uCardK.x;
    float edgeY = min(ruv.y - uArt.y, uArt.w - ruv.y) * uCardK.y;
    float artFade = smoothstep(0.0, 0.075, min(edgeX, edgeY)) * art;
    // Monotonic stream deflection: parallel ripples part gently around subjects and rejoin at the rim.
    shapeBend = ((macroL - 0.46) * 0.035 + (mR - mL) * 0.018 - (mD - mU) * 0.010) * artFade;
  }

  // Gentle full-width nameplate moderation + tight stroke-hugging glyph/pip protection
  // (zero rectangular box cutout and zero fuzzy halo around words!).
  float plateBand = 0.0;
  float glyph = 0.0;
  if (uPlate > 0.5) {
    vec2 offArt = max(uArt.xy - ruv, ruv - uArt.zw) * uCardK;
    plateBand = uArt.y * uCardK.y < 0.08
      ? smoothstep(uArt.w + 0.006 / uCardK.y, uArt.w + 0.042 / uCardK.y, ruv.y) * (1.0 - art)
      : smoothstep(0.004, 0.022, max(offArt.x, offArt.y)) * (1.0 - art);
    vec2 tm = textureLod(uTextMap, ruv, 0.0).rg;
    glyph = max(tm.r, smoothstep(0.38, 0.78, tm.g));
  }
  float pip = 0.0;
  if (art < 0.5) {
    vec3 stock = textureLod(uFace, vec2(0.034 / uCardK.x, 0.5), 3.6).rgb;
    pip = smoothstep(0.15, 0.35, length(c - stock));
  }
  float reliefAmp = (1.0 - 0.28 * plateBand) * (1.0 - 0.94 * max(glyph, pip));

  // Interfering wind-ripple phases & anisotropic cylindrical groove reflection:
  // Vertical tilts roll both wave trains down the card in unison; lateral tilts counter-shear Train A
  // and Train B so specular ripple tongues glide laterally along the channels and EVERY tilt angle blazes!
  vec2 ph = sgWavePhases(p, shapeBend);
  vec2 lOff = (uLight - vec2(0.5, 0.4)) * uCardK;
  float lPush = dot(lOff, SG_A_ACROSS) * 0.55;
  float rA = ph.x - 0.55 - tUv.y * 1.72 - tUv.x * 1.20 - lPush;
  float rB = ph.y - 0.30 - tUv.y * 1.35 + tUv.x * 1.45 - lPush * 0.8;

  // Stokes-skewed interfering ripple profile (-1..1): steep gleaming windward flank + crisp dark leeward trough.
  float wA = sin(rA) * aa1 + 0.28 * sin(2.0 * rA - 0.42) * aa2;
  float wB = sin(rB) * aa1 + 0.20 * sin(2.0 * rB - 0.35) * aa2;
  float moire = (0.63 * wA + 0.37 * wB) / 1.18;

  // Constructive tongue envelope (where Train A and Train B reinforce into sleek liquid wave-tongues).
  float tongueEnv = 0.5 + 0.5 * cos((rA - rB) * 0.5);
  float litFlank = smoothstep(-0.08, 0.76, moire);
  float shadowFlank = smoothstep(0.06, 0.85, -moire);
  // Razor-crisp mirror crest along the peak of each interlocking ripple tongue.
  float crest = pow(smoothstep(0.45, 0.97, moire), 2.10) * (0.52 + 0.48 * tongueEnv) * aa1;

  // Subsurface foil parallax: the broad diffractive rainbow surge sheet sits beneath the embossed top coat.
  vec2 pSub = p - tUv * 0.038;
  float uSub = dot(pSub, SG_A_ALONG);
  float vSub = dot(pSub, SG_A_ACROSS) + shapeBend * 1.35;
  float waveCurve = 0.115 * sin(uSub * 2.9 + 0.35) + 0.044 * cos(uSub * 5.6 - vSub * 1.7);

  // Broad rolling surge front (asymmetric steep leading wave front + liquid wake, scaled isotropically
  // with uCardK so portrait, square and wide landscape cards all experience dramatic edge-to-edge travel):
  float kV = 0.5 + 0.38 * uCardK.y;
  float kU = 0.5 + 0.38 * uCardK.x;
  float vCenter = -0.05 + (tUv.y * 0.46 + tUv.x * 0.24) * kV;
  float uCenter = 0.04 + (tUv.x * 0.48 - tUv.y * 0.16) * kU;
  float dv = (vSub + waveCurve + uSub * 0.20 + moire * 0.034 * reliefAmp) - vCenter;
  float du = (uSub - vSub * 0.18) - uCenter;
  // Steep leading surge front (7.8) and flowing trailing wake (5.0), leaving deep quiet dark valleys outside!
  float vSharp = dv > 0.0 ? 7.8 : 5.0;
  float mainSurge = exp(-(dv * dv * vSharp + du * du * (1.95 / max(uCardK.x, 1.0))));
  // Secondary incoming swell ~0.84 units behind/ahead so as one surge rolls off, the next enters at the rim.
  float dv2 = dv + (vCenter >= 0.0 ? -0.84 * kV : 0.84 * kV);
  float secondSurge = exp(-(dv2 * dv2 * 7.8 + du * du * 1.65)) * 0.54;
  float band = clamp(mainSurge + secondSurge, 0.0, 1.0);

  // Diffraction hue: lush full-spectrum sweep across each surge front + dramatic color flip across tilts.
  float spatialHue = (vSub + waveCurve) * 0.80 + uSub * 0.42;
  float tiltHue = tUv.x * 0.47 - tUv.y * 0.35;
  float hue = spatialHue + tiltHue + moire * 0.09 + tongueEnv * 0.08;
  vec3 rainbow = sgSpectrum(hue);
  vec3 foilTint = mix(rainbow, uTLight, 0.10);

  // Specular crests (> 1.0 inside the rolling surge front): incandescent white-hot core with chromatic edge!
  float glareK = clamp(uTGlare, 0.0, 3.0);
  float sharpK = clamp(uTSharp, 0.4, 3.0);
  float sharpCrest = pow(crest, mix(0.80, 1.85, clamp((sharpK - 0.4) / 2.6, 0.0, 1.0)));
  float specPeak = sharpCrest * (0.15 + 1.54 * pow(band, 0.82)) * glareK * reliefAmp;

  // Real dark troughs & quiet inter-band valleys (Owner Feedback #1: deep shadow next to > 1.0 peaks),
  // while keeping pure white picture shapes (moon, sun core) clean outside the surge front.
  float whiteCalm = smoothstep(0.76, 0.98, L) * art;
  float troughDepth = mix(0.34, 0.10, whiteCalm) * mix(0.45, 1.0, band);
  float valleyShade = mix(0.75, 1.0, band);
  float artShade = (1.0 - troughDepth * shadowFlank * reliefAmp) * mix(1.0, valleyShade, (1.0 - 0.65 * whiteCalm) * reliefAmp);

  // ---- Art window: lush Holographic-caliber broad rainbow surge + sculpted metallic ripple flanks ----
  vec3 artBase = c * artShade;
  float artFilm = (band * (0.31 + 0.58 * litFlank) + 0.045 * litFlank) * reliefAmp * (1.0 - 0.36 * whiteCalm);
  vec3 artCol = screen(artBase, foilTint * artFilm);
  artCol += (c * 0.48 + vec3(0.11)) * rainbow * band * (0.22 + 0.55 * litFlank) * 0.45 * reliefAmp;

  // ---- Frame: full-bleed metallic surge foil (vivid prismatic waves across light and dark frames alike) ----
  float frameTrough = 1.0 - (0.20 * shadowFlank + 0.09 * (1.0 - band)) * reliefAmp;
  vec3 frameSilver = c * frameTrough;
  vec3 frameChroma = mix(vec3(1.0), mix(vec3(0.68), rainbow * 1.22, 0.84), band * (0.50 + 0.50 * litFlank) * reliefAmp);
  vec3 frameCol = frameSilver * frameChroma + foilTint * (band * (0.18 + 0.38 * litFlank) + 0.055 * litFlank) * reliefAmp * (1.15 - 0.55 * L);
  // Stamped inner bezel where the embossed frame meets the art window.
  vec2 artBox = (abs(ruv - (uArt.xy + uArt.zw) * 0.5) - (uArt.zw - uArt.xy) * 0.5) * uCardK;
  float bezel = smoothstep(0.0, 0.013, length(max(artBox, 0.0)));
  frameCol *= mix(0.76, 1.0, mix(1.0, bezel, reliefAmp));

  vec3 col = mix(frameCol, artCol, art);

  // Blazing > 1.0 mirror-foil ripple crests: hot silver-white core rimmed with prismatic color!
  vec3 crestColor = mix(rainbow, vec3(1.0), 0.72) * uTLight;
  col += crestColor * specPeak * mix(1.0, 0.78, whiteCalm);

  // Smooth highlight shoulder above 0.93 so blazing crests hit pure 1.0 white-hot peaks while keeping chromatic rims.
  vec3 over = max(col - 0.93, 0.0);
  col = min(col, 0.93) + 0.07 * (1.0 - exp(-over / 0.08));

  // Undo the core shader's 70% frame softening and flat round hotspot without touching src/gl/shaders.ts.
  float frameMix = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  float coreGlare = uLayer > 0.5 ? 0.0 : tuneGlare(length((ruv - uLight) * uCardK), 1.35, 3.0, 0.32) * (1.0 - 0.6 * uSpot.y);
  return c + (col - c - coreGlare * uTLight) / frameMix;
}
`;
