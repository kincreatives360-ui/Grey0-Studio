import { GREY0_SHADER_COMMON } from './Grey0ShaderCommon';

export const GREY0_FS_POST = `
precision highp float;
uniform sampler2D uGrey0Scene, uGrey0Label;
uniform vec2 uGrey0Res;
uniform float uGrey0Seed, uGrey0AlphaOut, uGrey0LabelOn;
uniform int uGrey0LabelBlend;
// edge glass: top, bottom, left, right strength; width is a fraction of the frame along each axis
uniform vec4 uGrey0Edge;
uniform float uGrey0EW, uGrey0ER, uGrey0ED, uGrey0ES, uGrey0EF, uGrey0EH, uGrey0EB, uGrey0EX; uniform int uGrey0ECurve; uniform vec3 uGrey0EdgeTint;
uniform float uGrey0LensOn; uniform int uGrey0LensMode;
uniform vec2 uGrey0LensC, uGrey0LensS; uniform float uGrey0LensR, uGrey0LensRef, uGrey0LensFrost, uGrey0LensDisp, uGrey0LensBevel, uGrey0LensHi, uGrey0LensMag, uGrey0LensShadow, uGrey0LensTintA;
uniform vec3 uGrey0LensTint;
uniform float uGrey0Grain, uGrey0Vig, uGrey0Bloom, uGrey0Chroma, uGrey0Contrast, uGrey0Sat, uGrey0EdgeBlur, uGrey0Exposure;
out vec4 o;
${GREY0_SHADER_COMMON}
float prof(float t, float along){
  if (uGrey0ECurve == 1) return pow(t, 1.35);
  if (uGrey0ECurve == 2) return t * t * (.72 + .28 * sin(along * 46. + t * 7.));
  return t * t * (3. - 2. * t) * t;
}
vec3 applyLabelBlend(vec3 b, vec3 s, int mode){
  if (mode == 1) return min(b + s, 1.);
  if (mode == 2) return 1. - (1. - b) * (1. - s);
  if (mode == 3) return b * s;
  if (mode == 4) return min(b, s);
  if (mode == 5) return max(b, s);
  if (mode == 6) return vec3(
    s.r <= 0. ? 0. : 1. - min(1., (1. - b.r) / s.r),
    s.g <= 0. ? 0. : 1. - min(1., (1. - b.g) / s.g),
    s.b <= 0. ? 0. : 1. - min(1., (1. - b.b) / s.b)
  );
  if (mode == 7) return max(b + s - 1., 0.);
  if (mode == 8) return vec3(
    s.r >= 1. ? 1. : min(1., b.r / max(1. - s.r, 1e-5)),
    s.g >= 1. ? 1. : min(1., b.g / max(1. - s.g, 1e-5)),
    s.b >= 1. ? 1. : min(1., b.b / max(1. - s.b, 1e-5))
  );
  if (mode == 9) return mix(2. * b * s, 1. - 2. * (1. - b) * (1. - s), step(.5, b));
  if (mode == 10) return vec3(
    s.r <= .5 ? b.r - (1. - 2. * s.r) * b.r * (1. - b.r) : b.r + (2. * s.r - 1.) * ((b.r <= .25 ? ((16. * b.r - 12.) * b.r + 4.) * b.r : sqrt(b.r)) - b.r),
    s.g <= .5 ? b.g - (1. - 2. * s.g) * b.g * (1. - b.g) : b.g + (2. * s.g - 1.) * ((b.g <= .25 ? ((16. * b.g - 12.) * b.g + 4.) * b.g : sqrt(b.g)) - b.g),
    s.b <= .5 ? b.b - (1. - 2. * s.b) * b.b * (1. - b.b) : b.b + (2. * s.b - 1.) * ((b.b <= .25 ? ((16. * b.b - 12.) * b.b + 4.) * b.b : sqrt(b.b)) - b.b)
  );
  if (mode == 11) return mix(2. * b * s, 1. - 2. * (1. - b) * (1. - s), step(.5, s));
  if (mode == 12) return vec3(
    s.r <= .5 ? (s.r <= 0. ? 0. : 1. - min(1., (1. - b.r) / (2. * s.r))) : (s.r >= 1. ? 1. : min(1., b.r / max(2. * (1. - s.r), 1e-5))),
    s.g <= .5 ? (s.g <= 0. ? 0. : 1. - min(1., (1. - b.g) / (2. * s.g))) : (s.g >= 1. ? 1. : min(1., b.g / max(2. * (1. - s.g), 1e-5))),
    s.b <= .5 ? (s.b <= 0. ? 0. : 1. - min(1., (1. - b.b) / (2. * s.b))) : (s.b >= 1. ? 1. : min(1., b.b / max(2. * (1. - s.b), 1e-5)))
  );
  if (mode == 13) return clamp(b + 2. * s - 1., 0., 1.);
  if (mode == 14) return vec3(
    s.r <= .5 ? min(b.r, 2. * s.r) : max(b.r, 2. * s.r - 1.),
    s.g <= .5 ? min(b.g, 2. * s.g) : max(b.g, 2. * s.g - 1.),
    s.b <= .5 ? min(b.b, 2. * s.b) : max(b.b, 2. * s.b - 1.)
  );
  if (mode == 15) return step(1., b + s);
  if (mode == 16) return abs(b - s);
  if (mode == 17) return b + s - 2. * b * s;
  if (mode == 18) return max(b - s, 0.);
  if (mode == 19) return clamp(b / max(s, vec3(1e-5)), 0., 1.);
  if (mode == 20 || mode == 21 || mode == 22) {
    float lb = dot(b, vec3(.299, .587, .114));
    float ls = dot(s, vec3(.299, .587, .114));
    if (mode == 22) return clamp(b + (ls - lb), 0., 1.);
    if (mode == 21) return clamp(s + (lb - ls), 0., 1.);
    float sb = max(b.r, max(b.g, b.b)) - min(b.r, min(b.g, b.b));
    float ss = max(s.r, max(s.g, s.b)) - min(s.r, min(s.g, s.b));
    vec3 chroma = sb > 1e-5 ? (b - lb) * (ss / sb) : vec3(0.);
    return clamp(lb + chroma, 0., 1.);
  }
  return s;
}
vec4 S(vec2 uv, float lod){ return textureLod(uGrey0Scene, uv, lod); }
void main(){
  vec2 uv = gl_FragCoord.xy / uGrey0Res;
  float asp = uGrey0Res.x / uGrey0Res.y;
  // ---- edge glass: the image is smeared toward each rim in streaks along the rim's normal,
  // each colour by a different length, softening and clouding as it reaches the edge
  vec2 smear = vec2(0.), scale = vec2(1.), stretch = vec2(0.);
  float lod = 0., haze = 0.;
  if (dot(uGrey0Edge, vec4(1.)) > 0.){
    float W = max(uGrey0EW, 1e-3);
    vec4 dist = vec4(1. - uv.y, uv.y, uv.x, 1. - uv.x);
    vec2 dirs[4] = vec2[4](vec2(0., -1.), vec2(0., 1.), vec2(1., 0.), vec2(-1., 0.));
    for (int k = 0; k < 4; k++){
      float s = uGrey0Edge[k];
      if (s <= 0.) continue;
      float t0 = clamp(1. - dist[k] / W, 0., 1.), t = pow(t0, 1. + uGrey0EF * 2.5);
      float f = prof(t, k < 2 ? uv.x * asp : uv.y) * s;
      smear += dirs[k] * f * uGrey0ER * W * 1.25;
      // crisp stretch: content at the inner edge of the band is pulled out across it
      stretch += dirs[k] * W * t0 * (uGrey0EX * f / (1. + uGrey0EX * f));
      if (k < 2) scale.x /= 1. + uGrey0EB * f; else scale.y /= 1. + uGrey0EB * f;
      lod += f * uGrey0ES * 4.5;
      haze += f * f * uGrey0EH;
    }
  }
  vec2 uv0 = .5 + (uv - .5) * scale + stretch;
  vec2 sd2 = stretch * uGrey0ED * .35;
  // ---- liquid lens: a slab of glass with a rounded rim, refracting with per-colour index of refraction
  vec2 offR = vec2(0.), offG = vec2(0.), offB = vec2(0.);
  float lensShade = 1.; vec3 lensAdd = vec3(0.); float lensTint = 0., lensMix = 0.;
  if (uGrey0LensOn > .5){
    vec2 p = (uv - uGrey0LensC) * vec2(asp, 1.);
    if (uGrey0LensMode == 1){
      float R = uGrey0LensS.x, r = length(p);
      float k = clamp(1. - r / (R * 2.2), 0., 1.);
      float ang = uGrey0LensRef * 4. * k * k;
      mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
      vec2 q = rot * p * (1. - .35 * k * k), d = q - p; d.x /= asp;
      offR = offG = offB = d;
      lod += uGrey0LensFrost * 4. * k;
      lensShade = smoothstep(R * .32, R * .55, r);
      lensAdd = vec3(1., .78, .55) * exp(-pow((r - R * .55) / (R * .06), 2.)) * uGrey0LensHi;
    } else {
      vec2 hs = uGrey0LensS;
      float rad = uGrey0LensR * min(hs.x, hs.y);
      float sd = sdRoundBox(p, hs, rad);
      float px = 1. / uGrey0Res.y;
      if (sd < px){
        float e = max(-sd, 0.), bw = max(uGrey0LensBevel * min(hs.x, hs.y), 1e-3), u = clamp(e / bw, 0., 1.), q = 1. - u;
        // circular bevel: flat on top, curving down to the rim
        float slope = min(q / sqrt(max(1. - q * q, .0025)), 14.);
        float h = 1.5 * px;
        vec2 n2 = normalize(vec2(sdRoundBox(p + vec2(h, 0.), hs, rad) - sdRoundBox(p - vec2(h, 0.), hs, rad), sdRoundBox(p + vec2(0., h), hs, rad) - sdRoundBox(p - vec2(0., h), hs, rad)) + 1e-6);
        vec3 N = normalize(vec3(n2 * slope, 1.));
        float T = uGrey0LensRef * bw * 1.6;
        // a real index spread is too faint to see, so the spectrum spans a fraction of the bend itself:
        // zero on the flat top, widest where the bevel bends most
        vec3 Rg = refract(vec3(0., 0., -1.), N, 1. / 1.5);
        vec2 bend = Rg.xy / max(-Rg.z, .2) * T;
        offG = bend - p * uGrey0LensMag; offR = offG + bend * .4 * uGrey0LensDisp; offB = offG - bend * .4 * uGrey0LensDisp;
        offR.x /= asp; offG.x /= asp; offB.x /= asp;
        lod += uGrey0LensFrost * 4.;
        float fres = pow(1. - N.z, 2.2);
        vec3 L = normalize(vec3(-.45, .7, .55));
        float spec = pow(max(dot(N, normalize(L + vec3(0., 0., 1.))), 0.), 80.);
        float rimTop = (1. - smoothstep(0., 1.6 * px, e)) * (.35 + .65 * smoothstep(-.2, .8, dot(n2, vec2(-.5, .85))));
        float rimIn = exp(-e / (bw * .12)) * .25;
        lensAdd = vec3(1.) * (spec * .9 + rimTop * .55 + rimIn * .3 + fres * .35 * smoothstep(-.6, .9, n2.y)) * uGrey0LensHi;
        lensTint = uGrey0LensTintA;
        lensMix = 1. - smoothstep(0., px, sd);
      } else {
        float ds = sdRoundBox(p - vec2(0., -.012), hs, rad);
        lensShade = 1. - uGrey0LensShadow * .16 * (1. - smoothstep(0., .07, ds));
      }
    }
  }
  vec2 ca = (uv - .5) * uGrey0Chroma * .012;
  if (uGrey0EdgeBlur > 0.){ vec2 c = abs(uv - .5) * 2.; lod += uGrey0EdgeBlur * 6. * smoothstep(.45, 1., max(c.x, c.y)); }
  vec3 col; float alpha;
  // dispersion: each tap is one wavelength d, shifted along D (stretch, bulge, lens, chroma) and along the smear,
  // with a little extra blur so neighbouring taps overlap. Along a smear the taps are fixed and evenly spaced
  // (wavelengths shuffled by the golden ratio), since per-pixel jitter there reads as grain; a short spread
  // with no smear (lens, card stretch) keeps jittered taps
  vec2 D = (offR - offB) * .5 + sd2 + ca + (uv - .5) * (scale - 1.) * uGrey0ED * .3, base = uv0 + offG;
  float sm = length(smear * uGrey0Res), dp = length(D * uGrey0Res);
  if (sm + dp > .75){
    bool smr = sm > .5;
    int N = smr ? 32 : int(clamp(ceil(dp * .75), 3., 16.));
    float fN = float(N), j = smr ? .5 : ign(gl_FragCoord.xy), j2 = hash12(gl_FragCoord.xy + 7.13);
    // each colour only sees about a third of the taps, so the blur covers that colour's tap spacing
    float l2 = lod + clamp(log2(max(sm * 3.2, dp * 2.) / fN), 0., 5.);
    vec3 acc = vec3(0.), ws = vec3(0.); float aa = 0., wa = 0.;
    for (int i = 0; i < 32; i++){
      if (i >= N) break;
      float fi = float(i), d = smr ? fract(fi * .618034 + .31) * 2. - 1. : (fi + j) / fN * 2. - 1.;
      float k = smr ? (fi + .5) / fN : fract(fi * .618034 + j2), w = 1. - k * .55;
      vec4 s = S(base + D * d + smear * (k * max(0., 1. + uGrey0ED * .6 * d) + uGrey0ED * .22 * d), l2);
      vec3 sw = spec(d) * w; acc += s.rgb * sw; ws += sw; aa += s.a * w; wa += w;
    }
    col = max(acc / ws, 0.); alpha = aa / wa;
  } else { vec4 g = S(base, lod); col = g.rgb; alpha = g.a; }
  col = mix(col, uGrey0EdgeTint, clamp(haze, 0., .85));
  col = mix(col, uGrey0LensTint, lensTint * lensMix) * lensShade + lensAdd * lensMix + (uGrey0LensMode == 1 ? lensAdd : vec3(0.));
  if (uGrey0Bloom > 0.){
    vec3 b1 = textureLod(uGrey0Scene, uv, 3.).rgb, b2 = textureLod(uGrey0Scene, uv, 5.).rgb;
    col += (max(b1 - .55, 0.) * .7 + max(b2 - .45, 0.) * .9) * uGrey0Bloom;
  }
  col *= uGrey0Exposure;
  col = (col - .5) * uGrey0Contrast + .5;
  float l = dot(col, vec3(.299, .587, .114));
  col = mix(vec3(l), col, uGrey0Sat);
  vec2 vp = (uv - .5) * vec2(asp, 1.);
  col *= 1. - uGrey0Vig * smoothstep(.3, 1.05, length(vp) / max(asp, 1.) * 1.35);
  col += (hash12(gl_FragCoord.xy + uGrey0Seed * 17.31) - .5) * uGrey0Grain * .16;
  if (uGrey0LabelOn > .5){ vec4 Lb = texture(uGrey0Label, vec2(uv.x, 1. - uv.y)); if (Lb.a > 1e-5) { vec3 src = clamp(Lb.rgb / Lb.a, 0., 1.); vec3 blended = uGrey0LabelBlend == 0 ? src : applyLabelBlend(clamp(col, 0., 1.), src, uGrey0LabelBlend); col = mix(col, blended, Lb.a); } alpha = max(alpha, Lb.a); }
  if (uGrey0AlphaOut > .5 && alpha <= 1e-4) { o = vec4(0.); return; }
  o = uGrey0AlphaOut > .5 ? vec4(col, alpha) : vec4(col, 1.);
}
`;

