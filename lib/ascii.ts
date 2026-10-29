// The ASCII field's grid and characters, shared by the shader and the glyph atlas.

/** Characters from empty to densest; the shader picks one by brightness. */
export const GLYPH_RAMP = " .:-=+*#%@";

/** Character cell height in CSS px. */
export const CELL_HEIGHT_PX = 12;

/** Cell width ÷ height, roughly the shape of a monospace character. */
export const CELL_ASPECT = 0.6;

/** Cell size in device pixels, which is what the shader measures in. */
export function cellSizePx(dpr: number): [width: number, height: number] {
  const height = CELL_HEIGHT_PX * dpr;
  return [height * CELL_ASPECT, height];
}
