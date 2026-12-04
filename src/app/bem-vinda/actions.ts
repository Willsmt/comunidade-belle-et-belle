"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { VERSAO_TERMO_ATUAL } from "@/lib/consentimento/versao-termo";
import { AppError, executarAction } from "@/lib/actions/executar-action";
import { agendarNotificacao } from "@/lib/notificacoes/agendar";
import { notificarGestao } from "@/lib/notificacoes/notificar";

export async function aceitarTermo() {
  return executarAction(async () => {
    const session = await auth();

    if (!session?.user?.id) {
      throw new AppError("Sessão inválida");
    }
    const userId = session.user.id;

    // Só o primeiro aceite conclui o cadastro: aceitar uma versão nova do
    // termo não deve avisar a gestão de novo.
    const consentimentoAnterior = await prisma.consentimento.findUnique({
      where: { userId },
      select: { userId: true },
    });

    await prisma.consentimento.upsert({
      where: { userId },
      create: { userId, versaoTermo: VERSAO_TERMO_ATUAL },
      update: { versaoTermo: VERSAO_TERMO_ATUAL, aceitoEm: new Date() },
    });

    if (!consentimentoAnterior) {
      agendarNotificacao(async () => {
        const usuario = await prisma.user.findUnique({
          where: { id: userId },
          select: { status: true },
        });
        if (usuario?.status !== "PENDENTE") return;
        await notificarGestao({
          tipo: "CONTA_AGUARDANDO_APROVACAO",
          link: "/painel/aprovacoes",
          atorId: userId,
        });
      });
    }

    return { ok: true as const };
  });
}
