// Crackle: a thick skin of dried lacquer over foil, broken into many small irregular islands
// like cracked glaze on pottery or dried mud. The islands keep the picture under a soft satin
// sheen, slightly raised with rounded rims; the cracks between them are recessed channels of
// varying width (wide primary cracks branching into hairlines) with bright metallic foil lying
// at the bottom. The islands stay calm under tilt: the foil in the channels ignites instead, a
// line brighter than white travelling along the crack network like a fuse, while the rim
// highlight and shadow swap sides. Spliced into CARD_FS after COMMON, TUNE_GLSL, RANGE_GLSL and
// LETTERING_GLSL. Nothing reads the shader clock: it moves only with tilt and light, so exports
// loop seamlessly and reduced motion holds it still.

export const CRACKLE_GLSL = /* glsl */ `
// Primary islands across the card's short side, and the finer hairline network inside some of them.
const float CK_ISLANDS = 13.5;
const float CK_HAIR = 31.0;

vec3 crackle(vec3 c, vec2 uv, vec2 t, float L, vec3 m) {
  vec2 p = uv * uCardK;
  vec2 cp = p - uCardK * 0.5;
  float art = m.r;
  vec2 tUv = vec2(t.x, -t.y);
  float px = max(fwidth(p.x), 1e-5);

  // Warp the island field so no border runs straight and no cell reads as a regular honeycomb:
  // a slow drift fattens some islands and starves others, a finer wobble bends the cracks.
  vec2 wp = p + (vec2(fbm(p * 1.9 + 3.1), fbm(p * 1.9 + 9.7)) - 0.5) * 0.088
              + (vec2(fbm(p * 5.3 + 6.2), fbm(p * 5.3 + 1.4)) - 0.5) * 0.028;

  // Primary islands: F1/F2 give the distance to the nearest crack (half of F2-F1), the seed gives
  // the inward edge direction, the id gives each island its own tone.
  vec4 v1 = voronoi(wp * CK_ISLANDS);
  vec2 cellId = v1.zw;
  vec2 seed = (floor(wp * CK_ISLANDS) + hash22(cellId * 1.31 + 4.7)) / CK_ISLANDS;
  float edgeD = (v1.y - v1.x) * 0.5 / CK_ISLANDS;
  float f1 = v1.x / CK_ISLANDS;
  vec2 inN = seed - wp;
  inN = length(inN) > 1e-5 ? normalize(inN) : vec2(0.0, 1.0);

  // Direction toward the light in card space: a fixed key light, pulled hard by the tilt so the
  // rim highlight and shadow swap sides as the tilt reverses.
  vec2 lp = tunePattern(uLight) * uCardK;
  vec2 lightDir = normalize((lp - p) * 0.55 + tUv * 1.7 + vec2(0.30, -0.52));
  float outDot = dot(-inN, lightDir); // the island edge facing the light: +1 lit lip, -1 shadow lip

  // Channel half-width varies along the network and tapers to a hairline where the noise runs low,
  // so primary cracks branch, pinch out and rejoin instead of forming a regular grid of trenches.
  float wNoise = fbm(p * 2.6 + 5.0);
  float wHalf = mix(0.0009, 0.0048, pow(smoothstep(0.26, 0.72, wNoise), 1.3));
  float depth01 = clamp(edgeD / max(wHalf, 1e-5), 0.0, 1.0); // 0 at the channel centre, 1 at the wall
  float channel = 1.0 - smoothstep(wHalf * 0.45, wHalf * 1.2, edgeD);

  // Secondary hairlines inside about half the islands, never crossing a primary channel.
  vec4 v2 = voronoi(wp * CK_HAIR + 7.3);
  float hairD = (v2.y - v2.x) * 0.5 / CK_HAIR;
  float hairGate = step(0.45, hash12(cellId * 1.73 + 2.2)) * smoothstep(0.012, 0.035, edgeD)
                 * smoothstep(0.32, 0.55, fbm(p * 4.6 + 11.0));
  float hair = (1.0 - smoothstep(px * 0.3, px * 0.85 + 0.0012, hairD)) * hairGate;

  // Calm the crackle behind printed words and on the nameplate band below the art, so lettering
  // printed matte on top of the lacquer stays crisp. uArt locates that band on every shape.
  vec2 ruv = tuneFaceUv(uv);
  vec4 tm = uPlate > 0.5 ? textureLod(uTextMap, ruv, 0.0) : vec4(0.0);
  float glyph = max(tm.r, smoothstep(0.30, 0.72, tm.g));
  float halo = smoothstep(0.05, 0.55, tm.b) * (1.0 - art);
  float plateBand = smoothstep(uArt.w + 0.002, uArt.w + 0.030 / max(uCardK.y, 1e-3), ruv.y) * (1.0 - art);
  float frameMark = 0.0;
  if (art < 0.5 && uPlate > 0.5) {
    vec3 fAvg = face(uv, 3.2).rgb;
    frameMark = smoothstep(0.10, 0.26, length(c - fAvg));
  }
  float calm = 1.0 - 0.72 * max(max(glyph, halo * 0.75), frameMark * 0.8) - 0.18 * plateBand;
  calm = clamp(calm, 0.18, 1.0);

  // ---- Island tops: the picture under a satin lacquer, gently domed and calm. ----
  float hCell = hash12(cellId * 2.11 + 8.4);
  float hTint = hash12(cellId * 1.37 + 3.3);
  vec3 island = c * (0.93 + 0.11 * hCell);
  island *= mix(vec3(1.025, 0.995, 0.94), vec3(0.965, 0.995, 1.045), hTint);
  // A broad, soft sheen that slides with tilt and light: satin, not a facet flash.
  vec3 nrm = normalize(vec3(inN * clamp(0.55 - f1 * 3.2, 0.0, 0.55), 1.0));
  vec3 view = normalize(vec3(tUv * 0.85 + (lp - p) * 0.18, 1.0));
  float satin = pow(max(dot(nrm, view), 0.0), 5.0);
  island += uTLight * satin * 0.10 * (0.55 + 0.45 * L);
  float glossD = length((uv - tunePattern(uLight)) * uCardK);
  island += uTLight * exp(-glossD * glossD * 3.5) * 0.045;

  // Rounded rim of each raised island: a bevel gradient running in from the crack, its lit lip
  // brightening and its shadow lip dropping, on the same edge.
  float bevelT = smoothstep(wHalf * 1.1, wHalf * 1.1 + 0.017, edgeD);
  float rimLit = (1.0 - bevelT) * smoothstep(0.02, 0.80, outDot);
  float rimShade = (1.0 - bevelT) * smoothstep(0.02, 0.80, -outDot);
  float rimK = mix(0.55, 1.0, art);
  island *= 1.0 - rimShade * 0.34 * calm * rimK;
  island += uTLight * rimLit * 0.16 * calm * rimK;
  island *= 1.0 + (0.965 + 0.055 * smoothstep(0.0, 0.030, f1) - 1.0) * mix(0.45, 1.0, art);

  // ---- Channel floor: bright metallic foil at the bottom of a recessed groove. ----
  float floorCentre = pow(1.0 - depth01, 1.6);
  vec3 foil = mix(vec3(0.115, 0.095, 0.062), vec3(0.52, 0.445, 0.28), floorCentre);
  foil *= 0.82 + 0.28 * hCell;
  // The shadow-side wall of the channel stays dark whatever the foil does.
  float wallShade = channel * smoothstep(0.1, 0.9, -outDot) * (1.0 - floorCentre);

  // The fuse: a front that sweeps across the card as it tilts, ragged from segment to segment so
  // the light reads as travelling along the crack network, not as a band cut across the picture.
  float tiltMag = length(tUv);
  vec2 axis = tiltMag > 0.07 ? normalize(tUv * vec2(1.0, 0.88)) : normalize(vec2(0.72, -0.69));
  float proj = dot(cp, axis);
  float seg = hash12(cellId * 2.71 + 6.1);
  float front = clamp(dot(tUv, axis), -1.0, 1.5) * 0.85 + (seg - 0.5) * 0.34;
  float fuseBand = exp(-pow((proj - front) / 0.21, 2.0));
  float beads = 0.72 + 0.28 * sin(proj * 10.5 - tiltMag * 13.0 + seg * 6.2831);
  float ignite = fuseBand * beads * (0.30 + 0.88 * smoothstep(0.05, 0.85, tiltMag)) * (0.72 + 0.5 * hash12(cellId + 17.9));
  ignite *= calm;
  // Each crack segment also flashes when its wall faces the reflected light, so tilting lights a new
  // constellation of segments in turn and the light appears to run from segment to segment.
  vec2 reflDir = normalize(tUv * 1.35 + (lp - p) * 0.22 + vec2(0.22, -0.30));
  float segFlash = pow(clamp(dot(inN, reflDir), 0.0, 1.0), 5.0) * (0.30 + 0.70 * smoothstep(0.05, 0.85, tiltMag));
  // Bright beads travel inside the front along the sweep axis as the tilt changes, so the light
  // visibly runs along the crack network instead of only arriving at a new place.
  float phase = clamp(dot(tUv, axis), -1.5, 1.5);
  float travel = pow(0.5 + 0.5 * sin(proj * 15.0 - phase * 21.0 + seg * 6.2831), 4.0)
               * clamp(fuseBand * 1.5, 0.0, 1.0) * (0.25 + 0.75 * smoothstep(0.05, 0.85, tiltMag));
  float glow = clamp(ignite * (0.30 + 0.70 * floorCentre) + segFlash * floorCentre * 1.15 + travel * (0.45 + 0.55 * floorCentre), 0.0, 1.6) * calm;
  vec3 hot = uTLight * (2.1 * glow * floorCentre + 0.55 * ignite);
  foil = mix(foil, vec3(1.05, 1.03, 0.98) * uTLight, clamp(glow * 1.25, 0.0, 1.0));
  foil += hot;
  // The passing front catches the neighbouring rims as it runs by, favouring the lit lip and
  // staying quieter on the paper frame than on the lacquered art.
  island += uTLight * ignite * (1.0 - bevelT) * 0.42 * mix(0.35, 1.0, art)
          * (0.35 + 0.65 * smoothstep(-0.2, 0.9, outDot));
  foil *= 1.0 - wallShade * 0.72 * clamp(calm + 0.3, 0.0, 1.0);

  // Assemble: island, then the hairline darkening, then the channel laid into the island.
  float aaFade = mix(0.16, 1.0, 1.0 - smoothstep(wHalf * 0.7, wHalf * 2.6, px));
  float ch = clamp(channel * aaFade * calm, 0.0, 1.0);
  vec3 col = island * (1.0 - hair * 0.50 * calm);
  col = mix(col, foil, ch);
  col *= 1.0 - hair * 0.10;

  // Matte printed ink sits on top of the lacquer.
  col = mix(col, c, max(glyph * 0.92, frameMark * 0.90));

  // Undo the core shader's 70% frame softening so the lacquer covers the frame in full.
  float frameMix = uLayer > 0.5 ? 1.0 : mix(0.7, 1.0, art);
  return c + (col - c) / frameMix;
}
`;
