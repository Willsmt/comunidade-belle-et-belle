import { prisma } from "@/lib/prisma";
import { requererAcessoPainelOuRedirecionar } from "@/lib/auth/requerer-acesso-painel";

const pessoa = { select: { id: true, name: true, email: true } } as const;

type RegraParaDescrever = {
  id: string;
  tipo: "LIMIAR_DIARIO" | "COMBO" | "CATEGORIA_COMPLETA";
  limiarItens: number | null;
  categoriaId: string | null;
  itensCombo: { descricao: string }[];
};

// Conquista BONUS guarda o id da RegraBonus em `referencia`: no relatório vira
// um resumo da regra. Regra removida depois → null (o badge fica só "Bônus").
function descreverRegraBonus(
  regra: RegraParaDescrever | undefined,
  categorias: { id: string; nome: string }[],
) {
  if (!regra) return null;
  if (regra.tipo === "LIMIAR_DIARIO") {
    return regra.limiarItens === null ? null : `${regra.limiarItens} itens no dia`;
  }
  if (regra.tipo === "COMBO") {
    return `Combo (${regra.itensCombo.map((item) => item.descricao).join(" + ")})`;
  }
  const categoria = categorias.find((c) => c.id === regra.categoriaId);
  return categoria ? `Categoria "${categoria.nome}"` : null;
}

// Conquista RANKING_SEMANAL guarda "semana-<n>" (n a partir de 0) em
// `referencia`: no relatório vira "Semana n+1". Fora do formato → null.
function descreverSemana(referencia: string | null) {
  const semana = referencia?.match(/^semana-(\d+)$/);
  return semana ? `Semana ${Number(semana[1]) + 1}` : null;
}

export async function obterResultadoDesafio(desafioId: string) {
  await requererAcessoPainelOuRedirecionar();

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
      regrasBonus: {
        select: {
          id: true,
          tipo: true,
          limiarItens: true,
          categoriaId: true,
          itensCombo: { select: { descricao: true }, orderBy: { descricao: "asc" } },
        },
      },
      categorias: { select: { id: true, nome: true } },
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

  const { regrasBonus, categorias, conquistas, ...resto } = desafio;
  return {
    ...resto,
    conquistas: conquistas.map(({ referencia, ...conquista }) => ({
      ...conquista,
      detalhe:
        conquista.tipo === "BONUS"
          ? descreverRegraBonus(
              regrasBonus.find((regra) => regra.id === referencia),
              categorias,
            )
          : conquista.tipo === "RANKING_SEMANAL"
            ? descreverSemana(referencia)
            : null,
    })),
    marcacoesValidadas,
    participacoesSurpresaValidadas,
  };
}
