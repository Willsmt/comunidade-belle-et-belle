import type { TipoNotificacao } from "@/generated/prisma/client";
import { nomeParaExibicao } from "@/lib/nome-exibicao";

export type TextoNotificacao = { ator: string | null; texto: string };

// Frase montada na leitura, a partir do tipo + nome atual de quem causou:
// nada de texto de usuário guardado na notificação.
export function textoDaNotificacao({
  tipo,
  quantidade,
  ator,
}: {
  tipo: TipoNotificacao;
  quantidade: number;
  ator: { name: string | null } | null;
}): TextoNotificacao {
  const nome = ator ? nomeParaExibicao(ator.name) : "Alguém";

  switch (tipo) {
    case "COMENTARIO_NO_POST":
      return { ator: nome, texto: "comentou no seu post" };
    case "CURTIDA_NO_POST": {
      const outras = quantidade - 1;
      if (outras <= 0) return { ator: nome, texto: "curtiu seu post" };
      return {
        ator: nome,
        texto: `e mais ${outras} ${outras === 1 ? "pessoa" : "pessoas"} curtiram seu post`,
      };
    }
    case "NOVO_DESAFIO":
      return { ator: null, texto: "Tem desafio novo no ar! Confira e participe." };
    case "POST_EM_DESTAQUE":
      return { ator: null, texto: "Tem um post novo em destaque no feed." };
    case "FOTO_DESAFIO_APROVADA":
      return { ator: null, texto: "Sua comprovação no desafio foi aprovada. Pontos garantidos!" };
    case "FOTO_DESAFIO_REJEITADA":
      return {
        ator: null,
        texto: "Sua comprovação no desafio não foi aprovada. Você pode enviar de novo.",
      };
    case "CONTA_AGUARDANDO_APROVACAO":
      return { ator: nome, texto: "concluiu o cadastro e aguarda aprovação" };
    case "FOTO_AGUARDANDO_APROVACAO":
      return { ator: nome, texto: "enviou uma participação no desafio para você aprovar" };
    case "PLANO_RECEBIDO":
      return { ator: nome, texto: "te enviou um plano novo" };
    case "DESAFIO_ENCERRADO":
      return { ator: null, texto: "O desafio terminou! Confira o resultado final." };
    default: {
      const tipoSemTexto: never = tipo;
      return tipoSemTexto;
    }
  }
}
