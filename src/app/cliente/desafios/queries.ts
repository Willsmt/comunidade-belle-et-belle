import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { obterDataDeHoje } from "@/lib/hoje";
import { gerarUrlAssinada } from "@/lib/storage/jornada-desafio";
import { gerarUrlAssinadaCacheavel as gerarUrlAssinadaPerfil } from "@/lib/storage/perfil";
import { nomeParaExibicao } from "@/lib/nome-exibicao";
import { calcularPontuacao, comPosicoes } from "@/lib/desafios/pontuacao";

function calcularSemanaAtual(dataInicio: Date, hoje: Date) {
  const diffDias = Math.floor(
    (hoje.getTime() - dataInicio.getTime()) / (1000 * 60 * 60 * 24),
  );
  const numeroSemana = Math.floor(diffDias / 7);
  const inicioSemana = new Date(dataInicio);
  inicioSemana.setUTCDate(inicioSemana.getUTCDate() + numeroSemana * 7);
  const fimSemana = new Date(inicioSemana);
  fimSemana.setUTCDate(fimSemana.getUTCDate() + 6);
  return { inicioSemana, fimSemana };
}

const selecaoPessoaComFoto = {
  id: true,
  name: true,
  image: true,
  perfil: { select: { fotoChave: true } },
} as const;

type PessoaComFoto = {
  image: string | null;
  perfil: { fotoChave: string | null } | null;
};

// Foto de perfil própria (URL assinada cacheável) com fallback pro image do Google.
async function fotoUrlDePessoa(pessoa: PessoaComFoto) {
  return pessoa.perfil?.fotoChave
    ? await gerarUrlAssinadaPerfil(pessoa.perfil.fotoChave)
    : (pessoa.image ?? null);
}

type LinhaComPessoa = {
  clienteId: string;
  pontos: number;
  posicao: number;
  pessoa: PessoaComFoto & { name: string | null };
};

async function montarLinhasRanking(linhas: LinhaComPessoa[]) {
  return Promise.all(
    linhas.map(async ({ clienteId, pontos, posicao, pessoa }) => ({
      clienteId,
      nome: nomeParaExibicao(pessoa.name),
      pontos,
      posicao,
      fotoUrl: await fotoUrlDePessoa(pessoa),
    })),
  );
}

export type LinhaRanking = Awaited<ReturnType<typeof montarLinhasRanking>>[number];

// Pontos e ordem vêm da fonte oficial (calcularPontuacao); aqui só se
// acrescentam nome, foto e posição de competição (empate divide: 1, 1, 3).
async function calcularRanking(
  desafioId: string,
  periodo?: { inicio: Date; fim: Date },
): Promise<LinhaRanking[]> {
  const pontuacao = await calcularPontuacao(desafioId, periodo);

  if (pontuacao.length === 0) {
    return [];
  }

  const pessoas = await prisma.user.findMany({
    where: { id: { in: pontuacao.map((linha) => linha.clienteId) } },
    select: selecaoPessoaComFoto,
  });
  const pessoaPorId = new Map(pessoas.map((pessoa) => [pessoa.id, pessoa]));

  // Conta apagada entre as duas consultas: a linha sai do ranking em vez de
  // aparecer sem dono. Posições são calculadas depois, sem buraco.
  const linhasComPessoa = pontuacao.flatMap((linha) => {
    const pessoa = pessoaPorId.get(linha.clienteId);
    return pessoa ? [{ ...linha, pessoa }] : [];
  });

  return montarLinhasRanking(comPosicoes(linhasComPessoa));
}

// Ranking final de um desafio encerrado: o resultado congelado no
// encerramento (mesma fonte do histórico, pódio e emblemas). Sem resultado
// congelado (ninguém pontuou ou desafio anterior ao backfill), calcula na hora.
async function obterRankingFinal(desafioId: string): Promise<LinhaRanking[]> {
  const resultados = await prisma.resultadoDesafio.findMany({
    where: { desafioId },
    orderBy: [{ posicao: "asc" }, { clienteId: "asc" }],
    select: {
      clienteId: true,
      posicao: true,
      pontos: true,
      cliente: { select: selecaoPessoaComFoto },
    },
  });

  if (resultados.length === 0) {
    return calcularRanking(desafioId);
  }

  return montarLinhasRanking(
    resultados.map(({ cliente, ...linha }) => ({ ...linha, pessoa: cliente })),
  );
}

export async function obterDesafioAtivoParaCliente() {
  const session = await auth();

  if (!session?.user?.id) {
    throw new Error("Sessão inválida");
  }

  const desafio = await prisma.desafio.findFirst({
    where: { ativo: true },
    include: {
      categorias: {
        orderBy: { nome: "asc" },
        include: {
          itens: { orderBy: { descricao: "asc" } },
        },
      },
      desafiosSurpresa: {
        orderBy: { criadoEm: "desc" },
        include: {
          participacoes: {
            where: { clienteId: session.user.id },
          },
        },
      },
    },
  });

  if (!desafio) {
    return null;
  }

  const hoje = obterDataDeHoje();
  const { inicioSemana, fimSemana } = calcularSemanaAtual(desafio.dataInicio, hoje);

  const [marcacoesHoje, rankingSemanal, rankingGeral, jornada] = await Promise.all([
    prisma.marcacaoItem.findMany({
      where: {
        clienteId: session.user.id,
        data: hoje,
        item: { categoria: { desafioId: desafio.id } },
      },
      select: { itemId: true, validado: true },
    }),
    calcularRanking(desafio.id, { inicio: inicioSemana, fim: fimSemana }),
    calcularRanking(desafio.id),
    prisma.jornadaDesafio.findUnique({
      where: {
        desafioId_clienteId: { desafioId: desafio.id, clienteId: session.user.id },
      },
    }),
  ]);

  const fotoAntesUrl = jornada?.fotoAntesChave
    ? await gerarUrlAssinada(jornada.fotoAntesChave)
    : null;
  const fotoDepoisUrl = jornada?.fotoDepoisChave
    ? await gerarUrlAssinada(jornada.fotoDepoisChave)
    : null;

  return {
    desafio,
    itensMarcadosHoje: new Map(
      marcacoesHoje.map((marcacao) => [marcacao.itemId, { validado: marcacao.validado }]),
    ),
    rankingSemanal,
    rankingGeral,
    clienteId: session.user.id,
    fotoAntesUrl,
    fotoDepoisUrl,
  };
}

export async function obterFluxoEncerramento() {
  const session = await auth();

  if (!session?.user?.id) {
    throw new Error("Sessão inválida");
  }

  const desafio = await prisma.desafio.findFirst({
    where: { ativo: false },
    orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
  });

  if (!desafio) {
    return null;
  }

  const clienteId = session.user.id;

  const [jornada, rankingGeral] = await Promise.all([
    prisma.jornadaDesafio.findUnique({
      where: { desafioId_clienteId: { desafioId: desafio.id, clienteId } },
    }),
    obterRankingFinal(desafio.id),
  ]);

  const fotoAntesUrl = jornada?.fotoAntesChave
    ? await gerarUrlAssinada(jornada.fotoAntesChave)
    : null;
  const fotoDepoisUrl = jornada?.fotoDepoisChave
    ? await gerarUrlAssinada(jornada.fotoDepoisChave)
    : null;

  return {
    desafio,
    clienteId,
    avisoVisto: jornada?.avisoEncerramentoVisto ?? false,
    reflexaoMudou: jornada?.reflexaoMudou ?? null,
    reflexaoOrgulho: jornada?.reflexaoOrgulho ?? null,
    reflexaoContinuar: jornada?.reflexaoContinuar ?? null,
    fotoAntesUrl,
    fotoDepoisUrl,
    rankingGeral,
  };
}

export const DESAFIOS_POR_PAGINA = 10;

function filtroDesafiosAnteriores(excluirDesafioId?: string) {
  return {
    ativo: false,
    resultados: { some: {} },
    ...(excluirDesafioId ? { id: { not: excluirDesafioId } } : {}),
  };
}

export function contarDesafiosAnteriores(excluirDesafioId?: string) {
  return prisma.desafio.count({ where: filtroDesafiosAnteriores(excluirDesafioId) });
}

// Histórico a partir do resultado congelado no encerramento (ResultadoDesafio),
// nunca recalculado. Desafio sem ninguém pontuando não entra.
export async function listarDesafiosAnteriores(
  excluirDesafioId?: string,
  { limite = DESAFIOS_POR_PAGINA, pagina = 1 }: { limite?: number; pagina?: number } = {},
) {
  const session = await auth();

  if (!session?.user?.id) {
    throw new Error("Sessão inválida");
  }

  const clienteId = session.user.id;

  const desafios = await prisma.desafio.findMany({
    where: filtroDesafiosAnteriores(excluirDesafioId),
    orderBy: [{ dataFim: "desc" }, { id: "desc" }],
    skip: (pagina - 1) * limite,
    take: limite,
    select: {
      id: true,
      titulo: true,
      dataInicio: true,
      dataFim: true,
      _count: { select: { resultados: true } },
      resultados: {
        where: { posicao: { lte: 3 } },
        orderBy: [{ posicao: "asc" }, { clienteId: "asc" }],
        select: { posicao: true, pontos: true, cliente: { select: selecaoPessoaComFoto } },
      },
    },
  });

  if (desafios.length === 0) {
    return [];
  }

  const minhas = await prisma.resultadoDesafio.findMany({
    where: { clienteId, desafioId: { in: desafios.map((desafio) => desafio.id) } },
    select: { desafioId: true, posicao: true, pontos: true },
  });
  const minhaPorDesafio = new Map(
    minhas.map((linha) => [linha.desafioId, { posicao: linha.posicao, pontos: linha.pontos }]),
  );

  return Promise.all(
    desafios.map(async (desafio) => ({
      id: desafio.id,
      titulo: desafio.titulo,
      dataInicio: desafio.dataInicio,
      dataFim: desafio.dataFim,
      participantes: desafio._count.resultados,
      minhaPosicao: minhaPorDesafio.get(desafio.id) ?? null,
      podio: await Promise.all(
        desafio.resultados.map(async (linha) => ({
          clienteId: linha.cliente.id,
          nome: nomeParaExibicao(linha.cliente.name),
          posicao: linha.posicao,
          pontos: linha.pontos,
          voce: linha.cliente.id === clienteId,
          fotoUrl: await fotoUrlDePessoa(linha.cliente),
        })),
      ),
    })),
  );
}

export type DesafioAnterior = Awaited<ReturnType<typeof listarDesafiosAnteriores>>[number];
