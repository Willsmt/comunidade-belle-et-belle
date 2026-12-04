// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tempoRelativo } from "./tempo-relativo";

const agora = new Date("2026-12-04T15:00:00Z");
const antes = (ms: number) => new Date(agora.getTime() - ms);
const MIN = 60_000;

describe("tempoRelativo", () => {
  it.each([
    [antes(10_000), "agora"],
    [antes(5 * MIN), "há 5 min"],
    [antes(3 * 60 * MIN), "há 3 h"],
    [antes(24 * 60 * MIN), "há 1 dia"],
    [antes(3 * 24 * 60 * MIN), "há 3 dias"],
    [new Date(agora.getTime() + MIN), "agora"],
  ])("%s → %s", (data, esperado) => {
    expect(tempoRelativo(data, agora)).toBe(esperado);
  });

  it("depois de uma semana mostra a data (fuso de São Paulo)", () => {
    expect(tempoRelativo(new Date("2026-11-20T02:00:00Z"), agora)).toBe("19/11/2026");
  });
});
