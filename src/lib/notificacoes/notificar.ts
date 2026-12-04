import { prisma } from "@/lib/prisma";
import type { TipoNotificacao } from "@/generated/prisma/client";

type BaseNotificacao = {
  tipo: TipoNotificacao;
  link: string;
  atorId?: string | null;
};

export type DadosNotificacao = BaseNotificacao & { destinatarioId: string };

// Link sempre é rota interna: notificação nunca pode virar redirect pra fora.
function exigirLinkInterno(link: string): void {
  if (!link.startsWith("/") || link.startsWith("//") || link.includes("\\")) {
    throw new Error(`Link de notificação inválido: ${link}`);
  }
}

// Notificação é efeito colateral: falha vira log e nunca derruba a ação
// principal (curtir, comentar, aprovar...).
async function emMelhorEsforco(contexto: string, operacao: () => Promise<unknown>) {
  try {
    await operacao();
  } catch (erro) {
    console.error(`Notificação (${contexto}) falhou:`, erro);
  }
}

export async function notificar({
  destinatarioId,
  tipo,
  link,
  atorId = null,
}: DadosNotificacao): Promise<void> {
  if (atorId && atorId === destinatarioId) return;
  await emMelhorEsforco(tipo, async () => {
    exigirLinkInterno(link);
    await prisma.notificacao.create({ data: { destinatarioId, tipo, link, atorId } });
  });
}

export async function notificarVarios(
  destinatarioIds: readonly string[],
  { tipo, link, atorId = null }: BaseNotificacao,
): Promise<void> {
  const ids = [...new Set(destinatarioIds)].filter((id) => id !== atorId);
  if (ids.length === 0) return;
  await emMelhorEsforco(tipo, async () => {
    exigirLinkInterno(link);
    await prisma.notificacao.createMany({
      data: ids.map((destinatarioId) => ({ destinatarioId, tipo, link, atorId })),
    });
  });
}

// Uma única notificação por (destinatário, chave) — ex.: "Ana e mais 3 curtiram".
// Não lida: incrementa. Já lida: recomeça em 1 e volta a ficar não lida.
export async function notificarAgrupado({
  destinatarioId,
  tipo,
  link,
  atorId = null,
  chaveAgrupamento,
}: DadosNotificacao & { chaveAgrupamento: string }): Promise<void> {
  if (atorId && atorId === destinatarioId) return;
  await emMelhorEsforco(tipo, async () => {
    exigirLinkInterno(link);
    // Sem ler antes de escrever, para curtidas simultâneas não se perderem:
    // a já lida recomeça (contagem 0, não lida) e o upsert soma 1 ou cria com
    // 1. Na transação, ninguém vê a contagem 0 e a segunda curtida espera a
    // primeira na trava da linha.
    await prisma.$transaction([
      prisma.notificacao.updateMany({
        where: { destinatarioId, chaveAgrupamento, lidaEm: { not: null } },
        data: { quantidade: 0, lidaEm: null },
      }),
      prisma.notificacao.upsert({
        where: { destinatarioId_chaveAgrupamento: { destinatarioId, chaveAgrupamento } },
        create: { destinatarioId, tipo, link, atorId, chaveAgrupamento },
        update: { quantidade: { increment: 1 }, atorId },
      }),
    ]);
  });
}

// Aviso geral (novo desafio, post em destaque): só clientes com conta ATIVA.
export async function notificarClientesAtivas(base: BaseNotificacao): Promise<void> {
  await emMelhorEsforco(base.tipo, async () => {
    const clientes = await prisma.user.findMany({
      where: { status: "ATIVO", papeis: { some: { papel: "CLIENTE" } } },
      select: { id: true },
    });
    await notificarVarios(
      clientes.map((cliente) => cliente.id),
      base,
    );
  });
}

// Aviso geral com no máximo uma notificação por cliente e chave (ex.: um
// "desafio encerrado" por desafio). Quem já tem volta a não lida e sobe pro
// topo da lista; quem não tem recebe a primeira.
export async function notificarClientesAtivasPorChave({
  tipo,
  link,
  chaveAgrupamento,
}: Omit<BaseNotificacao, "atorId"> & { chaveAgrupamento: string }): Promise<void> {
  await emMelhorEsforco(tipo, async () => {
    exigirLinkInterno(link);
    const clientes = await prisma.user.findMany({
      where: { status: "ATIVO", papeis: { some: { papel: "CLIENTE" } } },
      select: { id: true },
    });
    const ids = clientes.map((cliente) => cliente.id);
    if (ids.length === 0) return;

    await prisma.$transaction([
      prisma.notificacao.updateMany({
        where: { destinatarioId: { in: ids }, chaveAgrupamento },
        data: { tipo, link, quantidade: 1, lidaEm: null, atualizadoEm: new Date() },
      }),
      prisma.notificacao.createMany({
        data: ids.map((destinatarioId) => ({ destinatarioId, tipo, link, chaveAgrupamento })),
        skipDuplicates: true,
      }),
    ]);
  });
}

// Fila de aprovação: quem administra (GESTORA ou ADMIN) com conta ATIVA.
export async function notificarGestao(base: BaseNotificacao): Promise<void> {
  await emMelhorEsforco(base.tipo, async () => {
    const gestao = await prisma.user.findMany({
      where: { status: "ATIVO", papeis: { some: { papel: { in: ["GESTORA", "ADMIN"] } } } },
      select: { id: true },
    });
    await notificarVarios(
      gestao.map((usuario) => usuario.id),
      base,
    );
  });
}
