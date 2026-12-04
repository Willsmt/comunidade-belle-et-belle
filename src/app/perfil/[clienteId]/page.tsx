import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Award, Pencil } from "lucide-react";
import { auth } from "@/auth";
import { obterPerfilPublico } from "./queries";
import { AvatarPessoa } from "@/components/avatar-pessoa";
import { FotoComZoom } from "@/components/foto-com-zoom";
import { ImagemSensivel } from "@/components/imagem-sensivel";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { obterIconeEmblema } from "@/lib/emblemas/icones";
import { cn } from "@/lib/utils";

type Aba = "posts" | "evolucao";

function plural(quantidade: number, singular: string, pluralTexto: string) {
  return quantidade === 1 ? singular : pluralTexto;
}

function resumo(texto: string, limite = 80) {
  return texto.length > limite ? `${texto.slice(0, limite).trimEnd()}…` : texto;
}

function LinkAba({
  href,
  ativa,
  children,
}: {
  href: string;
  ativa: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={ativa ? "page" : undefined}
      className={cn(
        "-mb-px flex-1 border-b-2 py-2 text-center text-sm font-medium transition-colors",
        ativa
          ? "border-primary text-primary"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

export default async function PerfilPublicoPage({
  params,
  searchParams,
}: {
  params: Promise<{ clienteId: string }>;
  searchParams?: Promise<{ aba?: string }>;
}) {
  const { clienteId } = await params;
  const { aba: abaPedida } = (await searchParams) ?? {};
  const [perfil, session] = await Promise.all([obterPerfilPublico(clienteId), auth()]);

  if (!perfil) {
    notFound();
  }

  const souEuMesma = session?.user?.id === clienteId;
  const temEvolucao = perfil.fotos.length > 0;
  const aba: Aba = abaPedida === "evolucao" && temEvolucao ? "evolucao" : "posts";
  const mostrarEmblemas = perfil.emblemasPublicos && perfil.conquistas.length > 0;

  const numeros = [
    { valor: perfil.posts.length, rotulo: plural(perfil.posts.length, "post", "posts") },
    ...(perfil.emblemasPublicos
      ? [
          {
            valor: perfil.conquistas.length,
            rotulo: plural(perfil.conquistas.length, "emblema", "emblemas"),
          },
        ]
      : []),
    ...(temEvolucao
      ? [
          {
            valor: perfil.fotos.length,
            rotulo: plural(perfil.fotos.length, "foto de evolução", "fotos de evolução"),
          },
        ]
      : []),
  ];

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <AvatarPessoa nome={perfil.nome} fotoUrl={perfil.fotoUrl} tamanho="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-2xl text-foreground">{perfil.nome}</h1>
            <ul
              aria-label="Números do perfil"
              className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"
            >
              {numeros.map((numero) => (
                <li key={numero.rotulo}>
                  <strong className="font-semibold text-foreground">{numero.valor}</strong>{" "}
                  {numero.rotulo}
                </li>
              ))}
            </ul>
          </div>
        </div>
        {perfil.bio && <p className="text-sm text-muted-foreground">{perfil.bio}</p>}
        {souEuMesma && (
          <Link
            href="/cliente/perfil"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start")}
          >
            <Pencil className="size-3.5" />
            Editar perfil
          </Link>
        )}
      </header>

      {mostrarEmblemas ? (
        <section aria-labelledby="titulo-emblemas" className="mt-6">
          <h2 id="titulo-emblemas" className="font-heading text-lg text-foreground">
            Emblemas
          </h2>
          <ul className="mt-2 flex gap-3 overflow-x-auto pb-2">
            {perfil.conquistas.map((conquista) => {
              const IconeEmblema = obterIconeEmblema(conquista.icone);
              return (
                <li
                  key={conquista.id}
                  className="flex w-24 shrink-0 flex-col items-center gap-1 text-center"
                >
                  <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
                    {IconeEmblema ? (
                      <IconeEmblema aria-label={conquista.icone ?? undefined} className="size-6" />
                    ) : (
                      <Award aria-hidden className="size-6" />
                    )}
                  </span>
                  <span className="text-xs font-medium text-foreground">{conquista.nome}</span>
                  {conquista.descricao && (
                    <span className="text-[11px] leading-tight text-muted-foreground">
                      {conquista.descricao}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        souEuMesma && (
          <p className="mt-6 rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
            {perfil.emblemasPublicos ? (
              <>
                Você ainda não tem emblemas.{" "}
                <Link href="/cliente/desafios" className="font-medium text-primary hover:underline">
                  Participe de um desafio
                </Link>{" "}
                para ganhar o primeiro!
              </>
            ) : (
              <>
                Seus emblemas estão privados. Dá pra mostrar no perfil em{" "}
                <Link href="/cliente/perfil" className="font-medium text-primary hover:underline">
                  Editar perfil
                </Link>
                .
              </>
            )}
          </p>
        )
      )}

      {perfil.ultimaMedida && (
        <Card className="mt-6" aria-label="Medidas">
          <CardHeader>
            <CardTitle>Última medida registrada</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {perfil.ultimaMedida.peso && <li>Peso: {perfil.ultimaMedida.peso.toString()} kg</li>}
              {perfil.ultimaMedida.cintura && (
                <li>Cintura: {perfil.ultimaMedida.cintura.toString()} cm</li>
              )}
              {perfil.ultimaMedida.quadril && (
                <li>Quadril: {perfil.ultimaMedida.quadril.toString()} cm</li>
              )}
              {perfil.ultimaMedida.braco && <li>Braço: {perfil.ultimaMedida.braco.toString()} cm</li>}
              {perfil.ultimaMedida.coxa && <li>Coxa: {perfil.ultimaMedida.coxa.toString()} cm</li>}
            </ul>
          </CardContent>
        </Card>
      )}

      <nav aria-label="Conteúdo do perfil" className="mt-6 flex border-b border-border">
        <LinkAba href={`/perfil/${clienteId}`} ativa={aba === "posts"}>
          Posts
        </LinkAba>
        {temEvolucao && (
          <LinkAba href={`/perfil/${clienteId}?aba=evolucao`} ativa={aba === "evolucao"}>
            Evolução
          </LinkAba>
        )}
      </nav>

      {aba === "posts" &&
        (perfil.posts.length === 0 ? (
          <div className="mt-8 flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
            <p>Nenhum post ainda.</p>
            {souEuMesma && (
              <Link href="/feed/novo" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Criar meu primeiro post
              </Link>
            )}
          </div>
        ) : (
          <ul aria-label="Posts" className="mt-3 grid grid-cols-3 gap-1">
            {perfil.posts.map((post) => {
              // Foto de evolução anexada é imagem sensível: não passa pelo otimizador.
              const ImagemDoPost = post.fotoEvolucaoId ? ImagemSensivel : Image;
              return (
                <li key={post.id}>
                  <Link
                    href={`/feed/${post.id}`}
                    aria-label={post.texto ? `Ver post: ${resumo(post.texto)}` : "Ver post"}
                    className="relative block aspect-square overflow-hidden rounded-md bg-secondary"
                  >
                    {post.urlImagem ? (
                      <ImagemDoPost
                        src={post.urlImagem}
                        alt="Imagem do post"
                        fill
                        sizes="(min-width: 512px) 170px, 33vw"
                        className="object-cover transition-opacity hover:opacity-90"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center p-2 text-center text-xs leading-snug text-foreground">
                        <span className="line-clamp-5">{post.texto}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}

      {aba === "evolucao" && (
        <ul aria-label="Fotos de evolução" className="mt-3 grid grid-cols-3 gap-1">
          {perfil.fotos.map((foto) => (
            <li key={foto.id} className="relative aspect-square w-full">
              <FotoComZoom src={foto.urlAssinada} alt="Foto de evolução" fill>
                <ImagemSensivel
                  src={foto.urlAssinada}
                  alt="Foto de evolução"
                  fill
                  sizes="(min-width: 512px) 170px, 33vw"
                  className="rounded-md object-cover"
                />
              </FotoComZoom>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
