import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { podeAcessarDesafiosCliente } from "@/lib/auth/pode-acessar-painel";
import {
  contarDesafiosAnteriores,
  DESAFIOS_POR_PAGINA,
  listarDesafiosAnteriores,
} from "../queries";
import { DesafiosAnteriores } from "../desafios-anteriores";

const ROTA = "/cliente/desafios/anteriores";

function lerPagina(valor: string | string[] | undefined) {
  const numero = typeof valor === "string" ? Number(valor) : NaN;
  return Number.isInteger(numero) && numero >= 1 ? numero : 1;
}

export default async function DesafiosAnterioresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await auth();
  if (!session?.user || !podeAcessarDesafiosCliente(session.user.papeis)) {
    redirect("/");
  }

  const total = await contarDesafiosAnteriores();
  const totalPaginas = Math.max(1, Math.ceil(total / DESAFIOS_POR_PAGINA));
  const pagina = Math.min(lerPagina((await searchParams).pagina), totalPaginas);
  const desafios = total > 0 ? await listarDesafiosAnteriores(undefined, { pagina }) : [];

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6">
      <Link href="/cliente/desafios" className="text-sm font-medium text-primary hover:underline">
        ← Desafios
      </Link>
      <h1 className="mt-2 font-heading text-2xl text-foreground">Desafios anteriores</h1>

      {total === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nenhum desafio encerrado ainda.</p>
      ) : (
        <>
          <DesafiosAnteriores desafios={desafios} mostrarTitulo={false} />

          {totalPaginas > 1 && (
            <nav aria-label="Paginação" className="mt-6 flex items-center justify-between text-sm">
              {pagina > 1 ? (
                <Link href={`${ROTA}?pagina=${pagina - 1}`} className="font-medium text-primary hover:underline">
                  ← Mais recentes
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Página {pagina} de {totalPaginas}
              </span>
              {pagina < totalPaginas ? (
                <Link href={`${ROTA}?pagina=${pagina + 1}`} className="font-medium text-primary hover:underline">
                  Mais antigos →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </main>
  );
}
