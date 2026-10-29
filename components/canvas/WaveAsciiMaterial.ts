/*
 * The wave is kishimisu's shader from "An introduction to Shader Art Coding"
 *   https://www.youtube.com/watch?v=f4s1h2YETNY
 *   https://www.shadertoy.com/view/mtyGWy
 * as adapted in the pmndrs/examples "shader-hmr" example
 *   https://github.com/pmndrs/examples/tree/main/examples/shader-hmr
 *
 * Changes here: wave() takes the pixel position as a parameter instead of reading
 * gl_FragCoord, and main() draws the result as ASCII characters, with brightness,
 * theme and background uniforms. The wave maths itself is unchanged.
 *
 * pmndrs/examples is distributed under this licence:
 *
 * MIT License
 *
 * Copyright (c) 2024 Poimandres
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { shaderMaterial } from "@react-three/drei";
import { extend, type ThreeElement } from "@react-three/fiber";
import * as THREE from "three";
import { GLYPH_RAMP } from "@/lib/ascii";

const WaveAsciiMaterial = shaderMaterial(
  {
    time: 0,
    resolution: new THREE.Vector2(),
    pointer: new THREE.Vector2(),
    /** Character cell size in device px. */
    cell: new THREE.Vector2(1, 1),
    glyphs: null as THREE.Texture | null,
    glyphCount: GLYPH_RAMP.length,
    /** 1 on the home page, dimmer as a backdrop. */
    brightness: 1,
    /** 0 dark theme, 1 light theme. */
    light: 0,
    /** Page background, sRGB 0–1. */
    bg: new THREE.Vector3(),
  },
  /*glsl*/ `
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  /*glsl*/ `
    uniform float time;
    uniform vec2 resolution;
    uniform vec2 pointer;
    uniform vec2 cell;
    uniform sampler2D glyphs;
    uniform float glyphCount;
    uniform float brightness;
    uniform float light;
    uniform vec3 bg;

    vec3 palette(float t) {
      vec3 a = vec3(0.5, 0.5, 0.5);
      vec3 b = vec3(0.5, 0.5, 0.5);
      vec3 c = vec3(1.0, 1.0, 1.0);
      vec3 d = vec3(0.263, 0.416, 0.557);
      return a + b * cos(6.28318 * (c * t + d));
    }

    vec3 wave(vec2 fragCoord) {
      vec2 uv = (fragCoord * 2.0 - resolution.xy) / resolution.y;
      vec2 uv0 = uv;
      vec3 finalColor = vec3(0.0);
      uv = fract(uv * 1.5) - 0.5;
      uv = sin(uv * 0.5) - pointer;
      float d = length(uv) * exp(-length(uv0));
      vec3 col = palette(length(uv0) + time * 0.4);
      d = sin(d * 8.0 + time) / 8.0;
      d = abs(d);
      d = pow(0.02 / d, 2.0);
      finalColor += col * d;
      return finalColor;
    }

    // ASCII pass: one character per cell, picked and tinted by the wave at the cell's centre.
    void main() {
      vec2 id = floor(gl_FragCoord.xy / cell);
      vec2 f = fract(gl_FragCoord.xy / cell);
      vec3 c = clamp(wave((id + 0.5) * cell), 0.0, 1.0);
      float l = max(c.r, max(c.g, c.b));
      vec3 hue = c / max(l, 1e-3);
      float idx = floor(min(l, 0.999) * glyphCount);
      float glyph = texture2D(glyphs, vec2((idx + f.x) / glyphCount, f.y)).r;
      // Dark theme lifts the hue toward white; light theme darkens it to read on paper.
      vec3 tint = mix(mix(hue, vec3(1.0), 0.2), hue * 0.55, light);
      gl_FragColor = vec4(mix(bg, tint, glyph * (0.35 + 0.65 * l) * brightness), 1.0);
    }`,
);

extend({ WaveAsciiMaterial });

declare module "@react-three/fiber" {
  interface ThreeElements {
    waveAsciiMaterial: ThreeElement<typeof WaveAsciiMaterial>;
  }
}

export { WaveAsciiMaterial };
