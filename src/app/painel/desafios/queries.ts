import { requererAcessoPainelOuRedirecionar } from "@/lib/auth/requerer-acesso-painel";
import { prisma } from "@/lib/prisma";

export async function listarDesafios() {
  await requererAcessoPainelOuRedirecionar();

  const desafios = await prisma.desafio.findMany({
    orderBy: { dataInicio: "desc" },
    include: {
      _count: { select: { categorias: true } },
    },
  });

  // Só o desafio ativo tem botão Encerrar: a confirmação avisa quantas
  // comprovações ainda esperam decisão (depois, só reabrindo para aprovar).
  return Promise.all(
    desafios.map(async (desafio) => ({
      ...desafio,
      comprovacoesPendentes: desafio.ativo ? await contarComprovacoesPendentes(desafio.id) : 0,
    })),
  );
}

async function contarComprovacoesPendentes(desafioId: string) {
  const [itens, surpresas] = await Promise.all([
    prisma.marcacaoItem.count({
      where: { validado: false, item: { categoria: { desafioId } } },
    }),
    prisma.participacaoSurpresa.count({
      where: { validado: false, desafioSurpresa: { desafioId } },
    }),
  ]);
  return itens + surpresas;
}
