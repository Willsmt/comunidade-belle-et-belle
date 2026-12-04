import Link from "next/link";
import { Trophy } from "lucide-react";
import type { DesafioAnterior } from "./queries";
import { AvatarPessoa } from "@/components/avatar-pessoa";
import { Card, CardContent } from "@/components/ui/card";

const MEDALHA: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export function DesafiosAnteriores({
  desafios,
  mostrarTitulo = true,
  verTodos = false,
}: {
  desafios: DesafioAnterior[];
  mostrarTitulo?: boolean;
  verTodos?: boolean;
}) {
  if (desafios.length === 0) {
    return null;
  }

  return (
    <section aria-label="Desafios anteriores" className="mt-8">
      {mostrarTitulo && (
        <h2 className="flex items-center gap-1.5 font-heading text-lg text-foreground">
          <Trophy className="size-4 text-primary" />
          Desafios anteriores
        </h2>
      )}

      <ul className="mt-2 flex flex-col gap-4">
        {desafios.map((desafio) => (
          <li key={desafio.id}>
            <Card>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-col">
                  <h3 className="font-heading text-base text-foreground">{desafio.titulo}</h3>
                  <span className="text-xs text-muted-foreground">
                    {desafio.dataInicio.toLocaleDateString("pt-BR")} –{" "}
                    {desafio.dataFim.toLocaleDateString("pt-BR")}
                  </span>
                </div>

                <ol aria-label={`Pódio de ${desafio.titulo}`} className="flex flex-col gap-1.5">
                  {desafio.podio.map((linha) => (
                    <li
                      key={linha.clienteId}
                      className={
                        linha.voce
                          ? "flex items-center gap-2 rounded-lg bg-secondary px-3 py-1.5 text-sm text-secondary-foreground"
                          : "flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-foreground"
                      }
                    >
                      <span className="w-10 font-heading text-xs text-muted-foreground">
                        <span aria-hidden="true">{MEDALHA[linha.posicao]} </span>
                        {linha.posicao}º
                      </span>
                      <AvatarPessoa nome={linha.nome} fotoUrl={linha.fotoUrl} />
                      <span className="flex-1 font-medium">
                        {linha.voce ? (
                          "Você"
                        ) : (
                          <Link href={`/perfil/${linha.clienteId}`} className="hover:underline">
                            {linha.nome}
                          </Link>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">{linha.pontos} pts</span>
                    </li>
                  ))}
                </ol>

                {desafio.minhaPosicao && (
                  <p className="text-sm text-muted-foreground">
                    Você ficou em {desafio.minhaPosicao.posicao}º de {desafio.participantes}, com{" "}
                    {desafio.minhaPosicao.pontos} pts.
                  </p>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      {verTodos && (
        <Link
          href="/cliente/desafios/anteriores"
          className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
        >
          Ver todos os desafios anteriores
        </Link>
      )}
    </section>
  );
}
