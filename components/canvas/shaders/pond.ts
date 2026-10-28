/* The pond before it is painted: water, reflected sky and willows,
   lily pads, blooms, glints. The painterly pass turns this into brushwork. */

import { noise } from "./common";

export const MAX_PADS = 16;
export const MAX_BLOOMS = 12;

export const pondFrag = /* glsl */ `
uniform float uTime;
uniform float uAspect;
uniform sampler2D uSim;
uniform vec2 uSimTexel;

uniform vec3 uSky;
uniform vec3 uWater;
uniform vec3 uHighlight;
uniform vec3 uShadow;
uniform vec3 uLily;
uniform vec3 uBloom;
uniform vec3 uPaper;
uniform vec2 uSunDir;

uniform vec2 uPointer;
uniform float uPointerGlow;
// Text area to keep calm: xy = centre uv, zw = half size uv. z = 0 disables.
uniform vec4 uCalm;

// Pads: xy = centre (aspect space), z = radius, w = rotation.
uniform vec4 uPads[${MAX_PADS}];
// Blooms: xy = centre (aspect space), z = scale 0..1, w = seed.
uniform vec4 uBlooms[${MAX_BLOOMS}];

varying vec2 vUv;

${noise}

float height(vec2 uv) { return texture2D(uSim, uv).r; }

vec2 slope(vec2 uv) {
  vec2 e = uSimTexel;
  return vec2(height(uv + vec2(e.x, 0.0)) - height(uv - vec2(e.x, 0.0)),
              height(uv + vec2(0.0, e.y)) - height(uv - vec2(0.0, e.y)));
}

vec2 rot(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

void main() {
  vec2 asp = vec2(uAspect, 1.0);
  vec2 p = vUv * asp;
  float t = uTime;
  vec2 sun = normalize(uSunDir);

  // Ripples bend everything reflected in the water.
  vec2 sl = slope(vUv);
  vec2 warp = -sl * 0.45;
  vec2 q = p + warp + 0.05 * vec2(fbm(p * 1.5 + t * 0.03), fbm(p * 1.5 - t * 0.025 + 7.3));

  // Deep water, lighter toward the far bank (top of the screen).
  float far = smoothstep(0.0, 1.0, vUv.y);
  vec3 col = mix(uShadow, uWater, 0.45 + 0.4 * fbm(q * 2.2) + 0.2 * far);

  // Reflected sky and drifting clouds.
  float clouds = fbm(vec2(q.x * 1.1, q.y * 2.6) + vec2(t * 0.012, 0.0));
  col = mix(col, uSky, smoothstep(0.38, 0.78, clouds) * (0.3 + 0.55 * far));

  // Reflected willow fronds hanging from the top edge.
  float fx = q.x * 9.0 + 2.2 * fbm(vec2(q.x * 2.5, q.y * 0.7 + t * 0.015));
  float strands = smoothstep(0.5, 0.85, fbm(vec2(fx, q.y * 0.5 + t * 0.01)));
  float hang = smoothstep(0.42, 0.98, vUv.y + 0.3 * (fbm(vec2(q.x * 1.8, 3.1)) - 0.5));
  vec3 willow = mix(uShadow, uLily, 0.45);
  col = mix(col, willow, strands * hang * 0.8);

  // Broken-colour shimmer: short horizontal dabs of light, brighter facing the sun.
  float facing = 0.5 + 0.5 * dot(sun, normalize(vUv - 0.5 + 1e-4));
  float dabs = fbm(vec2(q.x * 7.0, q.y * 30.0) + vec2(t * 0.06, 0.0));
  col = mix(col, uHighlight, smoothstep(0.6, 0.78, dabs) * (0.2 + 0.4 * facing));

  // Ripple glints and troughs.
  float lit = dot(sl, sun) * 25.0;
  col = mix(col, uHighlight, clamp(lit, 0.0, 1.0) * 0.45);
  col = mix(col, uShadow, clamp(-lit, 0.0, 1.0) * 0.3);

  // Lily pads, bobbing on the ripples.
  for (int i = 0; i < ${MAX_PADS}; i++) {
    vec4 pad = uPads[i];
    if (pad.z == 0.0) continue;
    vec2 c = pad.xy + slope(pad.xy / asp) * 0.6;
    vec2 d = p + warp * 0.15 - c;
    float dist = length(d);
    if (dist > pad.z * 1.4) continue;

    // Soft shadow on the water, cast away from the light.
    float sh = 1.0 - smoothstep(pad.z * 0.95, pad.z * 1.25, length(d + sun * pad.z * 0.18));
    col = mix(col, uShadow, sh * 0.35);

    vec2 ld = rot(d, pad.w);
    float ang = atan(ld.y, ld.x);
    float edge = pad.z * (1.0 + 0.05 * sin(ang * 5.0 + pad.w * 3.0));
    float body = 1.0 - smoothstep(edge - 0.003, edge, dist);
    body *= smoothstep(0.05, 0.16, abs(ang)); // the notch

    float shade = 0.5 + 0.5 * dot(normalize(d + 1e-4), sun) * (dist / pad.z);
    vec3 pc = mix(uLily * 0.7, uLily * 1.2 + uHighlight * 0.08, shade);
    pc = mix(pc, uShadow, 0.2 * smoothstep(0.55, 0.8, fbm(ld * 45.0)));
    pc = mix(pc, uHighlight, 0.25 * smoothstep(0.75, 0.95, dist / pad.z) * max(dot(normalize(d + 1e-4), sun), 0.0));
    col = mix(col, pc, body);
  }

  // Blooms dropped by clicks: a pad, two rings of petals, a golden heart.
  for (int i = 0; i < ${MAX_BLOOMS}; i++) {
    vec4 b = uBlooms[i];
    if (b.z <= 0.0) continue;
    vec2 d = p - b.xy - slope(b.xy / asp) * 0.4;
    float R = 0.03 * b.z;
    float dist = length(d);
    if (dist > R * 2.0) continue;
    float rr = dist / R;
    float ang = atan(d.y, d.x) + b.w * 6.2831;

    float padMask = (1.0 - smoothstep(1.6, 1.68, rr)) * smoothstep(0.1, 0.22, abs(atan(d.y, d.x) - b.w * 3.0 + 1.0));
    col = mix(col, mix(uLily * 0.8, uLily * 1.1, 0.5 + 0.5 * dot(normalize(d + 1e-4), sun)), padMask * b.z);

    float outer = 1.0 - smoothstep(0.62 + 0.38 * abs(cos(ang * 4.0)) - 0.08, 0.62 + 0.38 * abs(cos(ang * 4.0)), rr);
    float inner = 1.0 - smoothstep(0.42 + 0.26 * abs(cos(ang * 4.0 + 0.785)) - 0.07, 0.42 + 0.26 * abs(cos(ang * 4.0 + 0.785)), rr);
    col = mix(col, uBloom * 0.82, outer * b.z);
    col = mix(col, mix(uBloom, vec3(1.0), 0.45), inner * b.z);
    col = mix(col, vec3(0.98, 0.8, 0.32), (1.0 - smoothstep(0.1, 0.17, rr)) * b.z);
  }

  // The cursor is a soft light on the water.
  vec2 pd = (vUv - uPointer) * asp;
  col = mix(col, uHighlight, 0.22 * uPointerGlow * exp(-dot(pd, pd) / 0.012));

  // Keep the text area calm: wash it toward the paper colour with a brushy edge.
  if (uCalm.z > 0.0) {
    vec2 cd = abs(vUv - uCalm.xy) / uCalm.zw;
    float box = length(max(cd - 0.55, 0.0)) + min(max(cd.x, cd.y) - 0.55, 0.0);
    float ragged = box + 0.35 * (fbm(vec2(vUv.x * 9.0, vUv.y * 4.0)) - 0.5);
    float calm = 1.0 - smoothstep(0.15, 0.75, ragged);
    col = mix(col, uPaper, calm * 0.88);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;
