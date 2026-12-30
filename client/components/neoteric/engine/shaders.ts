export const VERTEX = `#version 300 es
layout(location = 0) in vec2 at;
void main() { gl_Position = vec4(at, 0.0, 1.0); }`

/** One level of the blurred backdrop from the level above it: 13 taps (Jimenez, 2014). */
export const DOWNSAMPLE = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform vec2 uSize;
out vec4 color;
vec3 tap(vec2 uv, float x, float y) { return texture(uSource, uv + uTexel * vec2(x, y)).rgb; }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = tap(uv, 0.0, 0.0) * 0.125;
  c += (tap(uv, -2.0, 2.0) + tap(uv, 2.0, 2.0) + tap(uv, -2.0, -2.0) + tap(uv, 2.0, -2.0)) * 0.03125;
  c += (tap(uv, 0.0, 2.0) + tap(uv, -2.0, 0.0) + tap(uv, 2.0, 0.0) + tap(uv, 0.0, -2.0)) * 0.0625;
  c += (tap(uv, -1.0, 1.0) + tap(uv, 1.0, 1.0) + tap(uv, -1.0, -1.0) + tap(uv, 1.0, -1.0)) * 0.125;
  color = vec4(c, 1.0);
}`

export const GLASS = `#version 300 es
precision highp float;
uniform sampler2D uBackdrop;
uniform vec2 uScene;      // size of the scene
uniform float uTexScale;  // backdrop pixels per CSS px
uniform float uMaxLod;
uniform vec4 uPane;       // position in the scene, size
uniform vec2 uCanvas;     // the pane in device px
uniform vec2 uOrigin;     // its lower left corner in the canvas it is drawn in
uniform bool uRead;       // the picture is read as bytes: rows from the top, colour not multiplied by alpha
uniform float uRadius;
uniform vec3 uRim;        // depth, width as a share of the short side, widest
uniform float uFrost;
uniform vec3 uGrade;      // saturation, brightness, contrast
uniform vec4 uTint;
uniform vec4 uScrim;
uniform vec4 uLens;       // position in the pane, size (no width: no lens)
uniform float uLensRadius;
uniform float uLensTint;
uniform float uLensScrim;
uniform float uLensOpacity;
uniform vec2 uLight;      // direction the light comes from
uniform float uGleam;     // strength of the light on the rim
uniform float uZoom;
uniform float uDispersion;
uniform float uGloss;     // 0 a flat pane, 1 a polished dome
uniform float uOpacity;
out vec4 color;

const float IOR = 1.5;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float EDGE_FROST = 0.12;                       // frost left at the very edge, so the bend is seen

vec3 sat(vec3 c) { return clamp(c, 0.0, 1.0); }
float sat(float x) { return clamp(x, 0.0, 1.0); }

// Rounded box: distance (negative inside) and the direction outwards.
float shape(vec2 p, vec2 h, float r, out vec2 n) {
  vec2 q = abs(p) - (h - r);
  vec2 side = vec2(p.x >= 0.0 ? 1.0 : -1.0, p.y >= 0.0 ? 1.0 : -1.0);
  if (q.x > 0.0 && q.y > 0.0) {
    float l = length(q);
    n = q / l * side;
    return l - r;
  }
  n = q.x > q.y ? vec2(side.x, 0.0) : vec2(0.0, side.y);
  return max(q.x, q.y) - r;
}

// The rim's profile: upright at the edge (0), flat on top (1).
float profile(float t) {
  float q = t * (4.0 - t * (6.0 - t * (4.0 - t)));
  return pow(max(q, 0.0), 0.25);
}

// How far a ray is carried sideways through the rim (Snell's law).
float rimShift(float t, float width, float thickness) {
  if (t >= 1.0) return 0.0;
  float a = max(t, 0.001);
  float b = min(a + 0.001, 1.0);
  float slope = (profile(b) - profile(a)) / 0.001 * thickness / width;
  float incidence = atan(slope);
  return thickness * tan(incidence - asin(sin(incidence) / IOR));
}

// The depth comes from the true outline and the direction from a rounder one: the band hugs the
// corner, and the bend turns through it without a seam.
vec2 bend(vec2 p, vec2 h, float r, float width, float thickness, out vec2 n, out float depth) {
  vec2 unused;
  float round_ = min(max(r, width), min(h.x, h.y));
  shape(p, h, round_, n);
  depth = -shape(p, h, r, unused);
  return -n * rimShift(sat(depth / width), width, thickness);
}

// The sharp backdrop, softened only where the bend squeezes it.
vec3 clear(vec2 uv, vec2 gx, vec2 gy) { return textureGrad(uBackdrop, uv, gx / uScene, gy / uScene).rgb; }

float frostLod(float sigma) { return min(log2(max(1.0, 1.03 * sigma * uTexScale)), uMaxLod); }

vec3 spline(vec2 uv, float level) {
  vec2 size = vec2(textureSize(uBackdrop, int(level)));
  vec2 q = uv * size - 0.5;
  vec2 f = fract(q);
  q -= f;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (q - 0.5 + w1 / g0) / size;
  vec2 b = (q + 1.5 + w3 / g1) / size;
  return (textureLod(uBackdrop, a, level).rgb * g0.x + textureLod(uBackdrop, vec2(b.x, a.y), level).rgb * g1.x) * g0.y
       + (textureLod(uBackdrop, vec2(a.x, b.y), level).rgb * g0.x + textureLod(uBackdrop, b, level).rgb * g1.x) * g1.y;
}

vec3 frosted(vec2 uv, float lod) {
  float low = floor(lod);
  return mix(spline(uv, low), spline(uv, min(low + 1.0, uMaxLod)), lod - low);
}

vec3 graded(vec3 c) {
  c = sat(mix(vec3(dot(c, LUMA)), c, uGrade.x));
  return sat(c * uGrade.y * uGrade.z + 0.5 * (1.0 - uGrade.z));
}

void lens(inout vec3 c, vec2 pos, float s) {
  vec2 h = uLens.zw * 0.5;
  vec2 p = pos - uLens.xy - h;
  float hmin = min(h.x, h.y);
  float r = min(uLensRadius, hmin);
  float width = max(1.0, min(10.0, 2.0 * hmin * 0.45));
  vec2 n, m;

  float under = shape(p - vec2(0.0, 1.5), h, r, m);
  float cover = sat(-shape(p, h, r, m) * s + 0.5);
  c *= 1.0 - 0.22 * uLensOpacity / (1.0 + exp(clamp(1.702 * under / 4.0, -30.0, 30.0))) * (1.0 - cover);
  if (cover <= 0.0) return;

  float depth;
  vec2 v = bend(p, h, r, width, width * 0.9, n, depth) - p * (1.0 - 1.0 / 1.04);
  vec3 l = frosted((uPane.xy + pos + v) / uScene, frostLod(4.0));
  l = sat(graded(l) * 1.08);
  l = mix(l, uScrim.rgb, uLensScrim);
  l = mix(l, vec3(1.0), uLensTint);

  float facing = dot(n, uLight);
  float lit = pow(max(0.0, facing), 1.6);
  float back = pow(max(0.0, -facing), 1.6);
  float d = depth * s;
  float line = max(0.9 * s, 1.0);
  float e = (d - 0.8 * line) / line;
  float glow = exp(-d / (0.5 * width * s)) * 0.2 * lit;
  l = mix(l, vec3(1.0), min(1.0, (exp(-e * e) * (0.25 + 0.75 * lit) + glow) * 0.6));
  float z = (d - 2.4 * line) / (1.2 * line);
  l = mix(l, vec3(0.0), exp(-z * z) * back * 0.2);
  c = mix(c, l, cover * uLensOpacity);
}

void main() {
  float s = uCanvas.x / uPane.z;                     // device px per CSS px
  vec2 frag = gl_FragCoord.xy - uOrigin;
  if (!uRead) frag.y = uCanvas.y - frag.y;
  vec2 pos = frag / s;
  vec2 h = uPane.zw * 0.5;
  vec2 p = pos - h;
  float r = min(uRadius, min(h.x, h.y));
  float width = max(4.0, min(uRim.z, 2.0 * min(h.x, h.y) * uRim.y));
  float thickness = width * uRim.x;

  vec2 n, m;
  float depth, unused;
  vec2 v = bend(p, h, r, width, thickness, n, depth);
  float cover = sat(depth * s + 0.5);
  if (cover <= 0.0) { color = vec4(0.0); return; }
  float t = sat(depth / width);
  v -= p * (1.0 - 1.0 / uZoom);
  vec2 uv = (uPane.xy + pos + v) / uScene;
  vec2 split = v * uDispersion / uScene;
  float grain = fract(52.9829189 * fract(dot(floor(frag), vec2(0.06711056, 0.00583715))));

  // Little frost at the edge, all of it past the rim.
  float lod = frostLod(uFrost) * mix(EDGE_FROST, 1.0, smoothstep(0.0, 1.0, t));
  float soft = sat(lod * 2.0);
  vec3 c = vec3(0.0);
  if (soft > 0.0) {
    vec3 f = frosted(uv, lod);
    if (uDispersion > 0.0) f = vec3(frosted(uv + split, lod).r, f.g, frosted(uv - split, lod).b);
    c += f * soft;
  }
  if (soft < 1.0) {
    float px = 1.0 / s;
    vec2 still = v + p * (1.0 - 1.0 / uZoom);
    vec2 gx = vec2(px / uZoom, 0.0) + bend(p + vec2(px, 0.0), h, r, width, thickness, m, unused) - still;
    vec2 gy = vec2(0.0, px / uZoom) + bend(p + vec2(0.0, px), h, r, width, thickness, m, unused) - still;
    float most = max(length(gx), length(gy)) * uTexScale;
    float limit = 48.0 / max(48.0, most);
    gx *= limit;
    gy *= limit;
    vec3 f;
    if (uDispersion > 0.0) {
      // The whole spectrum, not three copies: each step bends a little more than the last.
      vec3 sum = vec3(0.0);
      f = vec3(0.0);
      for (int k = 0; k < 10; k++) {
        float at = (float(k) + grain) / 5.0 - 1.0;
        vec3 share = max(vec3(0.0), 1.0 - abs(at - vec3(0.7, 0.0, -0.7)) / 0.8);
        f += clear(uv + split * at, gx, gy) * share;
        sum += share;
      }
      f /= sum;
    } else f = clear(uv, gx, gy);
    c += f * (1.0 - soft);
  }

  c = mix(graded(c), uTint.rgb, uTint.a);
  c = mix(c, uScrim.rgb, uScrim.a);

  // The light on the rim, and a faint dark line inside it.
  float facing = dot(n, uLight);
  float lit = pow(max(0.0, facing), 1.6);
  float back = pow(max(0.0, -facing), 2.2) * 0.55;
  float d = depth * s;
  float line = max(0.3 * s, 1.0);
  float hair = exp(-(d / line) * (d / line)) * (0.22 + 0.78 * (lit + back));
  float glow = exp(-max(d, 0.0) / (0.55 * width * s)) * 0.22 * (lit + 0.6 * back);
  float z = (d - 1.6 * line) / (0.9 * line);
  c = mix(c, vec3(1.0), min(1.0, (hair + glow) * 0.25 * uGleam));
  c = mix(c, vec3(0.0), exp(-z * z) * 0.03 * (1.0 - lit));

  if (uGloss > 0.0) {
    // Denser towards the edge, lit on the near side, glowing on the far one where the light comes out.
    float slope = pow(1.0 - t, 1.6);
    c *= 1.0 - 0.42 * uGloss * pow(1.0 - t, 2.6) * (1.0 - lit * 0.6);
    vec3 up = normalize(vec3(n * slope * 1.5, 1.0));
    vec3 to = normalize(vec3(uLight * 0.95, 0.8));
    float shine = pow(max(dot(up, normalize(to + vec3(0.0, 0.0, 1.0))), 0.0), 190.0);
    float bounce = pow(max(-facing, 0.0), 3.0) * exp(-pow((t - 0.16) / 0.13, 2.0));
    c += uGloss * (vec3(0.95) * shine + (0.25 + c) * bounce * 0.42) * min(uGleam, 1.8);
  }

  if (uLens.z > 0.0 && uLensOpacity > 0.0) lens(c, pos, s);

  // Half a step of noise, so that dark gradients do not band.
  c = sat(c + (grain - 0.5) / 255.0);
  color = uRead ? vec4(c, cover) : vec4(c, 1.0) * cover * uOpacity;
}`
