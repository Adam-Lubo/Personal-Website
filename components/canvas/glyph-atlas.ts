import * as THREE from "three";
import { GLYPH_RAMP } from "@/lib/ascii";

const CELL_W = 24;
const CELL_H = 40;

/**
 * Draws the glyph ramp into a texture, one white-on-black character per cell, left to right.
 * It uses the page's own font, redrawing once that font has loaded; `onRedraw` lets an
 * on-demand render loop know.
 */
export function createGlyphAtlas(onRedraw?: () => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL_W * GLYPH_RAMP.length;
  canvas.height = CELL_H;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const family = getComputedStyle(document.body).fontFamily || "monospace";
  const font = `${CELL_H * 0.85}px ${family}`;

  const draw = () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff";
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < GLYPH_RAMP.length; i++) {
      ctx.fillText(GLYPH_RAMP[i], i * CELL_W + CELL_W / 2, CELL_H / 2 + 1);
    }
    texture.needsUpdate = true;
  };

  draw();
  document.fonts
    ?.load(font)
    .then(() => {
      draw();
      onRedraw?.();
    })
    .catch(() => {});

  return texture;
}
