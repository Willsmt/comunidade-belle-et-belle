/* eslint-disable @next/next/no-img-element -- ImageResponse (Satori) só desenha <img>; next/image não existe aqui. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ImageResponse } from "next/og";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { gerarUrlAssinada } from "@/lib/storage/jornada-desafio";
import { ehNomeIconeEmblemaValido } from "@/lib/emblemas/icones";
import {
  mostrarFileiraDeFotos,
  obterDesempenhoNoDesafio,
  type DesempenhoNoDesafio,
} from "./desempenho";
import { LINHAS_MAXIMAS_REFLEXAO, truncarReflexao } from "./reflexao";
import { PERGUNTAS_REFLEXAO } from "@/lib/desafios/reflexao";

export const runtime = "nodejs";

// O Satori (usado pelo next/og) não decodifica WebP, formato em que as
// fotos da jornada sempre são gravadas no R2. Buscamos o arquivo e
// convertemos para PNG só para esta renderização — nada é regravado no R2.
//
// O import de "sharp" é dinâmico de propósito: o próprio next/og importa
// "sharp" assim (via um getSharp() interno) para não forçar o bundler a
// empacotar esse addon nativo junto do route handler. Um `import` estático
// aqui faz o Turbopack tratar esse mesmo pacote nativo de um jeito diferente
// do next/og, e as duas instâncias divergentes de sharp corrompem o passo
// final de rasterização do SVG (erro "Input buffer contains unsupported
// image format" vindo de dentro do próprio next/og, não deste arquivo).
async function carregarFotoComoPngDataUri(url: string | null): Promise<string | null> {
  if (!url) return null;

  try {
    const resposta = await fetch(url);
    if (!resposta.ok) {
      console.error(
        `Poster: falha ao buscar foto (status ${resposta.status})`,
      );
      return null;
    }
    const bufferOriginal = Buffer.from(await resposta.arrayBuffer());
    const sharp = (await import("sharp")).default;
    const bufferPng = await sharp(bufferOriginal).png().toBuffer();
    return `data:image/png;base64,${bufferPng.toString("base64")}`;
  } catch (erro) {
    console.error("Poster: falha ao converter foto para PNG:", erro);
    return null;
  }
}

// Mesma restrição do Satori que motiva a conversão de foto acima: ele não
// executa um dispatcher de Hooks do React, então o componente de ícone do
// lucide-react (que é "use client" e usa useContext internamente) quebra se
// renderizado direto na árvore do ImageResponse. Antes resolvíamos isso
// pré-renderizando o componente para SVG com renderToStaticMarkup, mas
// react-dom/server é bloqueado (sem exports) dentro de Route Handlers nesta
// versão do Next — a condição "react-server" do bundler existe justamente
// para impedir mistura de runtimes do React aqui. Em vez de renderizar o
// componente, lemos o SVG estático do lucide-static (sem depender de React)
// e só trocamos a cor do stroke.
function paraKebabCase(nome: string): string {
  return nome.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

async function carregarIconeEmblemaComoPngDataUri(
  nomeIcone: string | null,
  cor: string,
): Promise<string | null> {
  if (!nomeIcone || !ehNomeIconeEmblemaValido(nomeIcone)) return null;

  try {
    const caminhoSvg = fileURLToPath(
      import.meta.resolve(`lucide-static/icons/${paraKebabCase(nomeIcone)}.svg`),
    );
    const svgOriginal = readFileSync(caminhoSvg, "utf-8");
    const svgColorido = svgOriginal.replaceAll("currentColor", cor);
    const sharp = (await import("sharp")).default;
    const bufferPng = await sharp(Buffer.from(svgColorido)).png().toBuffer();
    return `data:image/png;base64,${bufferPng.toString("base64")}`;
  } catch (erro) {
    console.error("Poster: falha ao converter ícone de emblema para PNG:", erro);
    return null;
  }
}

// Componentes sem hooks: o Satori só aceita JSX "puro" (ver comentário acima).
function CaixaFoto({ rotulo, pngUri }: { rotulo: string; pngUri: string | null }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ fontSize: 18, color: "#B01561", marginBottom: 8 }}>{rotulo}</div>
      {pngUri ? (
        <img
          src={pngUri}
          alt={`Foto de ${rotulo.toLowerCase()}`}
          width={220}
          height={220}
          style={{ objectFit: "cover", borderRadius: 16, border: "4px solid #fff" }}
        />
      ) : (
        <div
          style={{
            width: 220,
            height: 220,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#fce4ec",
            borderRadius: 16,
            color: "#c2185b",
            fontSize: 16,
          }}
        >
          Sem foto
        </div>
      )}
    </div>
  );
}

// Espaço fixo entre a última reflexão e o rodapé, em qualquer cenário.
const ESPACO_MINIMO_ANTES_DO_RODAPE = 40;
const ESPACO_SUBTITULO_CONTEUDO = 48;

function Reflexao({ pergunta, resposta }: { pergunta: string; resposta: string | null }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ fontSize: 16, color: "#D81E78", fontWeight: 700 }}>{pergunta}</div>
      {/* O corte por palavra com "…" é feito em truncarReflexao. O lineClamp é
          só a rede de segurança para texto de glifos largos: o do Satori corta
          no meio da palavra. */}
      <div
        style={{
          display: "block",
          lineClamp: LINHAS_MAXIMAS_REFLEXAO,
          fontSize: 18,
          color: "#3a2233",
        }}
      >
        {resposta ? truncarReflexao(resposta) : "—"}
      </div>
    </div>
  );
}

function Numero({
  valor,
  rotulo,
  destaque = false,
}: {
  valor: string;
  rotulo: string;
  destaque?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        flex: 1,
        padding: "14px 8px",
        borderRadius: 18,
        backgroundColor: destaque ? "#D81E78" : "#fce4ec",
      }}
    >
      <div style={{ fontSize: 34, fontWeight: 700, color: destaque ? "#fff" : "#D81E78" }}>
        {valor}
      </div>
      <div style={{ fontSize: 15, marginTop: 2, color: destaque ? "#fff" : "#B01561" }}>
        {rotulo}
      </div>
    </div>
  );
}

const estiloPilula = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  backgroundColor: "#fff",
  padding: "8px 16px",
  borderRadius: 999,
  border: "2px solid #f8bbd0",
} as const;

function BlocoDesempenho({
  desempenho,
  iconesEmblema,
}: {
  desempenho: DesempenhoNoDesafio;
  iconesEmblema: (string | null)[];
}) {
  const { posicao, pontos, diasAtivos, totalDias, itensFeitos, emblemas, emblemasRestantes } =
    desempenho;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        padding: 24,
        borderRadius: 24,
        backgroundColor: "#fff",
        border: "2px solid #f8bbd0",
        flexShrink: 0,
      }}
    >
      <div style={{ fontSize: 18, color: "#D81E78", fontWeight: 700 }}>Seu desempenho</div>
      <div style={{ display: "flex", flexDirection: "row", gap: 14, marginTop: 14 }}>
        {posicao && (
          <Numero valor={`${posicao.lugar}º`} rotulo={`lugar de ${posicao.de}`} destaque />
        )}
        <Numero valor={String(pontos)} rotulo={pontos === 1 ? "ponto" : "pontos"} />
        <Numero valor={`${diasAtivos} de ${totalDias}`} rotulo="dias ativos" />
        <Numero valor={String(itensFeitos)} rotulo={itensFeitos === 1 ? "item feito" : "itens feitos"} />
      </div>
      {emblemas.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 10,
            marginTop: 16,
          }}
        >
          {emblemas.map((emblema, indice) => {
            const iconeUri = iconesEmblema[indice];
            return (
              <div key={`${emblema.nome}-${indice}`} style={estiloPilula}>
                {iconeUri && (
                  <img
                    src={iconeUri}
                    alt=""
                    width={18}
                    height={18}
                    style={{ objectFit: "contain" }}
                  />
                )}
                <span style={{ fontSize: 15, color: "#B01561", fontWeight: 700 }}>
                  {emblema.vezes > 1 ? `${emblema.nome} ×${emblema.vezes}` : emblema.nome}
                </span>
              </div>
            );
          })}
          {emblemasRestantes > 0 && (
            <div style={estiloPilula}>
              <span style={{ fontSize: 15, color: "#B01561", fontWeight: 700 }}>
                +{emblemasRestantes}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Não autorizado", { status: 401 });
  }

  const clienteId = session.user.id;

  const desafio = await prisma.desafio.findFirst({
    where: { ativo: false },
    orderBy: { criadoEm: "desc" },
  });

  if (!desafio) {
    return new Response("Nenhum desafio encerrado encontrado", { status: 404 });
  }

  const [jornada, desempenho] = await Promise.all([
    prisma.jornadaDesafio.findUnique({
      where: { desafioId_clienteId: { desafioId: desafio.id, clienteId } },
    }),
    obterDesempenhoNoDesafio(desafio, clienteId),
  ]);

  const fotoAntesUrl = jornada?.fotoAntesChave
    ? await gerarUrlAssinada(jornada.fotoAntesChave)
    : null;
  const fotoDepoisUrl = jornada?.fotoDepoisChave
    ? await gerarUrlAssinada(jornada.fotoDepoisChave)
    : null;

  const [fotoAntesPngUri, fotoDepoisPngUri, iconesEmblema] = await Promise.all([
    carregarFotoComoPngDataUri(fotoAntesUrl),
    carregarFotoComoPngDataUri(fotoDepoisUrl),
    Promise.all(
      (desempenho?.emblemas ?? []).map((emblema) =>
        carregarIconeEmblemaComoPngDataUri(emblema.icone, "#B01561"),
      ),
    ),
  ]);

  // Decide pelo que carregou: foto que falhou ao converter conta como ausente.
  const temAlgumaFoto = mostrarFileiraDeFotos(fotoAntesPngUri, fotoDepoisPngUri);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#fdf2f6",
          padding: 48,
          fontFamily: "sans-serif",
        }}
      >
        {/* Cabeçalho + conteúdo centralizados juntos acima do rodapé: a sobra
            se divide em cima e embaixo, sem separar o título das fotos.
            overflow hidden é só rede de segurança; o limite de cada reflexão
            já garante que tudo cabe. */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            flexGrow: 1,
            flexShrink: 1,
            minHeight: 0,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              flexShrink: 0,
              fontSize: 14,
              color: "#b0708a",
            }}
          >
            Belle et Belle · by Patrícia Almeida
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              flexShrink: 0,
              marginTop: 12,
            }}
          >
            <div style={{ fontSize: 40, fontWeight: 700, color: "#D81E78" }}>
              {desafio.titulo}
            </div>
            <div style={{ fontSize: 20, color: "#B01561", marginTop: 8 }}>
              30 dias de disciplina e amor próprio 💗
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flexShrink: 1,
              minHeight: 0,
              gap: 36,
              marginTop: ESPACO_SUBTITULO_CONTEUDO,
            }}
          >
            {temAlgumaFoto && (
              <div style={{ display: "flex", flexDirection: "row", justifyContent: "center", gap: 32 }}>
                <CaixaFoto rotulo="Antes" pngUri={fotoAntesPngUri} />
                <CaixaFoto rotulo="Depois" pngUri={fotoDepoisPngUri} />
              </div>
            )}

            {desempenho && (
              <BlocoDesempenho desempenho={desempenho} iconesEmblema={iconesEmblema} />
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 20, flexShrink: 0 }}>
              <Reflexao
                pergunta={PERGUNTAS_REFLEXAO.reflexaoMudou}
                resposta={jornada?.reflexaoMudou ?? null}
              />
              <Reflexao pergunta={PERGUNTAS_REFLEXAO.reflexaoOrgulho} resposta={jornada?.reflexaoOrgulho ?? null} />
              <Reflexao
                pergunta={PERGUNTAS_REFLEXAO.reflexaoContinuar}
                resposta={jornada?.reflexaoContinuar ?? null}
              />
            </div>
          </div>

        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            flexShrink: 0,
            marginTop: ESPACO_MINIMO_ANTES_DO_RODAPE,
            fontSize: 18,
            color: "#D81E78",
            fontWeight: 700,
          }}
        >
          Você é capaz, você é forte e você merece brilhar! ✨
        </div>
      </div>
    ),
    {
      width: 1000,
      height: 1400,
    },
  );
}
