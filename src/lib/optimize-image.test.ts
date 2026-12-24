import { describe, expect, it } from "vitest";
import { optimizeImageForStorage, OPTIMIZED_MAX_DIMENSION } from "./optimize-image";

async function sharpOrNull() {
  try {
    const mod = await import("sharp");
    return (mod as { default?: unknown }).default ?? mod;
  } catch {
    return null;
  }
}

describe("optimizeImageForStorage", () => {
  it("laisse un GIF intact (animation conservée)", async () => {
    const gif = Buffer.from("GIF89a-fake-content");
    const out = await optimizeImageForStorage(gif, "image/gif");
    expect(out.optimized).toBe(false);
    expect(out.buffer).toBe(gif);
    expect(out.extension).toBe("gif");
  });

  it("garde l'original quand l'image ne peut pas être lue", async () => {
    const broken = Buffer.from("not-an-image");
    const out = await optimizeImageForStorage(broken, "image/png");
    expect(out.optimized).toBe(false);
    expect(out.buffer).toBe(broken);
    expect(out.mimeType).toBe("image/png");
    expect(out.extension).toBe("png");
  });

  it("réduit un grand PNG en WebP de 1600 px au plus", async () => {
    const sharp = (await sharpOrNull()) as any;
    if (!sharp) return; // sharp absent : l'original est conservé (couvert plus haut)
    const big: Buffer = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 40 } },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    const out = await optimizeImageForStorage(big, "image/png");
    expect(out.optimized).toBe(true);
    expect(out.mimeType).toBe("image/webp");
    expect(out.extension).toBe("webp");
    expect(out.buffer.length).toBeLessThan(big.length);
    const meta = await sharp(out.buffer).metadata();
    expect(Math.max(meta.width, meta.height)).toBeLessThanOrEqual(OPTIMIZED_MAX_DIMENSION);
  });
});
