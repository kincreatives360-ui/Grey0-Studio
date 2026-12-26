import { GREY0_SHADER_COMMON } from './Grey0ShaderCommon';

// Bending: a card curls around a vertical axis (uGrey0Bend, along its width) and/or a horizontal one
// (uGrey0BendY, along its height). z0 pushes the point along the bent surface's normal, for the back of
// a thick card and its edge walls.
const BEND = `
uniform float uGrey0Bend, uGrey0BendY;
vec3 bendRot(vec3 v, float tx, float ty){
  v = vec3(v.x, v.y * cos(ty) + v.z * sin(ty), -v.y * sin(ty) + v.z * cos(ty));
  return vec3(v.x * cos(tx) + v.z * sin(tx), v.y, -v.x * sin(tx) + v.z * cos(tx));
}
vec3 bendP(vec2 lp, float z0, out float tx, out float ty){
  vec3 p = vec3(lp, 0.);
  tx = abs(uGrey0Bend) > 1e-4 ? lp.x * uGrey0Bend : 0.; ty = abs(uGrey0BendY) > 1e-4 ? lp.y * uGrey0BendY : 0.;
  if (abs(uGrey0BendY) > 1e-4){ p.y = sin(ty) / uGrey0BendY; p.z = (cos(ty) - 1.) / uGrey0BendY; }
  if (abs(uGrey0Bend) > 1e-4){ float R = 1. / uGrey0Bend + p.z; p.x = sin(tx) * R; p.z = cos(tx) * R - 1. / uGrey0Bend; }
  return p + bendRot(vec3(0., 0., 1.), tx, ty) * z0;
}`;

// Crumple: the sheet wraps into a loose ball and folds along straight creases (triangle waves in a
// few seeded directions), like paper scrunched in a hand. 0 leaves the card flat.
const CRUMPLE = `
// Crumple: the sheet wraps into a loose ball and folds along straight creases (triangle waves in a
// few seeded directions), like paper scrunched in a hand. 0 leaves the card flat.
vec3 crumple(vec2 lp, vec3 p){
  float R = max(uGrey0Size.x, uGrey0Size.y) * .5, k = uGrey0Crumple; vec2 q = lp / R;
  float z = 0.; vec2 dxy = vec2(0.);
  for (int i = 0; i < 7; i++){
    float a = uGrey0CrSeed * 7.13 + float(i) * 2.39996, f = 1.2 + float(i) * .62; vec2 d = vec2(cos(a), sin(a));
    float tri = abs(fract(dot(q, d) * f + fract(uGrey0CrSeed * (3.7 + float(i) * 1.3))) - .5) * 2. - .5;
    z += tri / f; dxy += d * tri / f;
  }
  float ball = 1.3 * smoothstep(0., 1., k);
  if (ball > 1e-3){ vec2 g = q * ball; float rb = R / ball; p = vec3(rb * sin(g.x) * cos(g.y), rb * sin(g.y), rb * (cos(g.x) * cos(g.y) - 1.)); }
  return p * (1. - .1 * k) + vec3(dxy * R * k * .2, z * R * k * .55);
}
`;

export const GREY0_VS_CARD = `
in vec2 aUV;
uniform mat4 uGrey0Model, uGrey0VP;
uniform vec2 uGrey0Size, uGrey0Expand;
uniform float uGrey0Off, uGrey0Crumple, uGrey0CrSeed;
uniform vec4 uGrey0ClothData;
out vec2 vUV, vLocal;
out vec3 vN, vW;
${BEND}
${CRUMPLE}
void main(){
  vec2 s = uGrey0Size + uGrey0Expand * 2.;
  vec2 lp = (aUV - .5) * s;
  float tx, ty;
  vec3 p = bendP(lp, uGrey0Off, tx, ty), n = bendRot(vec3(0., 0., 1.), tx, ty);
  if (uGrey0ClothData.x > 0.){
    float u = lp.x / max(uGrey0Size.x * .5, .001), v = aUV.y;
    float edge = max(0., 1. - u * u);
    float sag = uGrey0ClothData.x * edge * v * v * .1;
    float ripple = sin(v * 8. + u * 3. + uGrey0ClothData.z) * (uGrey0ClothData.y + abs(uGrey0ClothData.w) * .2) * edge * v * .035;
    p.z += sin(u * 6.28318) * abs(uGrey0ClothData.w) * v * .02;
    p.z -= sag + ripple;
    p.x += sin(v * 6. + uGrey0ClothData.z + u * 2.) * uGrey0ClothData.y * edge * v * .018;
  }
  if (uGrey0Crumple > 0.) p = crumple(lp, p);
  vec4 w = uGrey0Model * vec4(p, 1.);
  vW = w.xyz; vN = mat3(uGrey0Model) * n;
  vUV = vec2(aUV.x, 1. - aUV.y);
  vLocal = lp;
  gl_Position = uGrey0VP * w;
}
`;

export const GREY0_FS_CARD = `
precision highp float;
in vec2 vUV, vLocal; in vec3 vN, vW;
uniform sampler2D uGrey0T0, uGrey0T1, uGrey0T2, uGrey0T3;
uniform vec2 uGrey0Size;
uniform float uGrey0Radius, uGrey0Opacity, uGrey0Blur, uGrey0Shade, uGrey0Border, uGrey0Glare, uGrey0GlareP, uGrey0BackMix, uGrey0Bright;
uniform float uGrey0GlassW, uGrey0GlassR, uGrey0GlassD;
uniform float uGrey0Weave, uGrey0FabricSheen;
uniform float uGrey0Squircle, uGrey0StrokeW, uGrey0StrokeA, uGrey0StrokePos, uGrey0Mirror, uGrey0BackHide, uGrey0MediaGlow;
uniform vec3 uGrey0Cam, uGrey0BackCol, uGrey0Tint, uGrey0StrokeCol; uniform float uGrey0TintA, uGrey0Crumple;
out vec4 o;
${GREY0_SHADER_COMMON}
vec3 lay(float lv, vec2 uv){
  if (lv <= 0.) return texture(uGrey0T0, uv).rgb;
  if (lv <= 1.) return mix(texture(uGrey0T0, uv).rgb, texture(uGrey0T1, uv).rgb, lv);
  if (lv <= 2.) return mix(texture(uGrey0T1, uv).rgb, texture(uGrey0T2, uv).rgb, lv - 1.);
  return mix(texture(uGrey0T2, uv).rgb, texture(uGrey0T3, uv).rgb, clamp(lv - 2., 0., 1.));
}
// lay() with the sharp layer's mip picked from the card's own gradients, so jittered glass taps don't blur it
vec3 layG(float lv, vec2 uv, vec2 gx, vec2 gy){ vec3 c0 = textureGrad(uGrey0T0, uv, gx, gy).rgb; return lv <= 0. ? c0 : lv <= 1. ? mix(c0, texture(uGrey0T1, uv).rgb, lv) : lay(lv, uv); }
float sd(vec2 q){ return uGrey0Squircle > .5 ? sdSquircleBox(q, uGrey0Size * .5, uGrey0Radius) : sdRoundBox(q, uGrey0Size * .5, uGrey0Radius); }
void main(){
  if (!gl_FrontFacing && uGrey0BackHide > .5) discard;
  float d = sd(vLocal);
  float dOuter = uGrey0StrokeW > 0. ? (uGrey0StrokePos > 1.5 ? d - uGrey0StrokeW : uGrey0StrokePos > .5 ? d - uGrey0StrokeW * .5 : d) : d;
  float aa = max(fwidth(dOuter), 1e-5);
  float a = 1. - smoothstep(-aa * .8, aa * .8, dOuter);
  if (a <= 0.) discard;
  vec2 uv = uGrey0Mirror > .5 ? vec2(1. - vUV.x, vUV.y) : vUV;
  float lv = uGrey0Blur * 3.;
  vec3 col;
  if (uGrey0GlassW > 0.){
    // the card's edge is a bevelled slab of glass: bending climbs steeply toward the rim, and each tap
    // refracts one wavelength, so colour fans into a smooth spectrum along the edge normal; the centre stays clean
    vec2 hs = uGrey0Size * .5, gx = dFdx(uv), gy = dFdy(uv);
    float bw = uGrey0GlassW * min(hs.x, hs.y);
    float t = clamp(1. + d / bw, 0., 1.);
    float e = aa * 2.;
    vec2 n = normalize(vec2(sd(vLocal + vec2(e, 0.)) - sd(vLocal - vec2(e, 0.)), sd(vLocal + vec2(0., e)) - sd(vLocal - vec2(0., e))) + 1e-6);
    float bev = t * t * (.35 + .65 * t);
    vec2 off = -n * bev * uGrey0GlassR * bw / uGrey0Size; off.y = -off.y;
    vec2 D = off * uGrey0GlassD;
    float dpx = length(D * uGrey0Size) / aa, l2 = lv + t * t * 1.2;
    if (dpx > .5){
      int N = int(clamp(ceil(dpx * .4), 3., 10.)); float fN = float(N), j = ign(gl_FragCoord.xy);
      l2 += min(dpx / fN * .12, 1.);
      vec3 acc = vec3(0.), ws = vec3(0.);
      for (int i = 0; i < 10; i++){ if (i >= N) break; float dd = (float(i) + j) / fN * 2. - 1.; vec3 w = spec(dd); acc += layG(l2, uv + off + D * dd, gx, gy) * w; ws += w; }
      col = max(acc / ws, 0.);
    } else col = layG(l2, uv + off, gx, gy);
    // Fresnel-ish rim: a soft sheen rising toward the edge, brightest on the side facing the light
    col += pow(t, 4.) * (.06 + .2 * smoothstep(-.4, 1., dot(n, vec2(-.53, .85)))) * min(uGrey0GlassR, 1.) + t * t * t * .25 * uGrey0Border;
  } else col = lay(lv, uv);
  if (uGrey0Weave > 0.){
    float fx = vUV.x * 180., fy = vUV.y * 180.;
    float thread = sin(fx * 6.28318 + sin(fy * 1.5708)) * sin(fy * 6.28318 + sin(fx * 1.5708));
    col *= 1. - uGrey0Weave * (.035 + .035 * thread);
    float sheen = pow(max(0., 1. - abs(thread)), 5.) * uGrey0FabricSheen * uGrey0Weave;
    col += sheen * vec3(.22, .21, .18);
  }
  if (!gl_FrontFacing) col = mix(uGrey0BackCol, col * .5, uGrey0BackMix);
  col = mix(col, uGrey0Tint, uGrey0TintA);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uGrey0Cam - vW);
  float f = clamp(dot(N, V), 0., 1.);
  col *= mix(1., .3 + .7 * f, uGrey0Shade);
  if (uGrey0Crumple > 0.){
    // crumpled paper: light each facet from its own screen-space normal, so the creases read
    vec3 Nf = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(Nf, V) < 0.) Nf = -Nf;
    vec3 Ld = normalize(vec3(-.45, .65, .62));
    float lit = .5 + .55 * max(dot(Nf, Ld), 0.) + .22 * pow(max(dot(reflect(-V, Nf), Ld), 0.), 10.);
    col *= mix(1., lit, clamp(uGrey0Crumple * 1.6, 0., 1.));
  }
  col *= uGrey0Bright;
  if (uGrey0MediaGlow > 0.) col += col * uGrey0MediaGlow * .35;
  float gx = (vUV.x + (1. - vUV.y) * .55) - uGrey0GlareP;
  col += uGrey0Glare * (exp(-gx * gx / .006) * .55 + exp(-gx * gx / .08) * .12);
  float rim = 1. - smoothstep(aa * .6, aa * 2.4, -d);
  col = mix(col, vec3(1.), rim * uGrey0Border);
  if (uGrey0StrokeW > 0. && uGrey0StrokeA > 0.) {
    float innerEdge = dOuter + uGrey0StrokeW;
    float strokeMask = smoothstep(-aa, aa, innerEdge);
    col = mix(col, uGrey0StrokeCol, strokeMask * clamp(uGrey0StrokeA, 0., 1.));
  }
  float A = a * uGrey0Opacity;
  o = vec4(col * A, A);
}
`;


