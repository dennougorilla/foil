// Embroidery (118): the card stitched as a silk-and-gold patch on woven twill cloth.
// Spliced into CARD_FS via src/gl/finishes/studio.ts after COMMON and TUNE_GLSL, so
// hash12/hash22/vnoise/rgb2hsv/hsv2rgb/luma/face, tuneFaceUv, uCardK, uArt, uLight,
// uPlate, uTAngle and uTLight are in scope.
//
// The art is broken along its own colour boundaries into patches of parallel satin and
// tatami stitches, each patch laid at a contrasting thread angle so neighbouring regions
// catch the light in turn as the card tilts. Every stitch is a plump 3D two-ply thread
// dyed one solid colour from its centre and tucked into staggered needle holes over woven
// backing cloth. Strong outlines are traced with spirally wound gold bullion cord
// (couching), bright highlights weave in gold filament, a satin piping frames the art
// window, and a tight merrowed whip-stitch border wraps the card's outer rim on any shape.
// Nothing reads uTime, so exports close their loop and reduced motion holds it still.

export const EMBROIDERY_GLSL = /* glsl */ `
const float EM_PATCH = 7.2;
const float EM_CORNER = 0.075;
const float EM_RIM_IN = 0.015;
const float EM_MERROW = 0.021;

// Distance along the rounded outer perimeter of the card (in short-side units), continuous
// across all four sides and corners so whip-stitch loops wrap the rim without a seam.
float emPerimeter(vec2 rk, float rimIn, out float total) {
  vec2 cHalf = uCardK * 0.5;
  float r = EM_CORNER - rimIn;
  vec2 h = max(cHalf - EM_CORNER, vec2(1e-4));
  vec2 q = rk - cHalf;
  total = 4.0 * (h.x + h.y) + 6.2831853 * r;
  if (q.y < -h.y && abs(q.x) <= h.x) return q.x + h.x;
  if (q.x > h.x && q.y < -h.y) return 2.0 * h.x + r * atan(q.x - h.x, -(q.y + h.y));
  if (q.x > h.x && abs(q.y) <= h.y) return 2.0 * h.x + 1.5707963 * r + (q.y + h.y);
  if (q.x > h.x && q.y > h.y) return 2.0 * h.x + 2.0 * h.y + 1.5707963 * r + r * atan(q.y - h.y, q.x - h.x);
  if (q.y > h.y && abs(q.x) <= h.x) return 2.0 * h.x + 2.0 * h.y + 3.1415927 * r + (h.x - q.x);
  if (q.x < -h.x && q.y > h.y) return 4.0 * h.x + 2.0 * h.y + 3.1415927 * r + r * atan(-(q.x + h.x), q.y - h.y);
  if (q.x < -h.x && abs(q.y) <= h.y) return 4.0 * h.x + 2.0 * h.y + 4.7123890 * r + (h.y - q.y);
  return 4.0 * h.x + 4.0 * h.y + 4.7123890 * r + r * atan(-(q.y + h.y), -(q.x + h.x));
}

// Colour-snapped embroidery patch at pattern position p (short-side units): finds the two
// nearest Voronoi seeds without sampling inside the loop, then snaps to whichever seed matches
// the picture's macro colour (blurred past pixel-art dither), splitting distinct shapes cleanly.
void emPatch(vec2 uv, vec2 p, out vec2 patchId, out float turn90, out float tuck) {
  vec2 q = p * EM_PATCH;
  vec2 ip = floor(q), fp = fract(q);
  float d1 = 9.0, d2 = 9.0;
  vec2 id1 = vec2(0.0), id2 = vec2(0.0);
  vec2 s1 = vec2(0.0), s2 = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cid = ip + g;
      vec2 sp = g + 0.17 + 0.66 * hash22(cid * 1.31 + 5.7);
      vec2 r = sp - fp;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1; id2 = id1; s2 = s1;
        d1 = d; id1 = cid; s1 = sp;
      } else if (d < d2) {
        d2 = d; id2 = cid; s2 = sp;
      }
    }
  }
  d1 = sqrt(d1);
  d2 = sqrt(d2);
  vec2 uv1 = clamp((ip + s1) / (EM_PATCH * uCardK), 0.004, 0.996);
  vec2 uv2 = clamp((ip + s2) / (EM_PATCH * uCardK), 0.004, 0.996);
  // Read a few mip levels down so dithering and fine grain stay inside one satin patch.
  vec3 cLoc = face(uv, 4.2).rgb;
  vec3 c1 = face(uv1, 4.6).rgb;
  vec3 c2 = face(uv2, 4.6).rgb;
  float snap = (length(cLoc - c1) - length(cLoc - c2)) - 0.065 - (d2 - d1) * 0.2;
  bool pick2 = snap > 0.0;
  patchId = pick2 ? id2 : id1;
  vec3 cSeed = pick2 ? c2 : c1;
  float island = length(cLoc - cSeed) - 0.24;
  turn90 = island > 0.0 ? 1.0 : 0.0;
  float geoSeam = (1.0 - smoothstep(0.0, 0.055, d2 - d1)) * mix(0.32, 0.95, smoothstep(0.05, 0.2, length(c1 - c2)));
  float colSeam = 1.0 - smoothstep(0.0, 0.045, abs(snap));
  float islSeam = 1.0 - smoothstep(0.0, 0.04, abs(island));
  tuck = max(pick2 ? colSeam : max(geoSeam, colSeam * step(-0.045, snap)), islSeam * step(-0.04, island));
}

// Kajiya-Kay anisotropic fiber shading + plump cylindrical two-ply thread relief.
vec3 emShade(
  vec3 baseCol,
  vec2 wDir,
  float fv,
  float fu,
  float plyCoord,
  float detail,
  float goldAmt,
  float pool,
  vec3 L3,
  vec3 H3,
  vec2 hDir,
  float tiltReach
) {
  vec2 wPerp = vec2(-wDir.y, wDir.x);
  float across = abs(dot(wPerp, hDir));
  float dth = dot(vec3(wDir, 0.0), H3);
  float sinTH = sqrt(max(1.0 - dth * dth, 0.0));
  // Dyed silk floss: rich chroma, gentle velvet shift so neighbouring patches stay one cohesive tapestry at rest.
  vec3 hsv = rgb2hsv(baseCol);
  hsv.y = clamp(hsv.y * 1.18 + 0.04 * smoothstep(0.06, 0.25, hsv.y), 0.0, 1.0);
  hsv.z = clamp(hsv.z * 1.03 + 0.01, 0.0, 1.0);
  vec3 silk = hsv2rgb(hsv);
  vec3 gold = mix(vec3(0.68, 0.45, 0.12), vec3(1.0, 0.88, 0.46), 0.28 + 0.72 * across * tiltReach);
  vec3 fiber = mix(silk, gold, goldAmt);

  float velvet = mix(0.91, 1.04, across * tiltReach);
  float sheen = pow(across, 3.2) * pow(sinTH, 7.0) * tiltReach * (0.45 + 0.75 * pool);
  float glint = pow(across, 10.0) * pow(sinTH, 18.0) * tiltReach * (0.35 + 0.85 * pool);

  // Plump rounded stitch cross-section, arched into the needle holes at fu = 0 and 1, with a two-ply twist.
  float cyl = sqrt(max(1.0 - 3.3 * fv * fv, 0.0));
  float arch = smoothstep(0.0, 0.14, fu) * smoothstep(1.0, 0.86, fu);
  float ply = sin((plyCoord + fv * 1.6) * 6.2831853);
  float nx = (fv * 1.95 + ply * 0.24) * detail;
  float ny = ((smoothstep(0.18, 0.0, fu) - smoothstep(0.82, 1.0, fu)) * 1.15 + ply * 0.14) * detail;
  vec3 N3 = normalize(vec3(wPerp * nx + wDir * ny, 1.0));
  float ndl = clamp(dot(N3, L3), 0.0, 1.0);
  float ndh = clamp(dot(N3, H3), 0.0, 1.0);
  float relief = mix(1.0, (0.68 + 0.4 * cyl * (0.5 + 0.5 * arch)) * (0.78 + 0.36 * ndl) * (0.94 + 0.08 * ply), detail);
  float microSpec = pow(ndh, mix(22.0, 46.0, goldAmt)) * detail * (0.4 + 0.6 * arch);

  vec3 specTint = mix(mix(silk, vec3(1.0, 0.98, 0.94), 0.62), vec3(1.0, 0.95, 0.74), goldAmt) * uTLight;
  vec3 outCol = fiber * velvet * relief;
  outCol += specTint * (sheen * mix(0.38, 0.76, goldAmt) + glint * mix(0.28, 0.68, goldAmt) + microSpec * mix(0.3, 0.72, goldAmt));
  return outCol;
}

vec3 embroidery(vec3 c, vec2 uv, vec2 t, float L, float lod, float art) {
  vec2 ruv = tuneFaceUv(uv);
  vec2 rk = ruv * uCardK;
  vec2 p = uv * uCardK;
  float px = max(length(fwidth(p)), 1e-4);

  // Light and half-vector in card space, plus a broad light pool that slides with tilt and uLight.
  vec2 lightOff = (uLight - ruv) * uCardK;
  float pool = exp(-dot(lightOff + t * 0.22, lightOff + t * 0.22) * 1.8);
  vec3 L3 = normalize(vec3(lightOff * 1.6 + t * 1.2, 0.72));
  vec3 H3 = normalize(L3 + vec3(0.0, 0.0, 1.0));
  float hLen = length(H3.xy);
  vec2 hDir = H3.xy / max(hLen, 1e-4);
  float tiltReach = smoothstep(0.025, 0.26, hLen);

  float ca = cos(uTAngle), sa = sin(uTAngle);
  mat2 toWorld = mat2(ca, sa, -sa, ca);

  // ---- Art window: long silk satin & tatami stitches + couched gold bullion outlines ----
  vec2 patchId;
  float turn90, tuck;
  emPatch(uv, p, patchId, turn90, tuck);
  // Mod-3 grid parity guarantees adjacent horizontal and vertical patches differ by ~60 degrees.
  float parity = mod(patchId.x + patchId.y * 2.0, 3.0);
  float ang = (parity / 3.0 + (hash12(patchId * 1.73 + 3.1) - 0.5) * 0.16) * 3.1415927 + turn90 * 1.5707963;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 wDir = toWorld * dir;

  // Sleek satin threads on the stage card; chunkier threads in the hand so stitches read at 80 px.
  float pitch = uPlate > 0.5 ? 78.0 : 36.0;
  float detail = 1.0 - smoothstep(0.26, 0.62, px * pitch);
  float alongP = dot(p, dir);
  float waver = (vnoise(vec2(alongP * 9.0, hash12(patchId + 2.3) * 23.0)) - 0.5) * (0.12 / pitch);
  float v = (dot(p, perp) + waver) * pitch;
  float row = floor(v);
  float fv = fract(v) - 0.5;
  // Long satin spans (7 to 9.5 thread widths), staggered in a diagonal tatami step so they never look like bricks.
  float stLen = 7.2 + 2.3 * hash12(patchId + 9.4);
  float u = alongP * (pitch / stLen) + row * 0.382 + hash12(vec2(row, hash12(patchId) * 53.0)) * 0.28;
  float fu = fract(u);

  // Sample thread colour along the stitch (halfway toward its centre) so threads carry solid silk runs without losing fine detail.
  vec2 stOff = (dir * ((0.5 - fu) * 0.55 * (stLen / pitch)) - perp * (fv / pitch)) / uCardK;
  vec2 stUv = uv + stOff * detail;
  float stInArt = textureLod(uMask, tuneFaceUv(stUv), 0.0).r;
  vec3 stCol = mix(c, mix(c, face(stUv, lod + 0.35).rgb, stInArt), 0.72);
  float lurex = smoothstep(0.78, 0.96, luma(stCol)) * 0.58;
  vec3 litStitch = emShade(stCol, wDir, fv, fu, alongP * pitch * 0.75, detail, lurex, pool, L3, H3, hDir, tiltReach);

  // Woven backing cloth glimpsed softly in the needle dimples and thread valleys.
  float wvDetail = 1.0 - smoothstep(0.24, 0.58, px * 144.0);
  float wv = 0.5 + 0.5 * sin(p.x * 144.0 * 6.2831853) * sin(p.y * 144.0 * 6.2831853);
  vec3 backing = (stCol * 0.54 + vec3(0.04, 0.035, 0.03)) * mix(1.0, 0.88 + 0.24 * wv, wvDetail);
  float hole = smoothstep(0.0, 0.11, min(fu, 1.0 - fu));
  float rowCov = smoothstep(0.5, 0.36, abs(fv));
  float cov = mix(0.94, rowCov * (0.48 + 0.52 * hole), detail) * (1.0 - 0.45 * tuck * mix(0.55, 1.0, detail));
  vec3 artCloth = mix(backing, litStitch, cov);

  // Couched gold bullion cord (kinkoma-shishu) tracing smooth macro outlines inside the art window.
  vec2 wIn = min(ruv - uArt.xy, uArt.zw - ruv) * uCardK;
  float clearOfWin = smoothstep(0.01, 0.024, min(wIn.x, wIn.y));
  float elod = max(lod, 3.0);
  vec2 sp = vec2(0.0058) / uCardK;
  vec3 gx = (face(uv + vec2(sp.x, 0.0), elod).rgb - face(uv - vec2(sp.x, 0.0), elod).rgb) * 0.6
          + (face(uv + sp, elod).rgb - face(uv - sp, elod).rgb) * 0.2
          + (face(uv + vec2(sp.x, -sp.y), elod).rgb - face(uv - vec2(sp.x, -sp.y), elod).rgb) * 0.2;
  vec3 gy = (face(uv + vec2(0.0, sp.y), elod).rgb - face(uv - vec2(0.0, sp.y), elod).rgb) * 0.6
          + (face(uv + sp, elod).rgb - face(uv - sp, elod).rgb) * 0.2
          - (face(uv + vec2(sp.x, -sp.y), elod).rgb - face(uv - vec2(sp.x, -sp.y), elod).rgb) * 0.2;
  float gMag = sqrt(dot(gx, gx) + dot(gy, gy));
  float cord = smoothstep(0.27, 0.45, gMag) * clearOfWin;
  vec2 gVec = vec2(luma(gx) + 0.35 * (gx.r - gx.b), luma(gy) + 0.35 * (gy.r - gy.b));
  vec2 cDir = normalize(vec2(-gVec.y, gVec.x) + vec2(1e-5, 0.0));
  float coilDetail = 1.0 - smoothstep(0.24, 0.58, px * 196.0);
  float coil = fract(dot(p, cDir) * 196.0) - 0.5;
  vec3 goldCord = emShade(vec3(0.96, 0.75, 0.3), toWorld * cDir, coil * 0.75, 0.5, dot(p, cDir) * 196.0, coilDetail, 1.0, pool, L3, H3, hDir, tiltReach);
  artCloth *= 1.0 - 0.24 * smoothstep(0.15, 0.32, gMag) * (1.0 - cord) * clearOfWin;
  artCloth = mix(artCloth, goldCord, cord * 0.92);

  // ---- Frame: diagonal 2/2 twill cloth, calmed behind the nameplate so words read crisply ----
  float onPlate = smoothstep(uArt.w, uArt.w + 0.022 / uCardK.y, ruv.y);
  if (uArt.y * uCardK.y > 0.085) onPlate = max(onPlate, 1.0 - smoothstep(uArt.y - 0.022 / uCardK.y, uArt.y, ruv.y));
  float twDetail = 1.0 - smoothstep(0.22, 0.55, px * 136.0);
  float tw = 0.5 + 0.5 * sin((p.x + p.y) * 136.0 * 6.2831853);
  float twCross = 0.5 + 0.5 * sin((p.x - p.y) * 272.0 * 6.2831853);
  vec2 twWorld = toWorld * vec2(0.7071068, -0.7071068);
  float twSheen = pow(abs(dot(vec2(-twWorld.y, twWorld.x), hDir)), 4.0) * tiltReach;
  vec3 frameCloth = c * (1.0 + ((tw - 0.5) * 0.15 + (twCross - 0.5) * 0.05) * twDetail * (1.0 - 0.65 * onPlate));
  frameCloth += mix(c, vec3(1.0, 0.98, 0.93), 0.55) * uTLight * twSheen * 0.16 * (1.0 - 0.5 * onPlate);

  vec3 col = mix(frameCloth, artCloth, art);

  // ---- Satin piping border around the art window (stepped aside when the picture is the whole card) ----
  float hasFrame = step(0.015, uArt.x * uCardK.x + (1.0 - uArt.z) * uCardK.x);
  vec2 aMid = (uArt.xy + uArt.zw) * 0.5 * uCardK;
  vec2 aHalf = (uArt.zw - uArt.xy) * 0.5 * uCardK;
  float ar = uArt.y * uCardK.y > 0.085 ? 0.008 : 0.034;
  vec2 qa = abs(rk - aMid) - max(aHalf - ar, vec2(0.0));
  float dWin = length(max(qa, 0.0)) + min(max(qa.x, qa.y), 0.0) - ar;
  float pd = (dWin - 0.0046) / 0.0052;
  float pipeMask = hasFrame * smoothstep(1.15, 0.72, abs(pd));
  vec2 sgnA = sign(rk - aMid + 1e-6);
  vec2 caV = max(qa, 0.0);
  vec2 winN = normalize(dot(caV, caV) > 1e-6 ? sgnA * caV : (qa.x > qa.y ? vec2(sgnA.x, 0.0) : vec2(0.0, sgnA.y)));
  float pipeArc = dot(rk - aMid, vec2(-winN.y, winN.x));
  float pipeDetail = 1.0 - smoothstep(0.24, 0.58, px * 124.0);
  vec3 pipeBase = mix(vec3(0.92, 0.72, 0.3), c * 0.65 + vec3(0.32, 0.24, 0.1), 0.3);
  vec3 pipeCol = emShade(pipeBase, winN, fract(pipeArc * 124.0) - 0.5, clamp(pd * 0.5 + 0.5, 0.0, 1.0), pipeArc * 124.0, pipeDetail, 0.84, pool, L3, H3, hDir, tiltReach);
  col *= 1.0 - hasFrame * 0.25 * smoothstep(0.009, 0.003, abs(abs(pd) - 1.05));
  col = mix(col, pipeCol, pipeMask);

  // ---- Outer merrowed whip-stitch patch border (inside the ink outline, or at the rim when frameless) ----
  float rimIn = EM_RIM_IN * hasFrame;
  vec2 cHalf = uCardK * 0.5;
  vec2 qc = abs(rk - cHalf) - max(cHalf - EM_CORNER, vec2(0.0));
  float inRim = -(length(max(qc, 0.0)) + min(max(qc.x, qc.y), 0.0) - EM_CORNER) - rimIn;
  float merrowMask = smoothstep(-px * 1.2, px * 1.2, inRim) * (1.0 - smoothstep(EM_MERROW - px * 1.2, EM_MERROW + px * 1.2, inRim));
  vec2 sgnC = sign(rk - cHalf + 1e-6);
  vec2 ccV = max(qc, 0.0);
  vec2 rimN = normalize(dot(ccV, ccV) > 1e-6 ? sgnC * ccV : (qc.x > qc.y ? vec2(sgnC.x, 0.0) : vec2(0.0, sgnC.y)));
  float perimTotal;
  float arc = emPerimeter(rk, rimIn, perimTotal);
  float rimPitch = uPlate > 0.5 ? 104.0 : 54.0;
  float loops = max(floor(perimTotal * rimPitch + 0.5), 8.0);
  float rimPhase = arc / perimTotal * loops;
  float rimDetail = 1.0 - smoothstep(0.24, 0.58, px * rimPitch);
  vec3 rimSilk = mix(c * 0.72 + vec3(0.18, 0.1, 0.06), vec3(0.92, 0.68, 0.28), 0.48);
  vec3 merrowCol = emShade(rimSilk, rimN, fract(rimPhase) - 0.5, clamp(inRim / EM_MERROW, 0.0, 1.0), rimPhase, rimDetail, 0.6, pool, L3, H3, hDir, tiltReach);
  col *= 1.0 - 0.28 * exp(-pow((inRim - EM_MERROW) / 0.0035, 2.0));
  col = mix(col, merrowCol, merrowMask);

  // Roll off bright silk and gold highlights smoothly instead of clipping to flat white.
  return mix(col, 0.84 + 0.16 * (1.0 - exp((0.84 - col) / 0.16)), step(0.84, col));
}
`;
