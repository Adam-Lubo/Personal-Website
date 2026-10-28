// The pond's render pipeline, independent of React:
//   ripple sim (¼ res, ping-pong) → pond composite → structure tensor (½ res)
//   → anisotropic Kuwahara + grain → screen.

import * as THREE from "three";
import type { Palette } from "@/lib/light";
import type { Rect } from "@/lib/store";
import { PondState } from "./pond-state";
import { fullscreenVert } from "./shaders/common";
import { kuwaharaFrag, tensorFrag } from "./shaders/painterly";
import { MAX_BLOOMS, MAX_PADS, pondFrag } from "./shaders/pond";
import { MAX_DROPS, rippleFrag } from "./shaders/ripple";

/** Brush size in CSS pixels. */
export const STROKE_SIZE = 6;
const SIM_SCALE = 0.25;
const PALETTE_EASE_SECONDS = 2;

type ColourKey = "sky" | "water" | "highlight" | "shadow" | "lily" | "bloom" | "paper";
const COLOUR_UNIFORMS: [ColourKey, string][] = [
  ["sky", "uSky"], ["water", "uWater"], ["highlight", "uHighlight"], ["shadow", "uShadow"],
  ["lily", "uLily"], ["bloom", "uBloom"], ["paper", "uPaper"],
];

function target(w: number, h: number, type: THREE.TextureDataType) {
  return new THREE.WebGLRenderTarget(w, h, {
    type,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
}

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    vertexShader: fullscreenVert,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
}

export interface FrameInput {
  time: number;
  dt: number;
  palette: Palette;
  calmRect: Rect | null;
  /** Ease the palette over ~2s, or jump straight to it. */
  easePalette: boolean;
  /** Advance the water and drift; false freezes the pond (reduced motion). */
  animate: boolean;
}

export class PondPipeline {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private simA = target(1, 1, THREE.HalfFloatType);
  private simB = target(1, 1, THREE.HalfFloatType);
  private sceneRT = target(1, 1, THREE.UnsignedByteType);
  private tensorRT = target(1, 1, THREE.HalfFloatType);
  private state = new PondState();
  private width = 1;
  private height = 1;
  private cssWidth = 1;
  private cssHeight = 1;
  private paletteReady = false;

  // Pointer, in uv (0..1, y up).
  private pointer = new THREE.Vector2(0.5, 0.5);
  private lastPointer = new THREE.Vector2(0.5, 0.5);
  private pointerInside = false;
  private glow = 0;
  private drops: THREE.Vector4[] = [];

  private ripple = pass(rippleFrag, {
    uState: { value: null },
    uTexel: { value: new THREE.Vector2() },
    uAspect: { value: 1 },
    uDamping: { value: 0.975 },
    uPointerA: { value: new THREE.Vector2() },
    uPointerB: { value: new THREE.Vector2() },
    uPointerStrength: { value: 0 },
    uPointerRadius: { value: 0.018 },
    uDrops: { value: Array.from({ length: MAX_DROPS }, () => new THREE.Vector4()) },
  });

  private pond = pass(pondFrag, {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uSim: { value: null },
    uSimTexel: { value: new THREE.Vector2() },
    uSky: { value: new THREE.Color() },
    uWater: { value: new THREE.Color() },
    uHighlight: { value: new THREE.Color() },
    uShadow: { value: new THREE.Color() },
    uLily: { value: new THREE.Color() },
    uBloom: { value: new THREE.Color() },
    uPaper: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector2(0, 1) },
    uPointer: { value: new THREE.Vector2() },
    uPointerGlow: { value: 0 },
    uCalm: { value: new THREE.Vector4() },
    uPads: { value: Array.from({ length: MAX_PADS }, () => new THREE.Vector4()) },
    uBlooms: { value: Array.from({ length: MAX_BLOOMS }, () => new THREE.Vector4()) },
  });

  private tensor = pass(tensorFrag, {
    uSrc: { value: null },
    uTexel: { value: new THREE.Vector2() },
  });

  private kuwahara = pass(kuwaharaFrag, {
    uSrc: { value: null },
    uTensor: { value: null },
    uTexel: { value: new THREE.Vector2() },
    uTensorTexel: { value: new THREE.Vector2() },
    uResolution: { value: new THREE.Vector2() },
    uRadius: { value: STROKE_SIZE },
    uTime: { value: 0 },
    uShadow: { value: new THREE.Color() },
  });

  constructor() {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pond);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  resize(cssWidth: number, cssHeight: number, dpr: number) {
    this.cssWidth = cssWidth;
    this.cssHeight = cssHeight;
    this.width = Math.max(1, Math.round(cssWidth * dpr));
    this.height = Math.max(1, Math.round(cssHeight * dpr));
    const sw = Math.max(1, Math.round(this.width * SIM_SCALE));
    const sh = Math.max(1, Math.round(this.height * SIM_SCALE));
    this.simA.setSize(sw, sh);
    this.simB.setSize(sw, sh);
    this.sceneRT.setSize(this.width, this.height);
    this.tensorRT.setSize(Math.ceil(this.width / 2), Math.ceil(this.height / 2));

    const aspect = cssWidth / Math.max(cssHeight, 1);
    this.state.setAspect(aspect);
    this.ripple.uniforms.uTexel.value.set(1 / sw, 1 / sh);
    this.ripple.uniforms.uAspect.value = aspect;
    this.pond.uniforms.uAspect.value = aspect;
    this.pond.uniforms.uSimTexel.value.set(1 / sw, 1 / sh);
    this.tensor.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
    this.kuwahara.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
    this.kuwahara.uniforms.uTensorTexel.value.set(2 / this.width, 2 / this.height);
    this.kuwahara.uniforms.uResolution.value.set(this.width, this.height);
    this.kuwahara.uniforms.uRadius.value = STROKE_SIZE * dpr;
  }

  /** Pointer position in CSS pixels from the top-left of the viewport. */
  pointerMove(x: number, y: number) {
    this.pointer.set(x / this.cssWidth, 1 - y / this.cssHeight);
    if (!this.pointerInside) this.lastPointer.copy(this.pointer);
    this.pointerInside = true;
  }

  pointerLeave() {
    this.pointerInside = false;
  }

  /** A click: a big ripple and a new bloom. */
  drop(x: number, y: number, now: number) {
    const u = x / this.cssWidth;
    const v = 1 - y / this.cssHeight;
    this.drops.push(new THREE.Vector4(u, v, 0.4, 0.022));
    const aspect = this.cssWidth / this.cssHeight;
    this.state.addBloom(u * aspect, v, now);
  }

  render(gl: THREE.WebGLRenderer, input: FrameInput) {
    const { time, dt } = input;
    this.applyPalette(input.palette, input.easePalette ? dt : Infinity);
    this.applyCalm(input.calmRect);

    if (input.animate) {
      this.state.update(dt, time);
      this.simulate(gl);
    }

    const pu = this.pond.uniforms;
    pu.uTime.value = input.animate ? time : 0;
    pu.uSim.value = this.simA.texture;
    this.glow += ((this.pointerInside ? 1 : 0) - this.glow) * Math.min(dt * 3, 1);
    pu.uPointer.value.copy(this.pointer);
    pu.uPointerGlow.value = this.glow;
    pu.uPads.value.forEach((v: THREE.Vector4, i: number) => v.fromArray(this.state.padData, i * 4));
    pu.uBlooms.value.forEach((v: THREE.Vector4, i: number) => v.fromArray(this.state.bloomData, i * 4));
    this.draw(gl, this.pond, this.sceneRT);

    this.tensor.uniforms.uSrc.value = this.sceneRT.texture;
    this.draw(gl, this.tensor, this.tensorRT);

    const ku = this.kuwahara.uniforms;
    ku.uSrc.value = this.sceneRT.texture;
    ku.uTensor.value = this.tensorRT.texture;
    ku.uTime.value = time;
    this.draw(gl, this.kuwahara, null);
  }

  private simulate(gl: THREE.WebGLRenderer) {
    const ru = this.ripple.uniforms;
    const moved = this.pointerInside ? this.pointer.distanceTo(this.lastPointer) : 0;
    ru.uPointerA.value.copy(this.lastPointer);
    ru.uPointerB.value.copy(this.pointer);
    ru.uPointerStrength.value = Math.min(moved * 3, 0.1);
    this.lastPointer.copy(this.pointer);

    const drops = this.drops.splice(0, MAX_DROPS);
    ru.uDrops.value.forEach((v: THREE.Vector4, i: number) =>
      drops[i] ? v.copy(drops[i]) : v.set(0, 0, 0, 0),
    );

    ru.uState.value = this.simA.texture;
    this.draw(gl, this.ripple, this.simB);
    [this.simA, this.simB] = [this.simB, this.simA];
  }

  private applyPalette(p: Palette, dt: number) {
    const k = this.paletteReady ? Math.min(dt / PALETTE_EASE_SECONDS * 3, 1) : 1;
    this.paletteReady = true;
    const pu = this.pond.uniforms;
    for (const [key, name] of COLOUR_UNIFORMS) {
      const c = pu[name].value as THREE.Color;
      const [r, g, b] = p[key];
      c.r += (r - c.r) * k;
      c.g += (g - c.g) * k;
      c.b += (b - c.b) * k;
    }
    const sun = pu.uSunDir.value as THREE.Vector2;
    sun.x += (p.sunDir[0] - sun.x) * k;
    sun.y += (p.sunDir[1] - sun.y) * k;
    (this.kuwahara.uniforms.uShadow.value as THREE.Color).copy(pu.uShadow.value);
  }

  private applyCalm(rect: Rect | null) {
    const calm = this.pond.uniforms.uCalm.value as THREE.Vector4;
    if (!rect) return calm.set(0, 0, 0, 0);
    const [x, y, w, h] = rect;
    calm.set(
      (x + w / 2) / this.cssWidth,
      1 - (y + h / 2) / this.cssHeight,
      w / 2 / this.cssWidth,
      h / 2 / this.cssHeight,
    );
  }

  private draw(gl: THREE.WebGLRenderer, material: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    gl.setRenderTarget(rt);
    gl.render(this.scene, this.camera);
  }

  dispose() {
    for (const rt of [this.simA, this.simB, this.sceneRT, this.tensorRT]) rt.dispose();
    for (const m of [this.ripple, this.pond, this.tensor, this.kuwahara]) m.dispose();
    this.quad.geometry.dispose();
  }
}
