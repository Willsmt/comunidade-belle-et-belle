"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requererSessao } from "@/lib/auth/requerer-acesso-painel";
import { executarAction } from "@/lib/actions/executar-action";

// Revalida o link na saída também (defesa em profundidade): só rota interna.
function destinoSeguro(link: string): string {
  return link.startsWith("/") && !link.startsWith("//") && !link.includes("\\")
    ? link
    : "/notificacoes";
}

// Usada pelo sino do header: nunca lança, sem sessão ativa conta 0.
export async function contarNotificacoesNaoLidas(): Promise<number> {
  let destinatarioId: string;
  try {
    destinatarioId = (await requererSessao()).user.id;
  } catch {
    return 0;
  }
  return prisma.notificacao.count({ where: { destinatarioId, lidaEm: null } });
}

export async function abrirNotificacao(notificacaoId: string) {
  const session = await requererSessao();

  const notificacao = await prisma.notificacao.findFirst({
    where: { id: notificacaoId, destinatarioId: session.user.id },
    select: { id: true, link: true, lidaEm: true },
  });
  if (!notificacao) {
    redirect("/notificacoes");
  }

  if (notificacao.lidaEm === null) {
    await prisma.notificacao.update({
      where: { id: notificacao.id },
      data: { lidaEm: new Date() },
    });
  }

  redirect(destinoSeguro(notificacao.link));
}

export async function marcarTodasComoLidas() {
  return executarAction(async () => {
    const session = await requererSessao();
    await prisma.notificacao.updateMany({
      where: { destinatarioId: session.user.id, lidaEm: null },
      data: { lidaEm: new Date() },
    });
    revalidatePath("/notificacoes");
  });
}
