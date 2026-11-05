/** How strongly each soft copy is added back, from the sharpest used to the softest. */
const STRENGTHS = [0.27, 0.33, 0.36];

/**
 * A cheap glow that works in every browser: halve a layer four times, then add the softer copies back
 * on top. The jellies and the grid paper's wave share it, so both glow the same way.
 */
export class Bloom {
  /** How many soft copies to add (3, or 2 when frames run slow). */
  levels = 3;

  private readonly blurs = [0, 1, 2, 3].map(() => document.createElement("canvas"));

  /** Sizes the copies for a layer of this many device pixels. */
  resize(width: number, height: number): void {
    this.blurs.forEach((b, i) => {
      b.width = Math.max(1, Math.ceil(width / 2 ** (i + 1)));
      b.height = Math.max(1, Math.ceil(height / 2 ** (i + 1)));
    });
  }

  /**
   * Adds the glow of `layer` onto `ctx`, whose canvas is the same size in device pixels, scaled by
   * `gain` (1 for the jellies; less for a softer glow).
   */
  apply(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, gain = 1): void {
    let src: HTMLCanvasElement = layer;
    for (const dst of this.blurs) {
      const g = dst.getContext("2d");
      if (!g) return;
      g.clearRect(0, 0, dst.width, dst.height);
      g.drawImage(src, 0, 0, dst.width, dst.height);
      src = dst;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true;
    for (let i = 0; i < this.levels; i++) {
      ctx.globalAlpha = STRENGTHS[i] * gain;
      ctx.drawImage(this.blurs[i + 1], 0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    ctx.restore();
  }
}
