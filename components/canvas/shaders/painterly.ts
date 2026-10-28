/* Painterly passes.
   1. Structure tensor: which way the image's edges run at each pixel.
   2. Anisotropic Kuwahara (Kyprianidis et al., polynomial-weighted sectors):
      averages colour inside an ellipse aligned to those edges, picking the
      calmest sector, so flat areas become strokes that follow the forms.
      Then canvas grain, hue jitter and a vignette. */

import { noise } from "./common";

export const tensorFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
varying vec2 vUv;

vec3 px(float x, float y) { return texture2D(uSrc, vUv + vec2(x, y) * uTexel).rgb; }

void main() {
  vec3 sx = (-px(-1.0, -1.0) - 2.0 * px(-1.0, 0.0) - px(-1.0, 1.0)
             + px(1.0, -1.0) + 2.0 * px(1.0, 0.0) + px(1.0, 1.0)) / 4.0;
  vec3 sy = (-px(-1.0, -1.0) - 2.0 * px(0.0, -1.0) - px(1.0, -1.0)
             + px(-1.0, 1.0) + 2.0 * px(0.0, 1.0) + px(1.0, 1.0)) / 4.0;
  gl_FragColor = vec4(dot(sx, sx), dot(sy, sy), dot(sx, sy), 1.0);
}
`;

export const kuwaharaFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uTensor;
uniform vec2 uTexel;
uniform vec2 uTensorTexel;
uniform vec2 uResolution;
uniform float uRadius;    // brush size in buffer pixels
uniform float uTime;
uniform vec3 uShadow;
varying vec2 vUv;

${noise}

const float HARDNESS = 8.0;
const float SHARPNESS = 8.0;
const float ALPHA = 1.0;
const float ZERO_CROSS = 0.58;

vec3 smoothTensor() {
  vec2 e = uTensorTexel * 1.5;
  return (texture2D(uTensor, vUv).rgb * 2.0
        + texture2D(uTensor, vUv + vec2(e.x, 0.0)).rgb
        + texture2D(uTensor, vUv - vec2(e.x, 0.0)).rgb
        + texture2D(uTensor, vUv + vec2(0.0, e.y)).rgb
        + texture2D(uTensor, vUv - vec2(0.0, e.y)).rgb) / 6.0;
}

void main() {
  vec3 g = smoothTensor(); // E, G, F
  float disc = sqrt(max(g.y * g.y - 2.0 * g.x * g.y + g.x * g.x + 4.0 * g.z * g.z, 0.0));
  float l1 = 0.5 * (g.y + g.x + disc);
  float l2 = 0.5 * (g.y + g.x - disc);
  vec2 v = vec2(l1 - g.x, -g.z);
  vec2 dir = length(v) > 0.0 ? normalize(v) : vec2(0.0, 1.0);
  float phi = -atan(dir.y, dir.x);
  float A = (l1 + l2 > 0.0) ? (l1 - l2) / (l1 + l2) : 0.0;

  float radius = max(uRadius, 1.0);
  float a = radius * clamp((ALPHA + A) / ALPHA, 0.1, 2.0);
  float b = radius * clamp(ALPHA / (ALPHA + A), 0.1, 2.0);
  float cp = cos(phi), sp = sin(phi);
  mat2 R = mat2(cp, sp, -sp, cp); // column-major: rows (cp, -sp), (sp, cp)
  mat2 SR = mat2(0.5 / a, 0.0, 0.0, 0.5 / b) * R;
  int maxX = int(sqrt(a * a * cp * cp + b * b * sp * sp));
  int maxY = int(sqrt(a * a * sp * sp + b * b * cp * cp));

  float zeta = 2.0 / radius;
  float sinZ = sin(ZERO_CROSS);
  float eta = (zeta + cos(ZERO_CROSS)) / (sinZ * sinZ);

  vec4 m[8];
  vec3 s[8];
  for (int k = 0; k < 8; k++) { m[k] = vec4(0.0); s[k] = vec3(0.0); }

  for (int y = -maxY; y <= maxY; y++) {
    for (int x = -maxX; x <= maxX; x++) {
      vec2 o = SR * vec2(float(x), float(y));
      if (dot(o, o) > 0.25) continue;
      vec3 c = clamp(texture2D(uSrc, vUv + vec2(float(x), float(y)) * uTexel).rgb, 0.0, 1.0);

      float w[8];
      float sum = 0.0;
      float vxx = zeta - eta * o.x * o.x;
      float vyy = zeta - eta * o.y * o.y;
      float z;
      z = max(0.0, o.y + vxx);  w[0] = z * z; sum += w[0];
      z = max(0.0, -o.x + vyy); w[2] = z * z; sum += w[2];
      z = max(0.0, -o.y + vxx); w[4] = z * z; sum += w[4];
      z = max(0.0, o.x + vyy);  w[6] = z * z; sum += w[6];
      vec2 o2 = 0.70710678 * vec2(o.x - o.y, o.x + o.y);
      vxx = zeta - eta * o2.x * o2.x;
      vyy = zeta - eta * o2.y * o2.y;
      z = max(0.0, o2.y + vxx);  w[1] = z * z; sum += w[1];
      z = max(0.0, -o2.x + vyy); w[3] = z * z; sum += w[3];
      z = max(0.0, -o2.y + vxx); w[5] = z * z; sum += w[5];
      z = max(0.0, o2.x + vyy);  w[7] = z * z; sum += w[7];

      float gw = exp(-3.125 * dot(o, o)) / max(sum, 1e-6);
      for (int k = 0; k < 8; k++) {
        float wk = w[k] * gw;
        m[k] += vec4(c * wk, wk);
        s[k] += c * c * wk;
      }
    }
  }

  vec4 outc = vec4(0.0);
  for (int k = 0; k < 8; k++) {
    if (m[k].w <= 0.0) continue;
    vec3 mean = m[k].rgb / m[k].w;
    vec3 var = abs(s[k] / m[k].w - mean * mean);
    float sigma2 = var.r + var.g + var.b;
    float wk = 1.0 / (1.0 + pow(HARDNESS * 1000.0 * sigma2, 0.5 * SHARPNESS));
    outc += vec4(mean * wk, wk);
  }
  vec3 col = outc.w > 0.0 ? outc.rgb / outc.w : texture2D(uSrc, vUv).rgb;

  // Pigment variation: patches slightly warmer/cooler and lighter/darker.
  vec2 frag = vUv * uResolution;
  float patchN = fbm(frag / 90.0) - 0.5;
  col *= 1.0 + 0.07 * patchN;
  col.rb += vec2(0.025, -0.025) * (fbm(frag / 140.0 + 5.0) - 0.5);

  // Canvas weave and grain, fixed to the screen like a real surface.
  float weave = sin(frag.x * 1.9) * sin(frag.y * 1.9);
  float grain = hash12(floor(frag)) - 0.5;
  col += 0.012 * weave + 0.025 * grain;

  // Vignette into the shadow colour.
  float vig = smoothstep(0.55, 1.15, length((vUv - 0.5) * vec2(1.15, 1.0)) * 1.4);
  col = mix(col, uShadow, vig * 0.35);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
