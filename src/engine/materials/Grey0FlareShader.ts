import { GREY0_SHADER_COMMON } from './Grey0ShaderCommon';

export const GREY0_FS_FLARE = `
precision highp float;
uniform vec2 uGrey0Res, uGrey0C, uGrey0H;
uniform float uGrey0R, uGrey0W, uGrey0Dir, uGrey0Shadow, uGrey0Border, uGrey0EdgeSh, uGrey0Chroma, uGrey0BlurSp, uGrey0Rim, uGrey0NewTop;
uniform float uGrey0AmpO, uGrey0SpO, uGrey0BlurO, uGrey0RimO;
uniform float uGrey0AmpN, uGrey0SpN, uGrey0BlurN, uGrey0RimN;
uniform sampler2D uGrey0TexA0, uGrey0TexA1, uGrey0TexA2, uGrey0TexA3, uGrey0TexB0, uGrey0TexB1, uGrey0TexB2, uGrey0TexB3;
uniform vec3 uGrey0Lv;
out vec4 o;
${GREY0_SHADER_COMMON}
float lineX(){ return -uGrey0H.x + uGrey0W * 2. * uGrey0H.x; }
float horn(float d, float w){ float sw = max(w, 1e-4); float k = max(1. - d / sw, 0.); return k * k * k; }
float hornSlope(float d, float w){ float sw = max(w, 1e-4); float k = max(1. - d / sw, 0.); return 3. * k * k / sw; }
float profO(float sx, float L){ return (sx < L && uGrey0NewTop > .5) ? 0. : horn(max(sx - L, 0.), uGrey0SpO * 6. * uGrey0H.x); }
float profN(float sx, float L){ return (sx > L && uGrey0NewTop < .5) ? 0. : horn(max(L - sx, 0.), uGrey0SpN * 6. * uGrey0H.x); }
float hyO(float sx, float L){ return uGrey0H.y * (1. + uGrey0AmpO * profO(sx, L)); }
float hyN(float sx, float L){ return uGrey0H.y * (1. + uGrey0AmpN * profN(sx, L)); }
float shapeSdf(float qx, float ay, float h, float slope, float r){
  float qy = (ay - h) / sqrt(1. + slope * slope);
  vec2 qq = vec2(qx, qy) + r;
  return length(max(qq, 0.)) + min(max(qq.x, qq.y), 0.) - r;
}
float sdfO(vec2 q){
  float sx = q.x * uGrey0Dir, L = lineX();
  if (L >= uGrey0H.x - .5) return 1e5;
  float slope = sx > L ? uGrey0H.y * uGrey0AmpO * hornSlope(sx - L, uGrey0SpO * 6. * uGrey0H.x) : 0.;
  float Lc = L - (uGrey0NewTop > .5 ? uGrey0R + uGrey0Rim + 4. : 0.);
  float r = mix(uGrey0R, min(uGrey0R, uGrey0SpO * 2. * uGrey0H.x * .6), profO(sx, L) * step(.001, uGrey0AmpO));
  return shapeSdf(max(Lc - sx, sx - uGrey0H.x), abs(q.y), hyO(sx, L), slope, min(r, (uGrey0H.x - Lc) * .5));
}
float sdfN(vec2 q){
  float sx = q.x * uGrey0Dir, L = lineX();
  if (L <= -uGrey0H.x + .5) return 1e5;
  float slope = sx < L ? uGrey0H.y * uGrey0AmpN * hornSlope(L - sx, uGrey0SpN * 6. * uGrey0H.x) : 0.;
  float Lc = L + (uGrey0NewTop < .5 ? uGrey0R + uGrey0Rim + 4. : 0.);
  float r = mix(uGrey0R, min(uGrey0R, uGrey0SpN * 2. * uGrey0H.x * .6), profN(sx, L) * step(.001, uGrey0AmpN));
  return shapeSdf(max(-uGrey0H.x - sx, sx - Lc), abs(q.y), hyN(sx, L), slope, min(r, (Lc + uGrey0H.x) * .5));
}
// colour split as a jittered spectrum of taps (see spec in GREY0_SHADER_COMMON), so it never shows stepped copies
vec3 split(sampler2D t, vec2 uv, float ca){
  if (abs(ca) * uGrey0H.x < .25) return texture(t, uv).rgb;
  vec3 acc = vec3(0.), ws = vec3(0.); float j = ign(gl_FragCoord.xy);
  for (int i = 0; i < 6; i++){ float d = (float(i) + j) / 6. * 2. - 1.; vec3 w = spec(d); acc += texture(t, uv + vec2(ca * d, 0.)).rgb * w; ws += w; }
  return max(acc / ws, 0.);
}
#define BLUR(T0, T1, T2, T3) { \\
  if (b < .3) return texture(T0, uv).rgb; \\
  float ca = uGrey0Chroma * b * uGrey0Dir / (2. * uGrey0H.x); \\
  if (b <= uGrey0Lv.x) return mix(texture(T0, uv).rgb, split(T1, uv, ca), b / uGrey0Lv.x); \\
  if (b <= uGrey0Lv.y) return mix(split(T1, uv, ca), split(T2, uv, ca), (b - uGrey0Lv.x) / (uGrey0Lv.y - uGrey0Lv.x)); \\
  return mix(split(T2, uv, ca), split(T3, uv, ca), clamp((b - uGrey0Lv.y) / (uGrey0Lv.z - uGrey0Lv.y), 0., 1.)); }
vec3 blurA(vec2 uv, float b) BLUR(uGrey0TexA0, uGrey0TexA1, uGrey0TexA2, uGrey0TexA3)
vec3 blurB(vec2 uv, float b) BLUR(uGrey0TexB0, uGrey0TexB1, uGrey0TexB2, uGrey0TexB3)
vec3 rimShade(vec3 c, float de, float on){
  float lum = dot(c, vec3(.299, .587, .114));
  float band = (1. - smoothstep(uGrey0Rim - 1.2, uGrey0Rim + 1.2, de)) * on;
  // light and dark content get different glass faces; blend them so a mid-tone never flips per pixel
  float hi = smoothstep(.4, .6, lum);
  vec3 face = mix(c * .55 + vec3(.2), c * .9, hi);
  face *= 1. - .25 * smoothstep(0., uGrey0Rim, de) * mix(1., .2, hi);
  c = mix(c, face, band);
  c += (1. - smoothstep(0., 1.5, de)) * on * mix(.12, .03, hi);
  c *= 1. - on * .18 * (smoothstep(uGrey0Rim - 1., uGrey0Rim + 2., de) * exp(-max(de - uGrey0Rim, 0.) / (uGrey0Rim * 1.5)));
  return c;
}
vec4 over(vec4 dst, vec3 c, float a){ return vec4(c, 1.) * a + dst * (1. - a); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uGrey0Res.y - gl_FragCoord.y);
  vec2 q = p - uGrey0C;
  vec2 so = vec2(0., uGrey0H.y * .07);
  float ds = min(sdfN(q - so), sdfO(q - so));
  vec4 col = vec4(0., 0., 0., uGrey0Shadow * (1. - smoothstep(-uGrey0H.y * .12, uGrey0H.y * .38, ds)) * .45);
  float sx = q.x * uGrey0Dir, L = lineX();
  float tx = (q.x + uGrey0H.x) / (2. * uGrey0H.x);
  float edgeS = uGrey0H.x * .05;
  float dO = sdfO(q);
  float aO = 1. - smoothstep(-1., 1., dO / max(fwidth(dO), 1e-3));
  vec3 cO = vec3(0.);
  if (aO > 0.){
    vec2 uvO = vec2(tx, .5 + q.y / (2. * hyO(sx, L)));
    cO = blurA(uvO, uGrey0BlurO * horn(max(sx - L, 0.), uGrey0BlurSp * 6. * uGrey0H.x));
    cO = rimShade(cO, max(sx - L, 0.), uGrey0RimO);
    if (uGrey0NewTop > .5 && sx > L) cO *= 1. - exp(-(sx - L) / edgeS) * .4 * uGrey0EdgeSh * uGrey0RimN;
    cO += uGrey0Border * (1. - smoothstep(0., 2., abs(dO + 1.5)));
  }
  float dN = sdfN(q);
  float aN = 1. - smoothstep(-1., 1., dN / max(fwidth(dN), 1e-3));
  vec3 cN = vec3(0.);
  if (aN > 0.){
    vec2 uvN = vec2(tx, .5 + q.y / (2. * hyN(sx, L)));
    cN = blurB(uvN, uGrey0BlurN * horn(max(L - sx, 0.), uGrey0BlurSp * 6. * uGrey0H.x));
    cN = rimShade(cN, max(L - sx, 0.), uGrey0RimN);
    if (uGrey0NewTop < .5 && sx < L) cN *= 1. - exp(-(L - sx) / edgeS) * .4 * uGrey0EdgeSh * uGrey0RimO;
    cN += uGrey0Border * (1. - smoothstep(0., 2., abs(dN + 1.5)));
  }
  if (uGrey0NewTop > .5){ col = over(col, cO, aO); col = over(col, cN, aN); }
  else             { col = over(col, cN, aN); col = over(col, cO, aO); }
  o = col;
}
`;

