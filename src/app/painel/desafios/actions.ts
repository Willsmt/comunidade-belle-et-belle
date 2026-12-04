"use server";

import { agendarNotificacao } from "@/lib/notificacoes/agendar";
import {
  notificarClientesAtivas,
  notificarClientesAtivasPorChave,
} from "@/lib/notificacoes/notificar";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requererAcessoPainel } from "@/lib/auth/requerer-acesso-painel";
import {
  verificarConquistaRankingGeral,
  verificarConquistasRankingSemanal,
} from "@/lib/desafios/conquistas";
import { calcularPontuacao, comPosicoes } from "@/lib/desafios/pontuacao";
import { AppError, executarAction } from "@/lib/actions/executar-action";

function parseEmblemaIdOpcional(formData: FormData, campo: string) {
  const valor = formData.get(campo);
  return typeof valor === "string" && valor.trim() !== "" ? valor : null;
}

export async function criarDesafio(formData: FormData) {
  return executarAction(async () => {
    await requererAcessoPainel();

    const titulo = formData.get("titulo");
    const fraseMotivacional = formData.get("fraseMotivacional");
    const dataInicio = formData.get("dataInicio");
    const dataFim = formData.get("dataFim");
    const emblemaRankingSemanalId = parseEmblemaIdOpcional(formData, "emblemaRankingSemanalId");
    const emblemaRankingGeralId = parseEmblemaIdOpcional(formData, "emblemaRankingGeralId");

    if (typeof titulo !== "string" || titulo.trim() === "") {
      throw new AppError("Informe o título do desafio");
    }
    if (typeof dataInicio !== "string" || dataInicio === "") {
      throw new AppError("Informe a data de início");
    }
    if (typeof dataFim !== "string" || dataFim === "") {
      throw new AppError("Informe a data de fim");
    }

    const desafioAtivo = await prisma.desafio.findFirst({ where: { ativo: true } });
    if (desafioAtivo) {
      throw new AppError(
        `Já existe um desafio ativo (${desafioAtivo.titulo}). Encerre-o antes de criar um novo.`,
      );
    }

    await prisma.desafio.create({
      data: {
        titulo,
        fraseMotivacional:
          typeof fraseMotivacional === "string" && fraseMotivacional.trim() !== ""
            ? fraseMotivacional
            : null,
        dataInicio: new Date(dataInicio),
        dataFim: new Date(dataFim),
        ativo: true,
        emblemaRankingSemanalId,
        emblemaRankingGeralId,
      },
    });

    agendarNotificacao(() =>
      notificarClientesAtivas({ tipo: "NOVO_DESAFIO", link: "/cliente/desafios" }),
    );

    revalidatePath("/painel/desafios");
  });
}

export async function encerrarDesafio(desafioId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();

    // Notifica só na transição ativo → encerrado: encerrar de novo é idempotente e silencioso.
    const estadoAnterior = await prisma.desafio.findUnique({
      where: { id: desafioId },
      select: { ativo: true },
    });

    const classificacao = comPosicoes(await calcularPontuacao(desafioId));

    await prisma.$transaction([
      prisma.desafio.update({
        where: { id: desafioId },
        data: { ativo: false },
      }),
      prisma.resultadoDesafio.deleteMany({ where: { desafioId } }),
      prisma.resultadoDesafio.createMany({
        data: classificacao.map(({ clienteId, pontos, posicao }) => ({
          desafioId,
          clienteId,
          pontos,
          posicao,
        })),
      }),
    ]);

    await verificarConquistasRankingSemanal(desafioId);
    await verificarConquistaRankingGeral(desafioId);

    if (estadoAnterior?.ativo) {
      // Um aviso por desafio: reencerrar (depois de reabrir) reaviva o mesmo.
      agendarNotificacao(() =>
        notificarClientesAtivasPorChave({
          tipo: "DESAFIO_ENCERRADO",
          link: "/cliente/desafios",
          chaveAgrupamento: `desafio-encerrado:${desafioId}`,
        }),
      );
    }

    revalidatePath("/painel/desafios");
  });
}

export async function reabrirDesafio(desafioId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();

    const desafioAtivo = await prisma.desafio.findFirst({ where: { ativo: true } });
    if (desafioAtivo && desafioAtivo.id !== desafioId) {
      throw new AppError(
        `Já existe um desafio ativo (${desafioAtivo.titulo}). Encerre-o antes de reabrir outro.`,
      );
    }

    await prisma.$transaction([
      prisma.desafio.update({
        where: { id: desafioId },
        data: { ativo: true },
      }),
      prisma.resultadoDesafio.deleteMany({ where: { desafioId } }),
      // O card "O desafio terminou!" volta a aparecer no próximo encerramento.
      prisma.jornadaDesafio.updateMany({
        where: { desafioId },
        data: { avisoEncerramentoVisto: false },
      }),
    ]);

    revalidatePath("/painel/desafios");
  });
}
