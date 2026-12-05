import { LIMITE_CARACTERES_REFLEXAO } from "@/lib/desafios/reflexao";

// Mesmo limite do formulário. Na largura útil do pôster (904px a 18px) um texto
// comum ocupa ~95 caracteres por linha, então 280 cabem em 3 linhas com folga
// para glifos mais largos. LINHAS_MAXIMAS_REFLEXAO é o teto que o layout reserva.
// O corte ainda é necessário para reflexões salvas antes do limite existir.
export const CARACTERES_MAXIMOS_REFLEXAO = LIMITE_CARACTERES_REFLEXAO;
export const LINHAS_MAXIMAS_REFLEXAO = 4;

const PONTUACAO_FINAL = /[\s,;:.\-–—]+$/;

// Corta por palavra e termina com "…". Quebras de linha viram espaço (o Satori
// já as colapsaria). Uma palavra sozinha maior que o limite é cortada nela.
export function truncarReflexao(texto: string, limite = CARACTERES_MAXIMOS_REFLEXAO) {
  const normalizado = texto.replace(/\s+/g, " ").trim();
  if (normalizado.length <= limite) return normalizado;

  const corte = normalizado.slice(0, limite);
  // Se o limite cai logo antes de um espaço, a última palavra está inteira.
  const ultimoEspaco = normalizado[limite] === " " ? limite : corte.lastIndexOf(" ");
  const porPalavra = ultimoEspaco > 0 ? corte.slice(0, ultimoEspaco) : corte;
  return `${porPalavra.replace(PONTUACAO_FINAL, "")}…`;
}
