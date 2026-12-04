import { prisma } from "@/lib/prisma";
import { requererSessaoOuRedirecionar } from "@/lib/auth/requerer-acesso-painel";

export const LIMITE_NOTIFICACOES = 30;

// Só as da própria sessão: o destinatário vem do gate, não de quem chama.
export async function listarNotificacoes() {
  const session = await requererSessaoOuRedirecionar();

  return prisma.notificacao.findMany({
    where: { destinatarioId: session.user.id },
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
