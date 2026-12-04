import { requererAcessoPainelOuRedirecionar } from "@/lib/auth/requerer-acesso-painel";
import { prisma } from "@/lib/prisma";
import { gerarUrlAssinada as gerarUrlAssinadaItem } from "@/lib/storage/comprovantes-item-desafio";
import { gerarUrlAssinada as gerarUrlAssinadaSurpresa } from "@/lib/storage/comprovantes-surpresa";

// Só entra na fila quem já aceitou o termo: a gestão não vê dados de quem
// ainda não consentiu.
export async function listarPendentes() {
  await requererAcessoPainelOuRedirecionar();

  return prisma.user.findMany({
    where: { status: "PENDENTE", consentimento: { isNot: null } },
    orderBy: { criadoEm: "asc" },
    select: { id: true, name: true, email: true, image: true, criadoEm: true },
  });
}

// Cadastros pendentes que ainda não aceitaram o termo: só a contagem, nunca
// nome, email ou foto.
export async function contarCadastrosSemTermo() {
  await requererAcessoPainelOuRedirecionar();

  return prisma.user.count({
    where: { status: "PENDENTE", consentimento: { is: null } },
  });
}

export async function listarComprovacoesPendentes() {
  await requererAcessoPainelOuRedirecionar();

  const [marcacoesPendentes, participacoesPendentes] = await Promise.all([
    prisma.marcacaoItem.findMany({
      where: { validado: false },
      orderBy: { criadoEm: "asc" },
      include: {
        item: {
          select: {
            descricao: true,
            pontos: true,
            categoria: { select: { desafio: { select: { titulo: true, ativo: true } } } },
          },
        },
        cliente: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.participacaoSurpresa.findMany({
      where: { validado: false },
      orderBy: { criadoEm: "asc" },
      include: {
        desafioSurpresa: {
          select: { titulo: true, pontos: true, desafio: { select: { ativo: true } } },
        },
        cliente: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  const itens = await Promise.all(
    marcacoesPendentes.map(async (marcacao) => ({
      ...marcacao,
      fotoUrl: marcacao.fotoChave ? await gerarUrlAssinadaItem(marcacao.fotoChave) : null,
    })),
  );

  const participacoesSurpresa = await Promise.all(
    participacoesPendentes.map(async (participacao) => ({
      ...participacao,
      fotoUrl: participacao.fotoChave
        ? await gerarUrlAssinadaSurpresa(participacao.fotoChave)
        : null,
    })),
  );

  return { itens, participacoesSurpresa };
}
