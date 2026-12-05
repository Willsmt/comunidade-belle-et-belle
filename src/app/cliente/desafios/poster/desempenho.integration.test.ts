import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";
import { obterDesempenhoNoDesafio } from "./desempenho";

afterEach(async () => {
  await limparBanco();
});

async function criarCenario() {
  const [cliente, outra] = await Promise.all([
    prisma.user.create({ data: { email: "c@x.com", status: "ATIVO" } }),
    prisma.user.create({ data: { email: "o@x.com", status: "ATIVO" } }),
  ]);
  const desafio = await prisma.desafio.create({
    data: {
      titulo: "Glow Up",
      dataInicio: new Date("2026-07-01"),
      dataFim: new Date("2026-07-30"),
      ativo: false,
    },
  });
  const outroDesafio = await prisma.desafio.create({
    data: {
      titulo: "Anterior",
      dataInicio: new Date("2026-06-01"),
      dataFim: new Date("2026-06-30"),
      ativo: false,
    },
  });
  const categoria = await prisma.categoriaDesafio.create({
    data: { desafioId: desafio.id, nome: "Pele", cor: "#f5c" },
  });
  const [itemA, itemB] = await Promise.all([
    prisma.itemDesafio.create({ data: { categoriaId: categoria.id, descricao: "A", pontos: 5 } }),
    prisma.itemDesafio.create({ data: { categoriaId: categoria.id, descricao: "B", pontos: 3 } }),
  ]);
  const categoriaOutra = await prisma.categoriaDesafio.create({
    data: { desafioId: outroDesafio.id, nome: "Outra", cor: "#f5c" },
  });
  const itemOutro = await prisma.itemDesafio.create({
    data: { categoriaId: categoriaOutra.id, descricao: "X", pontos: 9 },
  });
  return { cliente, outra, desafio, outroDesafio, itemA, itemB, itemOutro };
}

describe("obterDesempenhoNoDesafio (Postgres real)", () => {
  it("lê o resultado congelado e conta só marcações validadas e conquistas deste desafio", async () => {
    const { cliente, outra, desafio, outroDesafio, itemA, itemB, itemOutro } = await criarCenario();

    await prisma.marcacaoItem.createMany({
      data: [
        { itemId: itemA.id, clienteId: cliente.id, data: new Date("2026-07-01") },
        { itemId: itemB.id, clienteId: cliente.id, data: new Date("2026-07-01") },
        { itemId: itemA.id, clienteId: cliente.id, data: new Date("2026-07-02") },
        // pendente: não conta
        { itemId: itemB.id, clienteId: cliente.id, data: new Date("2026-07-03"), validado: false },
        // outro desafio e outra cliente: não contam
        { itemId: itemOutro.id, clienteId: cliente.id, data: new Date("2026-06-10") },
        { itemId: itemA.id, clienteId: outra.id, data: new Date("2026-07-05") },
      ],
    });
    await prisma.resultadoDesafio.createMany({
      data: [
        { desafioId: desafio.id, clienteId: cliente.id, posicao: 2, pontos: 13 },
        { desafioId: desafio.id, clienteId: outra.id, posicao: 1, pontos: 20 },
      ],
    });
    const [emblema, emblemaOutro] = await Promise.all([
      prisma.emblema.create({ data: { nome: "Disciplina", icone: "Star" } }),
      prisma.emblema.create({ data: { nome: "De outro desafio" } }),
    ]);
    await prisma.conquista.createMany({
      data: [
        { clienteId: cliente.id, desafioId: desafio.id, emblemaId: emblema.id, tipo: "BONUS" },
        {
          clienteId: cliente.id,
          desafioId: outroDesafio.id,
          emblemaId: emblemaOutro.id,
          tipo: "BONUS",
        },
      ],
    });

    const desempenho = await obterDesempenhoNoDesafio(desafio, cliente.id);

    expect(desempenho).toEqual({
      pontos: 13,
      posicao: { lugar: 2, de: 2 },
      diasAtivos: 2,
      totalDias: 30,
      itensFeitos: 3,
      emblemas: [{ nome: "Disciplina", icone: "Star", vezes: 1 }],
      emblemasRestantes: 0,
    });
  });

  it("sem resultado congelado, calcula pela pontuação oficial", async () => {
    const { cliente, outra, desafio, itemA, itemB } = await criarCenario();
    await prisma.marcacaoItem.createMany({
      data: [
        { itemId: itemB.id, clienteId: cliente.id, data: new Date("2026-07-01") },
        { itemId: itemA.id, clienteId: outra.id, data: new Date("2026-07-01") },
      ],
    });

    const desempenho = await obterDesempenhoNoDesafio(desafio, cliente.id);

    expect(desempenho).toMatchObject({ pontos: 3, posicao: { lugar: 2, de: 2 }, itensFeitos: 1 });
  });

  it("quem não pontuou nesse desafio fica sem bloco", async () => {
    const { cliente, outra, desafio } = await criarCenario();
    await prisma.resultadoDesafio.create({
      data: { desafioId: desafio.id, clienteId: outra.id, posicao: 1, pontos: 20 },
    });

    expect(await obterDesempenhoNoDesafio(desafio, cliente.id)).toBeNull();
  });
});
