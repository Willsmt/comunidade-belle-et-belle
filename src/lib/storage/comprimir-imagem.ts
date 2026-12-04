import sharp from "sharp";
import { AppError } from "@/lib/actions/executar-action";

// Limite explícito de pixels de entrada — mesmo valor padrão do sharp/libvips
// (268402689 ≈ 16383×16383), mas declarado aqui pra não depender de um
// default que pode mudar silenciosamente numa versão futura da lib. Protege
// contra "decompression bombs": imagem pequena em bytes que declara
// dimensões gigantescas e estoura memória/CPU ao decodificar.
const LIMITE_PIXELS_ENTRADA = 268402689;

// A checagem por Content-Type em validarArquivo() (fotos.ts) é só uma
// declaração do client — spoofável. A fronteira de segurança real é aqui:
// o sharp lê a assinatura binária de verdade pra determinar o formato,
// então isso não depende do que o client afirmou que estava enviando.
const FORMATOS_PERMITIDOS = new Set(["jpeg", "png", "webp"]);

async function validarFormatoReal(buffer: Buffer): Promise<void> {
  let formato: string | undefined;
  try {
    ({ format: formato } = await sharp(buffer, {
      limitInputPixels: LIMITE_PIXELS_ENTRADA,
    }).metadata());
  } catch {
    throw new AppError(
      "Não foi possível ler essa imagem. Verifique o arquivo e tente novamente.",
    );
  }
  if (!formato || !FORMATOS_PERMITIDOS.has(formato)) {
    throw new AppError(
      "Formato de imagem não suportado. Envie JPEG, PNG ou WebP.",
    );
  }
}

export const ROTACOES_PERMITIDAS = [0, 90, 180, 270] as const;
export type Rotacao = (typeof ROTACOES_PERMITIDAS)[number];

function ehRotacaoPermitida(valor: number): valor is Rotacao {
  return (ROTACOES_PERMITIDAS as readonly number[]).includes(valor);
}

// Lê o campo "rotacao" do FormData. Vazio/ausente = 0. Qualquer outra coisa
// fora da allowlist (texto, NaN, 45, arquivo) é rejeitada — o valor vem do
// client e é manipulável.
export function lerRotacao(valor: FormDataEntryValue | null): Rotacao {
  if (valor === null || valor === "") return 0;
  const numero = typeof valor === "string" ? Number(valor) : Number.NaN;
  if (!ehRotacaoPermitida(numero)) {
    throw new AppError("Rotação de imagem inválida.");
  }
  return numero;
}

type OpcoesCompressao = { rotacao?: Rotacao };

export async function comprimirImagem(
  buffer: Buffer,
  { rotacao = 0 }: OpcoesCompressao = {},
): Promise<Buffer> {
  // Revalida em runtime: o tipo do TS não existe depois de compilado.
  if (!ehRotacaoPermitida(rotacao)) {
    throw new AppError("Rotação de imagem inválida.");
  }
  await validarFormatoReal(buffer);
  try {
    // .rotate() sem argumento aplica a orientação do EXIF (fotos de celular
    // vêm "deitadas" com Orientation=6/8) girando os pixels de verdade. Tem
    // que vir antes do resize, e é necessário porque o WebP de saída descarta
    // o EXIF — sem isso a foto fica virada.
    // A rotação escolhida pela usuária no preview é aplicada depois da
    // correção do EXIF, ou seja, em cima da foto já em pé.
    let pipeline = sharp(buffer, { limitInputPixels: LIMITE_PIXELS_ENTRADA }).rotate();
    if (rotacao !== 0) pipeline = pipeline.rotate(rotacao);
    return await pipeline
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new AppError(
      "Não foi possível processar essa imagem. Verifique o arquivo e tente novamente.",
    );
  }
}
