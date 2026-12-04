"use server";

import { agendarNotificacao } from "@/lib/notificacoes/agendar";
import { notificar } from "@/lib/notificacoes/notificar";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requererAcessoPainel } from "@/lib/auth/requerer-acesso-painel";
import { apagarObjetoEmMelhorEsforco } from "@/lib/storage/objetos";
import {
  verificarConquistasBonus,
  verificarConquistasRankingSemanal,
} from "@/lib/desafios/conquistas";
import { AppError, executarAction } from "@/lib/actions/executar-action";

// Aprovar/rejeitar só vale para quem está na fila: conta PENDENTE que já
// aceitou o termo (mesmo critério de listarPendentes).
async function garantirContaNaFila(userId: string) {
  const conta = await prisma.user.findUnique({
    where: { id: userId },
    select: { status: true, consentimento: { select: { id: true } } },
  });

  if (!conta || conta.status !== "PENDENTE") {
    throw new AppError("Essa conta não está mais aguardando aprovação.");
  }
  if (!conta.consentimento) {
    throw new AppError("Esta conta ainda não aceitou o termo de consentimento.");
  }
}

export async function aprovarConta(userId: string) {
  return executarAction(async () => {
    const session = await requererAcessoPainel();
    await garantirContaNaFila(userId);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          status: "ATIVO",
          aprovadoPor: session.user.id,
          aprovadoEm: new Date(),
        },
      }),
      prisma.usuarioPapel.upsert({
        where: { userId_papel: { userId, papel: "CLIENTE" } },
        create: { userId, papel: "CLIENTE" },
        update: {},
      }),
    ]);

    revalidatePath("/painel/aprovacoes");
  });
}

export async function rejeitarConta(userId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();
    await garantirContaNaFila(userId);

    await prisma.user.delete({ where: { id: userId } });

    revalidatePath("/painel/aprovacoes");
  });
}

export async function aprovarMarcacaoItem(marcacaoId: string) {
  return executarAction(async () => {
    const session = await requererAcessoPainel();

    const marcacao = await prisma.marcacaoItem.findUniqueOrThrow({
      where: { id: marcacaoId },
      include: { item: { include: { categoria: true } } },
    });

    if (marcacao.validado) {
      throw new AppError("Essa marcação já foi aprovada");
    }

    await prisma.marcacaoItem.update({
      where: { id: marcacaoId },
      data: {
        validado: true,
        validadoPor: session.user.id,
        validadoEm: new Date(),
        fotoChave: null,
      },
    });

    if (marcacao.fotoChave) {
      await apagarObjetoEmMelhorEsforco(
        marcacao.fotoChave,
        "aprovarMarcacaoItem",
      );
    }

    const desafioId = marcacao.item.categoria.desafioId;
    await verificarConquistasBonus(marcacao.clienteId, desafioId, marcacao.data);
    await verificarConquistasRankingSemanal(desafioId, marcacao.data);

    const clienteAprovadaId = marcacao.clienteId;
    agendarNotificacao(() =>
      notificar({ destinatarioId: clienteAprovadaId, tipo: "FOTO_DESAFIO_APROVADA", link: "/cliente/desafios" }),
    );

    revalidatePath("/painel/aprovacoes");
    revalidatePath("/cliente/desafios");
  });
}

export async function rejeitarMarcacaoItem(marcacaoId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();

    const marcacao = await prisma.marcacaoItem.findUniqueOrThrow({
      where: { id: marcacaoId },
    });

    await prisma.marcacaoItem.delete({ where: { id: marcacaoId } });

    if (marcacao.fotoChave) {
      await apagarObjetoEmMelhorEsforco(
        marcacao.fotoChave,
        "rejeitarMarcacaoItem",
      );
    }

    const clienteRejeitadaId = marcacao.clienteId;
    agendarNotificacao(() =>
      notificar({ destinatarioId: clienteRejeitadaId, tipo: "FOTO_DESAFIO_REJEITADA", link: "/cliente/desafios" }),
    );

    revalidatePath("/painel/aprovacoes");
    revalidatePath("/cliente/desafios");
  });
}
