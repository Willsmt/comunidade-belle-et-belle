import { describe, expect, it } from "vitest";
import { CARACTERES_MAXIMOS_REFLEXAO, truncarReflexao } from "./reflexao";

describe("truncarReflexao", () => {
  it("mantém texto dentro do limite, só normalizando espaços e quebras de linha", () => {
    expect(truncarReflexao("  Bebi   água\n\ntodo dia  ")).toBe("Bebi água todo dia");
  });

  it("corta por palavra, nunca no meio dela, e termina com reticências", () => {
    expect(truncarReflexao("disciplina e amor próprio", 15)).toBe("disciplina e…");
  });

  it("mantém a última palavra quando o limite cai logo antes de um espaço", () => {
    expect(truncarReflexao("disciplina amor", 10)).toBe("disciplina…");
  });

  it("não deixa pontuação antes das reticências", () => {
    expect(truncarReflexao("Treino, skincare, gratidão", 18)).toBe("Treino, skincare…");
  });

  it("palavra única maior que o limite é cortada nela", () => {
    expect(truncarReflexao("a".repeat(20), 10)).toBe(`${"a".repeat(10)}…`);
  });

  it("o padrão respeita o limite calibrado", () => {
    const resultado = truncarReflexao("palavra ".repeat(100));
    expect(resultado.length).toBeLessThanOrEqual(CARACTERES_MAXIMOS_REFLEXAO + 1);
    expect(resultado.endsWith("palavra…")).toBe(true);
  });
});
