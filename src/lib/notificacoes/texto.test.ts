// @vitest-environment node
import { describe, expect, it } from "vitest";
import { textoDaNotificacao } from "./texto";

const ana = { name: "Ana" };

describe("textoDaNotificacao", () => {
  it("comentário traz o nome de quem comentou", () => {
    expect(textoDaNotificacao({ tipo: "COMENTARIO_NO_POST", quantidade: 1, ator: ana })).toEqual({
      ator: "Ana",
      texto: "comentou no seu post",
    });
  });

  it.each([
    [1, "curtiu seu post"],
    [2, "e mais 1 pessoa curtiram seu post"],
    [5, "e mais 4 pessoas curtiram seu post"],
  ])("curtida agrupada com quantidade %i", (quantidade, texto) => {
    expect(textoDaNotificacao({ tipo: "CURTIDA_NO_POST", quantidade, ator: ana })).toEqual({
      ator: "Ana",
      texto,
    });
  });

  it("comprovação aguardando aprovação serve para item com foto e surpresa com ou sem foto", () => {
    expect(
      textoDaNotificacao({ tipo: "FOTO_AGUARDANDO_APROVACAO", quantidade: 1, ator: ana }),
    ).toEqual({ ator: "Ana", texto: "enviou uma participação no desafio para você aprovar" });
  });

  it("quem causou e excluiu a conta aparece como Alguém", () => {
    expect(textoDaNotificacao({ tipo: "PLANO_RECEBIDO", quantidade: 1, ator: null }).ator).toBe(
      "Alguém",
    );
  });

  it.each([
    "NOVO_DESAFIO",
    "POST_EM_DESTAQUE",
    "FOTO_DESAFIO_APROVADA",
    "FOTO_DESAFIO_REJEITADA",
    "DESAFIO_ENCERRADO",
  ] as const)(
    "%s é aviso sem ator em destaque",
    (tipo) => {
      const resultado = textoDaNotificacao({ tipo, quantidade: 1, ator: ana });
      expect(resultado.ator).toBeNull();
      expect(resultado.texto.length).toBeGreaterThan(0);
    },
  );

  it.each(["CONTA_AGUARDANDO_APROVACAO", "FOTO_AGUARDANDO_APROVACAO", "PLANO_RECEBIDO"] as const)(
    "%s mostra quem causou",
    (tipo) => {
      expect(textoDaNotificacao({ tipo, quantidade: 1, ator: ana }).ator).toBe("Ana");
    },
  );
});
