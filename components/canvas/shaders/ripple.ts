/* Water height field: a damped wave equation on a ping-pong texture.
   r = current height, g = previous height. */

export const MAX_DROPS = 4;

export const rippleFrag = /* glsl */ `
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uDamping;
// Pointer stroke from A to B this frame, in uv.
uniform vec2 uPointerA;
uniform vec2 uPointerB;
uniform float uPointerStrength;
uniform float uPointerRadius;
// Click drops: xy = uv, z = strength, w = radius.
uniform vec4 uDrops[${MAX_DROPS}];
varying vec2 vUv;

float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  vec4 s = texture2D(uState, vUv);
  float l = texture2D(uState, vUv - vec2(uTexel.x, 0.0)).r;
  float r = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).r;
  float d = texture2D(uState, vUv - vec2(0.0, uTexel.y)).r;
  float u = texture2D(uState, vUv + vec2(0.0, uTexel.y)).r;
  float next = (l + r + u + d) * 0.5 - s.g;
  next *= uDamping;

  vec2 asp = vec2(uAspect, 1.0);
  vec2 p = vUv * asp;
  float pd = segDist(p, uPointerA * asp, uPointerB * asp);
  next += uPointerStrength * exp(-(pd * pd) / (uPointerRadius * uPointerRadius));

  for (int i = 0; i < ${MAX_DROPS}; i++) {
    vec4 drop = uDrops[i];
    if (drop.z == 0.0) continue;
    vec2 dd = p - drop.xy * asp;
    next += drop.z * exp(-dot(dd, dd) / (drop.w * drop.w));
  }

  gl_FragColor = vec4(next, s.r, 0.0, 1.0);
}
`;
