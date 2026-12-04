import Link from "next/link";
import { notFound } from "next/navigation";
import { obterResultadoDesafio } from "./queries";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requererAcessoPainelOuRedirecionar } from "@/lib/auth/requerer-acesso-painel";

const ROTULO_TIPO = {
  RANKING_SEMANAL: "Ranking semanal",
  RANKING_GERAL: "Campeã geral",
  BONUS: "Bônus",
} as const;

function nomeDe(cliente: { name: string | null; email: string | null }) {
  return cliente.name ?? cliente.email ?? "Cliente";
}

export default async function ResultadoDesafioPage({
  params,
}: {
  params: Promise<{ desafioId: string }>;
}) {
  await requererAcessoPainelOuRedirecionar();

  const { desafioId } = await params;
  const resultado = await obterResultadoDesafio(desafioId);

  if (!resultado) {
    notFound();
  }

  const resumo = [
    { rotulo: "Participantes", valor: resultado.resultados.length },
    { rotulo: "Marcações validadas", valor: resultado.marcacoesValidadas },
    { rotulo: "Surpresas validadas", valor: resultado.participacoesSurpresaValidadas },
  ];

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6">
      <Link href="/painel/desafios" className="text-sm font-medium text-primary hover:underline">
        ← Desafios
      </Link>

      <div className="mt-2 flex items-center justify-between gap-2">
        <h1 className="font-heading text-2xl text-foreground">{resultado.titulo}</h1>
        <Badge variant={resultado.ativo ? "secondary" : "outline"}>
          {resultado.ativo ? "Ativo" : "Encerrado"}
        </Badge>
      </div>
      <span className="text-xs text-muted-foreground">
        {resultado.dataInicio.toLocaleDateString("pt-BR")} –{" "}
        {resultado.dataFim.toLocaleDateString("pt-BR")}
      </span>

      {resultado.ativo ? (
        <p className="mt-6 text-sm text-muted-foreground">
          Este desafio ainda está em andamento. O resultado é congelado quando ele for encerrado.
        </p>
      ) : (
        <>
          <ul className="mt-6 grid grid-cols-3 gap-2">
            {resumo.map((item) => (
              <li key={item.rotulo}>
                <Card>
                  <CardContent className="flex flex-col items-center gap-1 text-center">
                    <span className="font-heading text-xl text-foreground">{item.valor}</span>
                    <span className="text-xs text-muted-foreground">{item.rotulo}</span>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>

          <h2 className="mt-6 font-heading text-lg text-foreground">Classificação final</h2>
          {resultado.resultados.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Ninguém pontuou neste desafio.</p>
          ) : (
            <ol aria-label="Classificação final" className="mt-2 flex flex-col gap-2">
              {resultado.resultados.map((linha) => (
                <li
                  key={linha.cliente.id}
                  className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 ${
                    linha.posicao <= 3 ? "bg-primary/10" : "bg-muted"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 font-heading text-base text-foreground">
                      {linha.posicao}º
                    </span>
                    <Link
                      href={`/perfil/${linha.cliente.id}`}
                      className="text-sm text-foreground hover:underline"
                    >
                      {nomeDe(linha.cliente)}
                    </Link>
                  </div>
                  <span className="text-sm font-medium text-foreground">{linha.pontos} pts</span>
                </li>
              ))}
            </ol>
          )}

          <h2 className="mt-6 font-heading text-lg text-foreground">Emblemas concedidos</h2>
          {resultado.conquistas.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Nenhum emblema concedido neste desafio.
            </p>
          ) : (
            <ul aria-label="Emblemas concedidos" className="mt-2 flex flex-col gap-2">
              {resultado.conquistas.map((conquista) => (
                <li
                  key={conquista.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2"
                >
                  <div className="flex flex-col">
                    <span className="text-sm text-foreground">{nomeDe(conquista.cliente)}</span>
                    <span className="text-xs text-muted-foreground">{conquista.emblema.nome}</span>
                  </div>
                  <Badge variant="secondary">
                    {ROTULO_TIPO[conquista.tipo]}
                    {conquista.referencia ? ` · ${conquista.referencia}` : ""}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
