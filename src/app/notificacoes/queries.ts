import { prisma } from "@/lib/prisma";

export const LIMITE_NOTIFICACOES = 30;

export async function listarNotificacoes(destinatarioId: string) {
  return prisma.notificacao.findMany({
    where: { destinatarioId },
    // id desempata atualizações no mesmo milissegundo (ordem determinística).
    orderBy: [{ atualizadoEm: "desc" }, { id: "desc" }],
    take: LIMITE_NOTIFICACOES,
    select: {
      id: true,
      tipo: true,
      quantidade: true,
      lidaEm: true,
      atualizadoEm: true,
      ator: { select: { name: true } },
    },
  });
}
