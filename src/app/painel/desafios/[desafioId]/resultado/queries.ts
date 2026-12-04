import { prisma } from "@/lib/prisma";

const pessoa = { select: { id: true, name: true, email: true } } as const;

export async function obterResultadoDesafio(desafioId: string) {
  const desafio = await prisma.desafio.findUnique({
    where: { id: desafioId },
    select: {
      id: true,
      titulo: true,
      dataInicio: true,
      dataFim: true,
      ativo: true,
      resultados: {
        orderBy: [{ posicao: "asc" }, { clienteId: "asc" }],
        select: { posicao: true, pontos: true, cliente: pessoa },
      },
      conquistas: {
        orderBy: { criadoEm: "asc" },
        select: {
          id: true,
          tipo: true,
          referencia: true,
          emblema: { select: { nome: true } },
          cliente: pessoa,
        },
      },
    },
  });

  if (!desafio) return null;

  const [marcacoesValidadas, participacoesSurpresaValidadas] = await Promise.all([
    prisma.marcacaoItem.count({
      where: { validado: true, item: { categoria: { desafioId } } },
    }),
    prisma.participacaoSurpresa.count({
      where: { validado: true, desafioSurpresa: { desafioId } },
    }),
  ]);

  return { ...desafio, marcacoesValidadas, participacoesSurpresaValidadas };
}
