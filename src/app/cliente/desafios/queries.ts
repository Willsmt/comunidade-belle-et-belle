import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { obterDataDeHoje } from "@/lib/hoje";
import { gerarUrlAssinada } from "@/lib/storage/jornada-desafio";
import { gerarUrlAssinadaCacheavel as gerarUrlAssinadaPerfil } from "@/lib/storage/perfil";
import { nomeParaExibicao } from "@/lib/nome-exibicao";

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

async function calcularRanking(desafioId: string, dataInicio?: Date, dataFim?: Date) {
  const ehCalculoSemanal = Boolean(dataInicio && dataFim);

  const selecaoCliente = {
    id: true,
    name: true,
    image: true,
    perfil: { select: { fotoChave: true } },
  } as const;

  const [marcacoes, participacoesSurpresa] = await Promise.all([
    prisma.marcacaoItem.findMany({
      where: {
        validado: true,
        item: { categoria: { desafioId } },
        ...(dataInicio && dataFim ? { data: { gte: dataInicio, lte: dataFim } } : {}),
      },
      orderBy: { id: "asc" },
      include: {
        item: { select: { pontos: true } },
        cliente: { select: selecaoCliente },
      },
    }),
    // Desafios surpresa não têm data/semana própria no schema — contam só
    // pro ranking geral até essa associação ficar definida.
    ehCalculoSemanal
      ? Promise.resolve([])
      : prisma.participacaoSurpresa.findMany({
          where: { validado: true, desafioSurpresa: { desafioId } },
          include: {
            desafioSurpresa: { select: { pontos: true } },
            cliente: { select: selecaoCliente },
          },
        }),
  ]);

  const pontosPorCliente = new Map<
    string,
    { nome: string; pontos: number; image: string | null; fotoChave: string | null }
  >();

  function garantirCliente(
    clienteId: string,
    cliente: {
      name: string | null;
      image: string | null;
      perfil: { fotoChave: string | null } | null;
    },
  ) {
    return (
      pontosPorCliente.get(clienteId) ?? {
        nome: nomeParaExibicao(cliente.name),
        pontos: 0,
        image: cliente.image,
        fotoChave: cliente.perfil?.fotoChave ?? null,
      }
    );
  }

  for (const marcacao of marcacoes) {
    const atual = garantirCliente(marcacao.clienteId, marcacao.cliente);
    atual.pontos += marcacao.item.pontos;
    pontosPorCliente.set(marcacao.clienteId, atual);
  }

  for (const participacao of participacoesSurpresa) {
    const atual = garantirCliente(participacao.clienteId, participacao.cliente);
    atual.pontos += participacao.desafioSurpresa.pontos;
    pontosPorCliente.set(participacao.clienteId, atual);
  }

  const linhas = await Promise.all(
    [...pontosPorCliente.entries()].map(async ([clienteId, dados]) => ({
      clienteId,
      nome: dados.nome,
      pontos: dados.pontos,
      fotoUrl: dados.fotoChave
        ? await gerarUrlAssinadaPerfil(dados.fotoChave)
        : (dados.image ?? null),
    })),
  );

  return linhas.sort((a, b) => b.pontos - a.pontos);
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
    calcularRanking(desafio.id, inicioSemana, fimSemana),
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
    calcularRanking(desafio.id),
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

const selecaoPessoaComFoto = {
  id: true,
  name: true,
  image: true,
  perfil: { select: { fotoChave: true } },
} as const;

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
          fotoUrl: linha.cliente.perfil?.fotoChave
            ? await gerarUrlAssinadaPerfil(linha.cliente.perfil.fotoChave)
            : (linha.cliente.image ?? null),
        })),
      ),
    })),
  );
}

export type DesafioAnterior = Awaited<ReturnType<typeof listarDesafiosAnteriores>>[number];
