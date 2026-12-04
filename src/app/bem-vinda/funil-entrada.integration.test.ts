vi.mock("@/lib/auth/requerer-acesso-painel", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/requerer-acesso-painel")>()),
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";
import { decideRoute } from "@/lib/auth/route-decision";
import { enrichSession } from "@/lib/auth/enrich-session";
import { VERSAO_TERMO_ATUAL } from "@/lib/consentimento/versao-termo";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mockAuth }));

import { aceitarTermo } from "./actions";
import { contarCadastrosSemTermo, listarPendentes } from "@/app/painel/aprovacoes/queries";

afterEach(async () => {
  await limparBanco();
});

// Mesma leitura do callback de sessão em src/auth.ts, para o gate ver o que
// a pessoa veria numa requisição real.
async function rotaPara(userId: string, pathname: string) {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      status: true,
      papeis: { select: { papel: true } },
      consentimento: { select: { versaoTermo: true } },
    },
  });
  const sessao = enrichSession({ user: {}, expires: "" } as Session, userId, dbUser);
  return decideRoute(
    { status: sessao.user.status, temConsentimento: sessao.user.temConsentimento },
    pathname,
  );
}

describe("funil de entrada: termo → fila de aprovação (Postgres real)", () => {
  it("conta PENDENTE só entra na fila (e avisa a gestão) depois de aceitar o termo", async () => {
    const gestora = await prisma.user.create({
      data: {
        email: "gestora@x.com",
        status: "ATIVO",
        name: "Patrícia",
        papeis: { create: { papel: "GESTORA" } },
        consentimento: { create: { versaoTermo: "v-teste" } },
      },
    });
    const nova = await prisma.user.create({
      data: { email: "nova@x.com", status: "PENDENTE", name: "Nova" },
    });

    // Antes do termo: vai pro termo, fora da fila, só na contagem.
    expect(await rotaPara(nova.id, "/")).toEqual({ action: "redirect", to: "/bem-vinda" });
    expect(await rotaPara(nova.id, "/aguardando-aprovacao")).toEqual({
      action: "redirect",
      to: "/bem-vinda",
    });
    expect(await listarPendentes()).toEqual([]);
    expect(await contarCadastrosSemTermo()).toBe(1);

    mockAuth.mockResolvedValue({ user: { id: nova.id } });
    await expect(aceitarTermo()).resolves.toEqual({ ok: true });

    // Depois do termo: tela de espera, na fila, fora da contagem.
    expect(await rotaPara(nova.id, "/bem-vinda")).toEqual({
      action: "redirect",
      to: "/aguardando-aprovacao",
    });
    expect((await listarPendentes()).map((usuario) => usuario.id)).toEqual([nova.id]);
    expect(await contarCadastrosSemTermo()).toBe(0);

    // Fora de uma requisição o agendarNotificacao roda na hora, sem esperar.
    await vi.waitFor(async () => {
      const notificacoes = await prisma.notificacao.findMany({
        select: { destinatarioId: true, tipo: true, atorId: true, link: true },
      });
      expect(notificacoes).toEqual([
        {
          destinatarioId: gestora.id,
          tipo: "CONTA_AGUARDANDO_APROVACAO",
          atorId: nova.id,
          link: "/painel/aprovacoes",
        },
      ]);
    });
  });

  it("conta ATIVO com aceite de versão anterior volta ao termo; reaceitar atualiza a versão sem voltar à fila nem avisar", async () => {
    await prisma.user.create({
      data: {
        email: "gestora@x.com",
        status: "ATIVO",
        papeis: { create: { papel: "GESTORA" } },
        consentimento: { create: { versaoTermo: VERSAO_TERMO_ATUAL } },
      },
    });
    const cliente = await prisma.user.create({
      data: {
        email: "cliente@x.com",
        status: "ATIVO",
        papeis: { create: { papel: "CLIENTE" } },
        consentimento: { create: { versaoTermo: "versao-anterior" } },
      },
    });

    expect(await rotaPara(cliente.id, "/feed")).toEqual({ action: "redirect", to: "/bem-vinda" });

    mockAuth.mockResolvedValue({ user: { id: cliente.id } });
    await aceitarTermo();

    // Um Consentimento por pessoa: o reaceite atualiza a mesma linha.
    const consentimentos = await prisma.consentimento.findMany({
      where: { userId: cliente.id },
      select: { versaoTermo: true },
    });
    expect(consentimentos).toEqual([{ versaoTermo: VERSAO_TERMO_ATUAL }]);
    expect(await rotaPara(cliente.id, "/feed")).toEqual({ action: "next" });
    expect(await rotaPara(cliente.id, "/bem-vinda")).toEqual({ action: "redirect", to: "/" });

    expect(await listarPendentes()).toEqual([]);
    // Dá tempo de uma notificação indevida, se houvesse, ser gravada.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await prisma.notificacao.count()).toBe(0);
  });
});
