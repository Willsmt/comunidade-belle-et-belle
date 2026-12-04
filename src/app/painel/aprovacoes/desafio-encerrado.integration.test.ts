import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { aprovarMarcacaoItem, rejeitarMarcacaoItem } from "./actions";
import { aprovarParticipacao, rejeitarParticipacao } from "../desafios/[desafioId]/actions";

const MENSAGEM = "Este desafio já foi encerrado. Reabra o desafio para aprovar.";

let clienteId: string;
let marcacaoId: string;
let participacaoId: string;

beforeEach(async () => {
  const gestora = await prisma.user.create({
    data: { email: "gestora@x.com", status: "ATIVO", papeis: { create: { papel: "GESTORA" } } },
  });
  mockAuth.mockResolvedValue({ user: { id: gestora.id, status: "ATIVO", papeis: ["GESTORA"] } });

  const cliente = await prisma.user.create({
    data: { email: "cliente@x.com", status: "ATIVO", papeis: { create: { papel: "CLIENTE" } } },
  });
  clienteId = cliente.id;

  // Desafio já encerrado, com uma comprovação de item e uma de surpresa pendentes.
  const desafio = await prisma.desafio.create({
    data: {
      titulo: "Encerrado",
      dataInicio: new Date("2026-11-01"),
      dataFim: new Date("2026-11-30"),
      ativo: false,
    },
  });
  const categoria = await prisma.categoriaDesafio.create({
    data: { desafioId: desafio.id, nome: "Treino", cor: "#f5c" },
  });
  const item = await prisma.itemDesafio.create({
    data: { categoriaId: categoria.id, descricao: "Academia", pontos: 10, exigeFoto: true },
  });
  const marcacao = await prisma.marcacaoItem.create({
    data: { itemId: item.id, clienteId, data: new Date("2026-11-05"), validado: false },
  });
  marcacaoId = marcacao.id;
  const surpresa = await prisma.desafioSurpresa.create({
    data: { desafioId: desafio.id, titulo: "Corrida", pontos: 50, exigeComprovacao: true },
  });
  const participacao = await prisma.participacaoSurpresa.create({
    data: { desafioSurpresaId: surpresa.id, clienteId, validado: false },
  });
  participacaoId = participacao.id;
});

afterEach(async () => {
  await limparBanco();
});

// Dá tempo de uma notificação indevida, se houvesse, ser gravada.
async function notificacoesDaCliente() {
  await new Promise((resolve) => setTimeout(resolve, 100));
  return prisma.notificacao.findMany({ where: { destinatarioId: clienteId } });
}

describe("comprovação de desafio encerrado (Postgres real)", () => {
  it("aprovar item ou surpresa falha com AppError e não muda nada", async () => {
    await expect(aprovarMarcacaoItem(marcacaoId)).rejects.toThrow(MENSAGEM);
    await expect(aprovarParticipacao(participacaoId)).rejects.toThrow(MENSAGEM);

    expect(
      await prisma.marcacaoItem.findUniqueOrThrow({
        where: { id: marcacaoId },
        select: { validado: true, validadoPor: true },
      }),
    ).toEqual({ validado: false, validadoPor: null });
    expect(
      await prisma.participacaoSurpresa.findUniqueOrThrow({
        where: { id: participacaoId },
        select: { validado: true, validadoPor: true },
      }),
    ).toEqual({ validado: false, validadoPor: null });
    expect(await notificacoesDaCliente()).toEqual([]);
  });

  it("descartar (rejeitar) item ou surpresa apaga a comprovação sem avisar a cliente", async () => {
    await rejeitarMarcacaoItem(marcacaoId);
    await rejeitarParticipacao(participacaoId);

    expect(await prisma.marcacaoItem.count({ where: { id: marcacaoId } })).toBe(0);
    expect(await prisma.participacaoSurpresa.count({ where: { id: participacaoId } })).toBe(0);
    expect(await notificacoesDaCliente()).toEqual([]);
  });
});
