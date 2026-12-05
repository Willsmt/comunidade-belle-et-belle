import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  resultadoFindUnique: vi.fn(),
  resultadoCount: vi.fn(),
  marcacaoFindMany: vi.fn(),
  conquistaFindMany: vi.fn(),
  calcularPontuacao: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    resultadoDesafio: { findUnique: m.resultadoFindUnique, count: m.resultadoCount },
    marcacaoItem: { findMany: m.marcacaoFindMany },
    conquista: { findMany: m.conquistaFindMany },
  },
}));
vi.mock("@/lib/desafios/pontuacao", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/desafios/pontuacao")>()),
  calcularPontuacao: m.calcularPontuacao,
}));

import {
  agruparEmblemas,
  montarDesempenho,
  mostrarFileiraDeFotos,
  obterDesempenhoNoDesafio,
  totalDiasDoDesafio,
} from "./desempenho";

const desafio = {
  id: "d1",
  dataInicio: new Date("2026-07-01"),
  dataFim: new Date("2026-07-30"),
};
const dia = (n: number) => ({ data: new Date(Date.UTC(2026, 6, n)) });
const emblema = (id: string, nome: string) => ({ emblema: { id, nome, icone: null } });

beforeEach(() => {
  vi.clearAllMocks();
  m.marcacaoFindMany.mockResolvedValue([]);
  m.conquistaFindMany.mockResolvedValue([]);
});

describe("obterDesempenhoNoDesafio", () => {
  it("no top 3 mostra a posição do resultado congelado, com o total de linhas como 'de N'", async () => {
    m.resultadoFindUnique.mockResolvedValue({ pontos: 120, posicao: 3 });
    m.resultadoCount.mockResolvedValue(18);
    m.marcacaoFindMany.mockResolvedValue([dia(1), dia(1), dia(2), dia(5)]);
    m.conquistaFindMany.mockResolvedValue([emblema("e1", "Disciplina")]);

    const desempenho = await obterDesempenhoNoDesafio(desafio, "c1");

    expect(desempenho).toEqual({
      pontos: 120,
      posicao: { lugar: 3, de: 18 },
      diasAtivos: 3,
      totalDias: 30,
      itensFeitos: 4,
      emblemas: [{ nome: "Disciplina", icone: null, vezes: 1 }],
      emblemasRestantes: 0,
    });
    expect(m.calcularPontuacao).not.toHaveBeenCalled();
    expect(m.marcacaoFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clienteId: "c1", validado: true, item: { categoria: { desafioId: "d1" } } },
      }),
    );
  });

  it("fora do top 3 não mostra posição, só pontos, dias e itens", async () => {
    m.resultadoFindUnique.mockResolvedValue({ pontos: 40, posicao: 4 });
    m.resultadoCount.mockResolvedValue(18);
    m.marcacaoFindMany.mockResolvedValue([dia(3)]);

    const desempenho = await obterDesempenhoNoDesafio(desafio, "c1");

    expect(desempenho).toMatchObject({ pontos: 40, posicao: null, diasAtivos: 1, itensFeitos: 1 });
  });

  it("sem resultado congelado, usa calcularPontuacao com posição de competição", async () => {
    m.resultadoFindUnique.mockResolvedValue(null);
    m.resultadoCount.mockResolvedValue(0);
    m.calcularPontuacao.mockResolvedValue([
      { clienteId: "a", pontos: 50 },
      { clienteId: "c1", pontos: 50 },
      { clienteId: "b", pontos: 10 },
    ]);
    m.marcacaoFindMany.mockResolvedValue([dia(1)]);

    const desempenho = await obterDesempenhoNoDesafio(desafio, "c1");

    expect(m.calcularPontuacao).toHaveBeenCalledWith("d1");
    expect(desempenho?.posicao).toEqual({ lugar: 1, de: 3 });
    expect(desempenho?.pontos).toBe(50);
  });

  it("quem não pontuou, não marcou nada e não tem emblema fica sem bloco", async () => {
    m.resultadoFindUnique.mockResolvedValue(null);
    m.resultadoCount.mockResolvedValue(18);

    expect(await obterDesempenhoNoDesafio(desafio, "c1")).toBeNull();
  });

  it("dias ativos só contam dentro do período do desafio", async () => {
    m.resultadoFindUnique.mockResolvedValue({ pontos: 10, posicao: 7 });
    m.resultadoCount.mockResolvedValue(9);
    m.marcacaoFindMany.mockResolvedValue([dia(30), { data: new Date("2026-07-31") }]);

    const desempenho = await obterDesempenhoNoDesafio(desafio, "c1");

    expect(desempenho).toMatchObject({ diasAtivos: 1, totalDias: 30, itensFeitos: 2 });
  });
});

describe("montarDesempenho", () => {
  const base = {
    pontos: 0,
    posicao: null,
    participantes: 5,
    diasAtivos: 0,
    totalDias: 30,
    itensFeitos: 0,
    conquistas: [],
  };

  it("posição com zero pontos não aparece, mesmo com linha no resultado", () => {
    expect(montarDesempenho({ ...base, posicao: 1, itensFeitos: 2 })?.posicao).toBeNull();
  });

  it("emblema sem pontos ainda mostra o bloco", () => {
    expect(
      montarDesempenho({ ...base, conquistas: [emblema("e1", "Combo")] }),
    ).toMatchObject({ pontos: 0, posicao: null, emblemas: [{ nome: "Combo" }] });
  });
});

describe("agruparEmblemas", () => {
  it("agrupa o mesmo emblema, mostra no máximo 4 e conta o resto", () => {
    const { emblemas, emblemasRestantes } = agruparEmblemas([
      emblema("e1", "Campeã da Semana"),
      emblema("e1", "Campeã da Semana"),
      emblema("e2", "B"),
      emblema("e3", "C"),
      emblema("e4", "D"),
      emblema("e5", "E"),
      emblema("e6", "F"),
    ]);

    expect(emblemas.map((item) => [item.nome, item.vezes])).toEqual([
      ["Campeã da Semana", 2],
      ["B", 1],
      ["C", 1],
      ["D", 1],
    ]);
    expect(emblemasRestantes).toBe(2);
  });

  it("encurta nome longo com reticências", () => {
    const { emblemas } = agruparEmblemas([
      emblema("e1", "Hidratação Impecável do Mês Inteiro Sem Falhar"),
    ]);

    expect(emblemas[0].nome.length).toBeLessThanOrEqual(24);
    expect(emblemas[0].nome.endsWith("…")).toBe(true);
  });
});

describe("mostrarFileiraDeFotos", () => {
  it("some só quando não há nenhuma das duas fotos", () => {
    expect(mostrarFileiraDeFotos(null, null)).toBe(false);
    expect(mostrarFileiraDeFotos("data:antes", null)).toBe(true);
    expect(mostrarFileiraDeFotos(null, "data:depois")).toBe(true);
  });
});

describe("totalDiasDoDesafio", () => {
  it("conta o primeiro e o último dia", () => {
    expect(totalDiasDoDesafio(new Date("2026-07-01"), new Date("2026-07-30"))).toBe(30);
    expect(totalDiasDoDesafio(new Date("2026-07-01"), new Date("2026-07-01"))).toBe(1);
  });
});
