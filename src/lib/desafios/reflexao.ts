// Limite de cada resposta da reflexão final: o formulário (maxLength + contador),
// salvarReflexao (AppError) e o pôster (corte por palavra) usam o mesmo número.
export const LIMITE_CARACTERES_REFLEXAO = 280;

export const PERGUNTAS_REFLEXAO = {
  reflexaoMudou: "O que mais mudou em mim nesses 30 dias?",
  reflexaoOrgulho: "Do que mais me orgulho?",
  reflexaoContinuar: "O que vou continuar fazendo?",
} as const;

export type CampoReflexao = keyof typeof PERGUNTAS_REFLEXAO;

export const CAMPOS_REFLEXAO = Object.keys(PERGUNTAS_REFLEXAO) as CampoReflexao[];

// O envio do formulário troca cada quebra de linha por \r\n; o contador e o
// maxLength do navegador contam a quebra como 1. Normalizar antes de contar
// faz o servidor medir igual ao formulário.
export function normalizarQuebrasDeLinha(texto: string) {
  return texto.replace(/\r\n?/g, "\n");
}

export function contarCaracteresReflexao(texto: string) {
  return normalizarQuebrasDeLinha(texto).length;
}
