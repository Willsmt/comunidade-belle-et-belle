import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";
import { obterDataDeHoje } from "@/lib/hoje";

const { mockAuth, mockUploadComprovanteItem } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockUploadComprovanteItem: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/storage/comprovantes-item-desafio", () => ({
  uploadComprovanteItem: mockUploadComprovanteItem,
}));

import {
  contarDesafiosAnteriores,
  listarDesafiosAnteriores,
  obterDesafioAtivoParaCliente,
  obterFluxoEncerramento,
} from "./queries";
import { marcarItemComFoto } from "./actions";

afterEach(async () => {
  await limparBanco();
});

describe("obterDesafioAtivoParaCliente (Postgres real)", () => {
  it("retorna null quando não há desafio ativo", async () => {
    const cliente = await prisma.user.create({
      data: { email: "cliente@x.com", status: "ATIVO", name: "Cliente X" },
    });
    mockAuth.mockResolvedValue({ user: { id: cliente.id } });

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado).toBeNull();
  });

  it("retorna o desafio ativo com as marcações de hoje do cliente", async () => {
    const cliente = await prisma.user.create({
      data: { email: "cliente@x.com", status: "ATIVO", name: "Cliente X" },
    });
    mockAuth.mockResolvedValue({ user: { id: cliente.id } });

    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Glow Up",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
      },
    });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafio.id, nome: "Pele", cor: "#f5c" },
    });
    const item1 = await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Hidratar", pontos: 5 },
    });
    await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Protetor solar", pontos: 3 },
    });

    await prisma.marcacaoItem.create({
      data: { itemId: item1.id, clienteId: cliente.id, data: obterDataDeHoje() },
    });

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.desafio.id).toBe(desafio.id);
    expect(resultado?.itensMarcadosHoje.has(item1.id)).toBe(true);
    expect(resultado?.itensMarcadosHoje.size).toBe(1);
  });

  it("ranking geral soma todas as marcações, mas o semanal só conta a semana atual", async () => {
    const clienteA = await prisma.user.create({
      data: { email: "a@x.com", status: "ATIVO", name: "Cliente A" },
    });
    const clienteB = await prisma.user.create({
      data: { email: "b@x.com", status: "ATIVO", name: "Cliente B" },
    });
    mockAuth.mockResolvedValue({ user: { id: clienteA.id } });

    const hoje = obterDataDeHoje();
    const dataInicio = new Date(hoje);
    dataInicio.setUTCDate(dataInicio.getUTCDate() - 10);
    const dataFim = new Date(dataInicio);
    dataFim.setUTCDate(dataFim.getUTCDate() + 29);

    const desafio = await prisma.desafio.create({
      data: { titulo: "Glow Up", dataInicio, dataFim, ativo: true },
    });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafio.id, nome: "Pele", cor: "#f5c" },
    });
    const item = await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Hidratar", pontos: 5 },
    });

    const diaAntigo = new Date(dataInicio);
    diaAntigo.setUTCDate(diaAntigo.getUTCDate() + 1);

    await prisma.marcacaoItem.create({
      data: { itemId: item.id, clienteId: clienteA.id, data: hoje },
    });
    await prisma.marcacaoItem.create({
      data: { itemId: item.id, clienteId: clienteA.id, data: diaAntigo },
    });
    await prisma.marcacaoItem.create({
      data: { itemId: item.id, clienteId: clienteB.id, data: hoje },
    });

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.rankingGeral).toEqual([
      { clienteId: clienteA.id, nome: "Cliente A", pontos: 10, posicao: 1, fotoUrl: null },
      { clienteId: clienteB.id, nome: "Cliente B", pontos: 5, posicao: 2, fotoUrl: null },
    ]);
    expect(resultado?.rankingSemanal).toHaveLength(2);
    expect(resultado?.rankingSemanal).toEqual(
      expect.arrayContaining([
        { clienteId: clienteA.id, nome: "Cliente A", pontos: 5, posicao: 1, fotoUrl: null },
        { clienteId: clienteB.id, nome: "Cliente B", pontos: 5, posicao: 1, fotoUrl: null },
      ]),
    );
  });
});

describe("marcarItemComFoto até o ranking (Postgres real)", () => {
  it("cria a marcação pendente e o ranking não inclui os pontos até aprovar", async () => {
    const cliente = await prisma.user.create({
      data: { email: "cliente@x.com", status: "ATIVO", name: "Cliente X" },
    });
    mockAuth.mockResolvedValue({ user: { id: cliente.id, status: "ATIVO", papeis: ["CLIENTE"] } });

    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Glow Up",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
      },
    });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafio.id, nome: "Corpo", cor: "#f5c" },
    });
    const item = await prisma.itemDesafio.create({
      data: {
        categoriaId: categoria.id,
        descricao: "Ida à academia",
        pontos: 10,
        exigeFoto: true,
      },
    });

    mockUploadComprovanteItem.mockResolvedValue("comprovantes-item/cliente-x/abc.webp");
    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });
    const formData = new FormData();
    formData.set("foto", arquivo);
    await marcarItemComFoto(item.id, formData);

    const marcacao = await prisma.marcacaoItem.findFirstOrThrow({
      where: { itemId: item.id, clienteId: cliente.id },
    });
    expect(marcacao.validado).toBe(false);
    expect(marcacao.fotoChave).toBe("comprovantes-item/cliente-x/abc.webp");

    const resultado = await obterDesafioAtivoParaCliente();
    expect(resultado?.rankingGeral).toEqual([]);

    // segunda tentativa de marcar o mesmo item no mesmo dia é bloqueada (FR-006)
    await expect(marcarItemComFoto(item.id, formData)).rejects.toThrow(
      "Você já marcou esse item hoje",
    );
  });
});

describe("obterDesafioAtivoParaCliente — desafios surpresa (Postgres real)", () => {
  it("retorna desafios surpresa com só a participação do próprio cliente", async () => {
    const clienteA = await prisma.user.create({
      data: { email: "a@x.com", status: "ATIVO", name: "Cliente A" },
    });
    const clienteB = await prisma.user.create({
      data: { email: "b@x.com", status: "ATIVO", name: "Cliente B" },
    });
    mockAuth.mockResolvedValue({ user: { id: clienteA.id } });

    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Glow Up",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
      },
    });
    const surpresa = await prisma.desafioSurpresa.create({
      data: { desafioId: desafio.id, titulo: "Corrida 5km", pontos: 50 },
    });
    await prisma.participacaoSurpresa.create({
      data: { desafioSurpresaId: surpresa.id, clienteId: clienteA.id },
    });
    await prisma.participacaoSurpresa.create({
      data: { desafioSurpresaId: surpresa.id, clienteId: clienteB.id },
    });

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.desafio.desafiosSurpresa).toHaveLength(1);
    expect(resultado?.desafio.desafiosSurpresa[0]?.participacoes).toHaveLength(1);
    expect(resultado?.desafio.desafiosSurpresa[0]?.participacoes[0]?.clienteId).toBe(
      clienteA.id,
    );
  });

  it("soma os pontos de uma participação surpresa aprovada no ranking geral, mas não conta a rejeitada nem a pendente", async () => {
    const clienteA = await prisma.user.create({
      data: { email: "a@x.com", status: "ATIVO", name: "Cliente A" },
    });
    const clienteB = await prisma.user.create({
      data: { email: "b@x.com", status: "ATIVO", name: "Cliente B" },
    });
    mockAuth.mockResolvedValue({ user: { id: clienteA.id } });

    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Glow Up",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
      },
    });
    const surpresa = await prisma.desafioSurpresa.create({
      data: { desafioId: desafio.id, titulo: "Corrida 5km", pontos: 50 },
    });
    await prisma.participacaoSurpresa.create({
      data: { desafioSurpresaId: surpresa.id, clienteId: clienteA.id, validado: true },
    });
    await prisma.participacaoSurpresa.create({
      data: { desafioSurpresaId: surpresa.id, clienteId: clienteB.id, validado: false },
    });

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.rankingGeral).toEqual([
      { clienteId: clienteA.id, nome: "Cliente A", pontos: 50, posicao: 1, fotoUrl: null },
    ]);
    expect(resultado?.rankingSemanal).toEqual([]);
  });
});

describe("obterFluxoEncerramento (Postgres real)", () => {
  it("retorna null quando não há nenhum desafio encerrado", async () => {
    const cliente = await prisma.user.create({
      data: { email: "cliente6@x.com", status: "ATIVO", name: "Cliente 6" },
    });
    mockAuth.mockResolvedValue({ user: { id: cliente.id } });

    const resultado = await obterFluxoEncerramento();

    expect(resultado).toBeNull();
  });

  it("retorna o ranking geral e a jornada do cliente do desafio encerrado mais recente", async () => {
    const clienteA = await prisma.user.create({
      data: { email: "a6@x.com", status: "ATIVO", name: "Cliente A" },
    });
    mockAuth.mockResolvedValue({ user: { id: clienteA.id } });

    await prisma.desafio.create({
      data: {
        titulo: "Edição antiga",
        dataInicio: new Date("2026-06-01"),
        dataFim: new Date("2026-06-30"),
        ativo: false,
      },
    });
    const desafioRecente = await prisma.desafio.create({
      data: {
        titulo: "Edição recente",
        dataInicio: new Date("2026-07-01"),
        dataFim: new Date("2026-07-30"),
        ativo: false,
      },
    });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafioRecente.id, nome: "Pele", cor: "#f5c" },
    });
    const item = await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Água", pontos: 10 },
    });
    await prisma.marcacaoItem.create({
      data: { itemId: item.id, clienteId: clienteA.id, data: new Date("2026-07-05") },
    });
    await prisma.jornadaDesafio.create({
      data: {
        desafioId: desafioRecente.id,
        clienteId: clienteA.id,
        avisoEncerramentoVisto: true,
      },
    });

    const resultado = await obterFluxoEncerramento();

    expect(resultado?.desafio.id).toBe(desafioRecente.id);
    expect(resultado?.avisoVisto).toBe(true);
    expect(resultado?.rankingGeral).toEqual([
      { clienteId: clienteA.id, nome: "Cliente A", pontos: 10, posicao: 1, fotoUrl: null },
    ]);
  });

  it("usa o resultado congelado no encerramento em vez de recalcular, com empate dividindo a posição", async () => {
    const clienteA = await prisma.user.create({
      data: { email: "a7@x.com", status: "ATIVO", name: "Cliente A" },
    });
    const clienteB = await prisma.user.create({
      data: { email: "b7@x.com", status: "ATIVO", name: "Cliente B" },
    });
    const clienteC = await prisma.user.create({
      data: { email: "c7@x.com", status: "ATIVO", name: "Cliente C" },
    });
    mockAuth.mockResolvedValue({ user: { id: clienteC.id } });

    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Congelado",
        dataInicio: new Date("2026-07-01"),
        dataFim: new Date("2026-07-30"),
        ativo: false,
      },
    });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafio.id, nome: "Pele", cor: "#f5c" },
    });
    const item = await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Água", pontos: 10 },
    });
    // Marcação validada depois do encerramento: o cálculo ao vivo daria 10
    // pra C, mas o ranking final é o congelado.
    await prisma.marcacaoItem.create({
      data: { itemId: item.id, clienteId: clienteC.id, data: new Date("2026-07-05") },
    });
    await prisma.resultadoDesafio.createMany({
      data: [
        { desafioId: desafio.id, clienteId: clienteA.id, posicao: 1, pontos: 30 },
        { desafioId: desafio.id, clienteId: clienteB.id, posicao: 1, pontos: 30 },
        { desafioId: desafio.id, clienteId: clienteC.id, posicao: 3, pontos: 5 },
      ],
    });

    const resultado = await obterFluxoEncerramento();

    const linhas = resultado?.rankingGeral.map((linha) => [
      linha.nome,
      linha.posicao,
      linha.pontos,
    ]);
    expect(linhas).toHaveLength(3);
    expect(linhas?.slice(0, 2)).toEqual(
      expect.arrayContaining([
        ["Cliente A", 1, 30],
        ["Cliente B", 1, 30],
      ]),
    );
    expect(linhas?.[2]).toEqual(["Cliente C", 3, 5]);
  });
});

describe("listarDesafiosAnteriores (Postgres real)", () => {
  function criarDesafio(titulo: string, dataFim: string, ativo = false) {
    return prisma.desafio.create({
      data: { titulo, dataInicio: new Date("2026-01-01"), dataFim: new Date(dataFim), ativo },
    });
  }

  function criarPessoas(nomes: string[]) {
    return Promise.all(
      nomes.map((nome) =>
        prisma.user.create({ data: { email: `${nome}@x.com`, status: "ATIVO", name: nome } }),
      ),
    );
  }

  it("lista só encerrados com resultado, do mais recente pro mais antigo, com pódio e a posição da cliente", async () => {
    const [eu, ju, bia, cris] = await criarPessoas(["eu", "ju", "bia", "cris"]);
    mockAuth.mockResolvedValue({ user: { id: eu.id } });

    const antigo = await criarDesafio("Antigo", "2026-03-31");
    const recente = await criarDesafio("Recente", "2026-09-30");
    await criarDesafio("Vazio", "2026-10-31");
    const ativo = await criarDesafio("Ativo", "2026-12-31", true);

    await prisma.resultadoDesafio.createMany({
      data: [
        { desafioId: antigo.id, clienteId: ju.id, posicao: 1, pontos: 30 },
        { desafioId: antigo.id, clienteId: bia.id, posicao: 1, pontos: 30 },
        { desafioId: antigo.id, clienteId: cris.id, posicao: 3, pontos: 20 },
        { desafioId: antigo.id, clienteId: eu.id, posicao: 4, pontos: 10 },
        { desafioId: recente.id, clienteId: ju.id, posicao: 1, pontos: 50 },
        { desafioId: ativo.id, clienteId: eu.id, posicao: 1, pontos: 99 },
      ],
    });

    const lista = await listarDesafiosAnteriores();

    expect(lista.map((desafio) => desafio.titulo)).toEqual(["Recente", "Antigo"]);
    const [maisRecente, maisAntigo] = lista;
    expect(maisRecente.participantes).toBe(1);
    expect(maisRecente.minhaPosicao).toBeNull();
    expect(maisAntigo.participantes).toBe(4);
    expect(maisAntigo.minhaPosicao).toEqual({ posicao: 4, pontos: 10 });

    const empatadas = [ju.id, bia.id].sort();
    expect(maisAntigo.podio.map((linha) => [linha.posicao, linha.clienteId])).toEqual([
      [1, empatadas[0]],
      [1, empatadas[1]],
      [3, cris.id],
    ]);
    expect(maisAntigo.podio.some((linha) => linha.voce)).toBe(false);
  });

  it("exclui o desafio informado e marca a própria cliente no pódio", async () => {
    const [eu, ju] = await criarPessoas(["eu", "ju"]);
    mockAuth.mockResolvedValue({ user: { id: eu.id } });

    const antigo = await criarDesafio("Antigo", "2026-03-31");
    const recente = await criarDesafio("Recente", "2026-09-30");
    await prisma.resultadoDesafio.createMany({
      data: [
        { desafioId: antigo.id, clienteId: eu.id, posicao: 1, pontos: 40 },
        { desafioId: antigo.id, clienteId: ju.id, posicao: 2, pontos: 10 },
        { desafioId: recente.id, clienteId: ju.id, posicao: 1, pontos: 50 },
      ],
    });

    const lista = await listarDesafiosAnteriores(recente.id);

    expect(lista.map((desafio) => desafio.titulo)).toEqual(["Antigo"]);
    expect(lista[0].podio[0]).toMatchObject({ clienteId: eu.id, voce: true });
    expect(lista[0].minhaPosicao).toEqual({ posicao: 1, pontos: 40 });
  });
});

describe("paginação dos desafios anteriores (Postgres real)", () => {
  it("pagina do mais recente pro mais antigo e conta com o mesmo filtro", async () => {
    const eu = await prisma.user.create({
      data: { email: "eu@x.com", status: "ATIVO", name: "eu" },
    });
    mockAuth.mockResolvedValue({ user: { id: eu.id } });

    const titulos = ["Jan", "Fev", "Mar"];
    const desafios = [];
    for (const [indice, titulo] of titulos.entries()) {
      desafios.push(
        await prisma.desafio.create({
          data: {
            titulo,
            dataInicio: new Date(`2026-0${indice + 1}-01`),
            dataFim: new Date(`2026-0${indice + 1}-28`),
            ativo: false,
          },
        }),
      );
    }
    await prisma.desafio.create({
      data: { titulo: "Sem resultado", dataInicio: new Date("2026-04-01"), dataFim: new Date("2026-04-28"), ativo: false },
    });
    await prisma.resultadoDesafio.createMany({
      data: desafios.map((desafio) => ({ desafioId: desafio.id, clienteId: eu.id, posicao: 1, pontos: 1 })),
    });

    const pagina1 = await listarDesafiosAnteriores(undefined, { limite: 2, pagina: 1 });
    const pagina2 = await listarDesafiosAnteriores(undefined, { limite: 2, pagina: 2 });

    expect(pagina1.map((d) => d.titulo)).toEqual(["Mar", "Fev"]);
    expect(pagina2.map((d) => d.titulo)).toEqual(["Jan"]);
    expect(await contarDesafiosAnteriores()).toBe(3);
    expect(await contarDesafiosAnteriores(desafios[2].id)).toBe(2);
  });
});
