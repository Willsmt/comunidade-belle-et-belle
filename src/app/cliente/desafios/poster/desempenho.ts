import { prisma } from "@/lib/prisma";
import { calcularPontuacao, comPosicoes } from "@/lib/desafios/pontuacao";

const UM_DIA_MS = 24 * 60 * 60 * 1000;
export const MAXIMO_PILULAS_EMBLEMA = 4;
const MAXIMO_CARACTERES_EMBLEMA = 24;

export type EmblemaDoPoster = { nome: string; icone: string | null; vezes: number };

export type DesempenhoNoDesafio = {
  pontos: number;
  // Só no pódio (1º a 3º); fora dele o pôster não mostra posição.
  posicao: { lugar: number; de: number } | null;
  diasAtivos: number;
  totalDias: number;
  itensFeitos: number;
  emblemas: EmblemaDoPoster[];
  emblemasRestantes: number;
};

type ConquistaComEmblema = {
  emblema: { id: string; nome: string; icone: string | null };
};

// Sem nenhuma foto, a fileira de fotos sai do pôster e o desempenho sobe;
// com uma só, a outra caixa mostra "Sem foto".
export function mostrarFileiraDeFotos(fotoAntes: string | null, fotoDepois: string | null) {
  return fotoAntes !== null || fotoDepois !== null;
}

export function totalDiasDoDesafio(dataInicio: Date, dataFim: Date) {
  return Math.max(1, Math.round((dataFim.getTime() - dataInicio.getTime()) / UM_DIA_MS) + 1);
}

function encurtar(texto: string) {
  return texto.length > MAXIMO_CARACTERES_EMBLEMA
    ? `${texto.slice(0, MAXIMO_CARACTERES_EMBLEMA - 1).trimEnd()}…`
    : texto;
}

// O mesmo emblema pode vir mais de uma vez (ex.: campeã de várias semanas):
// vira uma pílula só, com a contagem.
export function agruparEmblemas(conquistas: ConquistaComEmblema[]) {
  const porEmblema = new Map<string, EmblemaDoPoster>();
  for (const { emblema } of conquistas) {
    const existente = porEmblema.get(emblema.id);
    if (existente) {
      existente.vezes += 1;
    } else {
      porEmblema.set(emblema.id, { nome: encurtar(emblema.nome), icone: emblema.icone, vezes: 1 });
    }
  }
  const todos = [...porEmblema.values()];
  return {
    emblemas: todos.slice(0, MAXIMO_PILULAS_EMBLEMA),
    emblemasRestantes: Math.max(0, todos.length - MAXIMO_PILULAS_EMBLEMA),
  };
}

export function montarDesempenho(dados: {
  pontos: number;
  posicao: number | null;
  participantes: number;
  diasAtivos: number;
  totalDias: number;
  itensFeitos: number;
  conquistas: ConquistaComEmblema[];
}): DesempenhoNoDesafio | null {
  const { emblemas, emblemasRestantes } = agruparEmblemas(dados.conquistas);

  // Quem não pontuou nem fez nada não ganha um bloco de zeros no pôster de
  // comemoração: o bloco some e as reflexões sobem.
  if (dados.pontos === 0 && dados.itensFeitos === 0 && emblemas.length === 0) {
    return null;
  }

  const noPodio = dados.posicao !== null && dados.posicao <= 3 && dados.pontos > 0;

  return {
    pontos: dados.pontos,
    posicao: noPodio ? { lugar: dados.posicao!, de: dados.participantes } : null,
    diasAtivos: dados.diasAtivos,
    totalDias: dados.totalDias,
    itensFeitos: dados.itensFeitos,
    emblemas,
    emblemasRestantes,
  };
}

// Pontos e posição: o ResultadoDesafio congelado no encerramento (mesma fonte
// do histórico). Desafio sem resultado congelado (anterior ao backfill)
// calcula na hora pela fonte oficial.
async function obterPontosEPosicao(desafioId: string, clienteId: string) {
  const [minha, participantes] = await Promise.all([
    prisma.resultadoDesafio.findUnique({
      where: { desafioId_clienteId: { desafioId, clienteId } },
      select: { pontos: true, posicao: true },
    }),
    prisma.resultadoDesafio.count({ where: { desafioId } }),
  ]);

  if (participantes > 0) {
    return { pontos: minha?.pontos ?? 0, posicao: minha?.posicao ?? null, participantes };
  }

  const ranking = comPosicoes(await calcularPontuacao(desafioId));
  const linha = ranking.find((item) => item.clienteId === clienteId);
  return {
    pontos: linha?.pontos ?? 0,
    posicao: linha?.posicao ?? null,
    participantes: ranking.length,
  };
}

export async function obterDesempenhoNoDesafio(
  desafio: { id: string; dataInicio: Date; dataFim: Date },
  clienteId: string,
) {
  const [pontosEPosicao, marcacoes, conquistas] = await Promise.all([
    obterPontosEPosicao(desafio.id, clienteId),
    prisma.marcacaoItem.findMany({
      where: { clienteId, validado: true, item: { categoria: { desafioId: desafio.id } } },
      select: { data: true },
    }),
    prisma.conquista.findMany({
      where: { clienteId, desafioId: desafio.id },
      orderBy: [{ criadoEm: "asc" }, { id: "asc" }],
      select: { emblema: { select: { id: true, nome: true, icone: true } } },
    }),
  ]);

  // Dias ativos contam só dentro do período, para "X de Y dias" nunca passar de Y
  // (um desafio pode seguir ativo depois da dataFim).
  const inicio = desafio.dataInicio.getTime();
  const fim = desafio.dataFim.getTime();
  const diasAtivos = new Set(
    marcacoes
      .map((marcacao) => marcacao.data.getTime())
      .filter((dia) => dia >= inicio && dia <= fim),
  ).size;

  return montarDesempenho({
    ...pontosEPosicao,
    diasAtivos,
    totalDias: totalDiasDoDesafio(desafio.dataInicio, desafio.dataFim),
    itensFeitos: marcacoes.length,
    conquistas,
  });
}
