// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { comprimirImagem, lerRotacao, type Rotacao } from "./comprimir-imagem";

async function jpeg(largura: number, altura: number, orientacao?: number) {
  const base = sharp({
    create: { width: largura, height: altura, channels: 3, background: "#d81e78" },
  }).jpeg();
  return (orientacao ? base.withMetadata({ orientation: orientacao }) : base).toBuffer();
}

async function dimensoes(buffer: Buffer) {
  const { width, height } = await sharp(buffer).metadata();
  return { width, height };
}

describe("comprimirImagem — rotação escolhida no preview", () => {
  it("gira 90° uma foto sem EXIF", async () => {
    const saida = await comprimirImagem(await jpeg(200, 100), { rotacao: 90 });
    expect(await dimensoes(saida)).toEqual({ width: 100, height: 200 });
  });

  it("aplica o EXIF e depois a rotação (EXIF 6 + 90° volta a ficar deitada)", async () => {
    const saida = await comprimirImagem(await jpeg(200, 100, 6), { rotacao: 90 });
    expect(await dimensoes(saida)).toEqual({ width: 200, height: 100 });
  });

  it("180° mantém as dimensões", async () => {
    const saida = await comprimirImagem(await jpeg(200, 100), { rotacao: 180 });
    expect(await dimensoes(saida)).toEqual({ width: 200, height: 100 });
  });

  it("rejeita rotação fora da allowlist mesmo burlando o tipo", async () => {
    await expect(
      comprimirImagem(await jpeg(200, 100), { rotacao: 45 as unknown as Rotacao }),
    ).rejects.toThrow("Rotação de imagem inválida.");
  });
});

describe("lerRotacao", () => {
  it("campo ausente ou vazio vira 0", () => {
    expect(lerRotacao(null)).toBe(0);
    expect(lerRotacao("")).toBe(0);
  });

  it("aceita os 4 valores permitidos", () => {
    for (const v of ["0", "90", "180", "270"]) expect(lerRotacao(v)).toBe(Number(v));
  });

  it("rejeita valores manipulados", () => {
    for (const v of ["45", "-90", "360", "abc", "NaN", " 90x"]) {
      expect(() => lerRotacao(v)).toThrow("Rotação de imagem inválida.");
    }
    expect(() => lerRotacao(new File(["x"], "x.txt"))).toThrow("Rotação de imagem inválida.");
  });
});
