import { prisma } from "@/lib/prisma";

export type PontuacaoCliente = { clienteId: string; pontos: number };
export type PontuacaoComPosicao = PontuacaoCliente & { posicao: number };

// Fonte oficial da pontuação de um desafio (emblemas de ranking, resultado
// congelado e o ranking exibido em cliente/desafios/queries.ts):
// marcações validadas sempre; desafio surpresa validado só no geral (sem
// período), porque ele não tem semana própria no schema.
export async function calcularPontuacao(
  desafioId: string,
  periodo?: { inicio: Date; fim: Date },
): Promise<PontuacaoCliente[]> {
  const marcacoes = await prisma.marcacaoItem.findMany({
    where: {
      validado: true,
      item: { categoria: { desafioId } },
      ...(periodo ? { data: { gte: periodo.inicio, lte: periodo.fim } } : {}),
    },
    select: { clienteId: true, item: { select: { pontos: true } } },
  });

  const participacoes = periodo
    ? []
    : await prisma.participacaoSurpresa.findMany({
        where: { validado: true, desafioSurpresa: { desafioId } },
        select: { clienteId: true, desafioSurpresa: { select: { pontos: true } } },
      });

  const pontosPorCliente = new Map<string, number>();
  for (const marcacao of marcacoes) {
    pontosPorCliente.set(
      marcacao.clienteId,
      (pontosPorCliente.get(marcacao.clienteId) ?? 0) + marcacao.item.pontos,
    );
  }
  for (const participacao of participacoes) {
    pontosPorCliente.set(
      participacao.clienteId,
      (pontosPorCliente.get(participacao.clienteId) ?? 0) + participacao.desafioSurpresa.pontos,
    );
  }

  // clienteId desempata: ordem determinística entre execuções.
  return [...pontosPorCliente.entries()]
    .map(([clienteId, pontos]) => ({ clienteId, pontos }))
    .sort((a, b) => b.pontos - a.pontos || a.clienteId.localeCompare(b.clienteId));
}

// Posição de competição: empate divide a posição e pula as seguintes (1, 1, 3).
// Preserva os demais campos de cada linha (ex.: dados da pessoa no ranking).
export function comPosicoes<T extends PontuacaoCliente>(
  pontuacao: readonly T[],
): (T & { posicao: number })[] {
  let posicaoAtual = 0;
  return pontuacao.map((linha, indice) => {
    if (indice === 0 || linha.pontos !== pontuacao[indice - 1].pontos) {
      posicaoAtual = indice + 1;
    }
    return { ...linha, posicao: posicaoAtual };
  });
}
