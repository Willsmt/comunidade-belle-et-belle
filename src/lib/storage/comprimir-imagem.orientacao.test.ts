// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { comprimirImagem } from "./comprimir-imagem";

async function jpeg(largura: number, altura: number, orientacao?: number) {
  const base = sharp({
    create: { width: largura, height: altura, channels: 3, background: "#d81e78" },
  }).jpeg();
  return (orientacao ? base.withMetadata({ orientation: orientacao }) : base).toBuffer();
}

describe("comprimirImagem — orientação EXIF", () => {
  it("gira a foto de celular em pé (Orientation=6) antes de comprimir", async () => {
    const saida = await comprimirImagem(await jpeg(200, 100, 6));
    const meta = await sharp(saida).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(200);
  });

  it("mantém as dimensões de foto sem EXIF de orientação", async () => {
    const saida = await comprimirImagem(await jpeg(200, 100));
    const meta = await sharp(saida).metadata();
    expect(meta.width).toBe(200);
    expect(meta.height).toBe(100);
  });
});
