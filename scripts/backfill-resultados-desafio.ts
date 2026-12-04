// Congela o resultado (ResultadoDesafio) dos desafios encerrados antes da R2.
// Simulação por padrão. Para gravar: --aplicar --host=<host do DATABASE_URL>.
// Nunca altera Conquista: divergências de emblema são só relatadas.
import "dotenv/config";

const args = process.argv.slice(2);
const aplicar = args.includes("--aplicar");
const hostEsperado = args.find((a) => a.startsWith("--host="))?.slice("--host=".length);

function destino() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definido.");
  const { host, pathname } = new URL(url);
  return { host, banco: pathname.replace(/^\//, "") };
}

async function main() {
  const { host, banco } = destino();
  console.log(`Banco: ${banco} @ ${host}`);
  console.log(`Modo: ${aplicar ? "APLICAR" : "simulação (nada será gravado)"}\n`);

  if (aplicar && hostEsperado !== host) {
    throw new Error(`--host não confere (recebido: ${hostEsperado ?? "nenhum"}, banco: ${host}). Abortado.`);
  }

  const { prisma } = await import("@/lib/prisma");
  const { calcularPontuacao, comPosicoes } = await import("@/lib/desafios/pontuacao");

  try {
    const desafios = await prisma.desafio.findMany({
      where: { ativo: false },
      orderBy: { dataFim: "asc" },
      select: {
        id: true,
        titulo: true,
        emblemaRankingGeralId: true,
        _count: { select: { resultados: true } },
        conquistas: { where: { tipo: "RANKING_GERAL" }, select: { clienteId: true } },
      },
    });

    if (desafios.length === 0) {
      console.log("Nenhum desafio encerrado.");
      return;
    }

    const relatorio = [];
    let gravados = 0;

    for (const desafio of desafios) {
      if (desafio._count.resultados > 0) {
        relatorio.push({ desafio: desafio.titulo, situacao: "já congelado (pulado)" });
        continue;
      }

      const classificacao = comPosicoes(await calcularPontuacao(desafio.id));
      if (classificacao.length === 0) {
        relatorio.push({ desafio: desafio.titulo, situacao: "sem participantes (nada a gravar)" });
        continue;
      }
      const campeas = classificacao.filter((l) => l.posicao === 1 && l.pontos > 0).map((l) => l.clienteId);
      const comEmblema = desafio.conquistas.map((c) => c.clienteId);

      const ids = [...new Set([...campeas, ...comEmblema])];
      const nomes = new Map(
        (await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }))
          .map((u) => [u.id, u.name ?? u.id]),
      );
      const nome = (id: string) => nomes.get(id) ?? id;

      const divergente =
        campeas.length !== comEmblema.length || campeas.some((id) => !comEmblema.includes(id));

      relatorio.push({
        desafio: desafio.titulo,
        situacao: aplicar ? "gravado" : "seria gravado",
        participantes: classificacao.length,
        "campeã(s) pelo cálculo": campeas.map(nome).join(", ") || "—",
        "emblema RANKING_GERAL": comEmblema.map(nome).join(", ") || "—",
        divergencia: !desafio.emblemaRankingGeralId
          ? "sem emblema configurado"
          : divergente
            ? "SIM"
            : "não",
      });

      if (aplicar) {
        await prisma.$transaction([
          prisma.resultadoDesafio.deleteMany({ where: { desafioId: desafio.id } }),
          prisma.resultadoDesafio.createMany({
            data: classificacao.map(({ clienteId, pontos, posicao }) => ({
              desafioId: desafio.id,
              clienteId,
              pontos,
              posicao,
            })),
          }),
        ]);
        gravados++;
      }
    }

    console.table(relatorio);
    if (aplicar) console.log(`\n${gravados} desafio(s) gravado(s).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
