vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";
import { obterResultadoDesafio } from "./queries";

afterEach(async () => {
  await limparBanco();
});

describe("obterResultadoDesafio (Postgres real)", () => {
  it("retorna null quando o desafio não existe", async () => {
    expect(await obterResultadoDesafio("id-inexistente")).toBeNull();
  });

  it("traz a classificação congelada, os emblemas e conta só marcações validadas", async () => {
    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Corpo dos sonhos",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: false,
      },
    });
    const [ana, bia, cris] = await Promise.all(
      ["ana", "bia", "cris"].map((nome) =>
        prisma.user.create({ data: { name: nome, email: `${nome}@teste.com` } }),
      ),
    );
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafio.id, nome: "Pele", cor: "#f5c" },
    });
    const item = await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Hidratar", pontos: 5 },
    });
    await prisma.marcacaoItem.createMany({
      data: [
        { itemId: item.id, clienteId: ana.id, data: new Date("2026-09-02"), validado: true },
        { itemId: item.id, clienteId: bia.id, data: new Date("2026-09-02"), validado: true },
        { itemId: item.id, clienteId: cris.id, data: new Date("2026-09-02"), validado: false },
      ],
    });
    await prisma.resultadoDesafio.createMany({
      data: [
        { desafioId: desafio.id, clienteId: cris.id, posicao: 3, pontos: 1 },
        { desafioId: desafio.id, clienteId: bia.id, posicao: 1, pontos: 5 },
        { desafioId: desafio.id, clienteId: ana.id, posicao: 1, pontos: 5 },
      ],
    });
    const emblema = await prisma.emblema.create({ data: { nome: "Coroa" } });
    await prisma.conquista.create({
      data: {
        clienteId: ana.id,
        desafioId: desafio.id,
        emblemaId: emblema.id,
        tipo: "RANKING_GERAL",
      },
    });

    const resultado = await obterResultadoDesafio(desafio.id);

    const empatadas = [ana.id, bia.id].sort();
    expect(resultado?.resultados.map((r) => [r.posicao, r.cliente.id])).toEqual([
      [1, empatadas[0]],
      [1, empatadas[1]],
      [3, cris.id],
    ]);
    expect(resultado?.marcacoesValidadas).toBe(2);
    expect(resultado?.participacoesSurpresaValidadas).toBe(0);
    expect(resultado?.conquistas).toEqual([
      expect.objectContaining({
        tipo: "RANKING_GERAL",
        emblema: { nome: "Coroa" },
        cliente: expect.objectContaining({ id: ana.id }),
      }),
    ]);
  });

  it("descreve a regra de bônus e a semana do ranking em vez dos valores internos; fora do formato fica sem detalhe", async () => {
    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Glow Up",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: false,
      },
    });
    const ana = await prisma.user.create({ data: { name: "ana", email: "ana@teste.com" } });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: desafio.id, nome: "Pele", cor: "#f5c" },
    });
    const [hidratar, protetor] = await Promise.all(
      ["Hidratar", "Protetor"].map((descricao) =>
        prisma.itemDesafio.create({ data: { categoriaId: categoria.id, descricao, pontos: 5 } }),
      ),
    );
    const emblema = await prisma.emblema.create({ data: { nome: "Estrela" } });
    const limiar = await prisma.regraBonus.create({
      data: { desafioId: desafio.id, tipo: "LIMIAR_DIARIO", pontosExtras: 5, limiarItens: 3 },
    });
    const combo = await prisma.regraBonus.create({
      data: {
        desafioId: desafio.id,
        tipo: "COMBO",
        pontosExtras: 5,
        itensCombo: { connect: [{ id: hidratar.id }, { id: protetor.id }] },
      },
    });
    const completa = await prisma.regraBonus.create({
      data: { desafioId: desafio.id, tipo: "CATEGORIA_COMPLETA", pontosExtras: 5, categoriaId: categoria.id },
    });
    const conquistas = [
      { tipo: "BONUS", referencia: limiar.id },
      { tipo: "BONUS", referencia: combo.id },
      { tipo: "BONUS", referencia: completa.id },
      { tipo: "BONUS", referencia: "regra-removida" },
      { tipo: "RANKING_SEMANAL", referencia: "semana-0" },
      { tipo: "RANKING_SEMANAL", referencia: "semana-3" },
      { tipo: "RANKING_SEMANAL", referencia: "outro-formato" },
      { tipo: "RANKING_GERAL", referencia: null },
    ] as const;
    for (const [i, conquista] of conquistas.entries()) {
      await prisma.conquista.create({
        data: {
          ...conquista,
          clienteId: ana.id,
          desafioId: desafio.id,
          emblemaId: emblema.id,
          criadoEm: new Date(Date.UTC(2026, 8, 10, 12, i)),
        },
      });
    }

    const resultado = await obterResultadoDesafio(desafio.id);

    expect(resultado?.conquistas.map((c) => [c.tipo, c.detalhe])).toEqual([
      ["BONUS", "3 itens no dia"],
      ["BONUS", "Combo (Hidratar + Protetor)"],
      ["BONUS", 'Categoria "Pele"'],
      ["BONUS", null],
      ["RANKING_SEMANAL", "Semana 1"],
      ["RANKING_SEMANAL", "Semana 4"],
      ["RANKING_SEMANAL", null],
      ["RANKING_GERAL", null],
    ]);
    expect(resultado?.conquistas[0]).not.toHaveProperty("referencia");
  });
});
