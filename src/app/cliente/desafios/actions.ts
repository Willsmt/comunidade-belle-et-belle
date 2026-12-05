"use server";

import { agendarNotificacao } from "@/lib/notificacoes/agendar";
import { notificarGestao } from "@/lib/notificacoes/notificar";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requererPapel } from "@/lib/auth/requerer-acesso-painel";
import { obterDataDeHoje } from "@/lib/hoje";
import { uploadComprovante } from "@/lib/storage/comprovantes-surpresa";
import { uploadComprovanteItem } from "@/lib/storage/comprovantes-item-desafio";
import { uploadFotoJornada } from "@/lib/storage/jornada-desafio";
import { lerRotacao, type Rotacao } from "@/lib/storage/comprimir-imagem";
import { apagarObjetoEmMelhorEsforco } from "@/lib/storage/objetos";
import {
  verificarConquistasBonus,
  verificarConquistasRankingSemanal,
} from "@/lib/desafios/conquistas";
import { AppError, executarAction } from "@/lib/actions/executar-action";
import {
  LIMITE_CARACTERES_REFLEXAO,
  PERGUNTAS_REFLEXAO,
  normalizarQuebrasDeLinha,
  type CampoReflexao,
} from "@/lib/desafios/reflexao";

export async function alternarMarcacao(itemId: string) {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const clienteId = session.user.id;

    const item = await prisma.itemDesafio.findUniqueOrThrow({
      where: { id: itemId },
      include: { categoria: true },
    });

    if (item.exigeFoto) {
      throw new AppError(
        "Esse item exige comprovação por foto — use o formulário de envio de foto",
      );
    }

    const hoje = obterDataDeHoje();

    const existente = await prisma.marcacaoItem.findUnique({
      where: { itemId_clienteId_data: { itemId, clienteId, data: hoje } },
    });

    if (existente) {
      await prisma.marcacaoItem.delete({ where: { id: existente.id } });
    } else {
      await prisma.marcacaoItem.create({
        data: { itemId, clienteId, data: hoje },
      });
      await verificarConquistasBonus(clienteId, item.categoria.desafioId, hoje);
    }

    await verificarConquistasRankingSemanal(item.categoria.desafioId, hoje);

    revalidatePath("/cliente/desafios");
  });
}

export async function marcarItemComFoto(itemId: string, formData: FormData) {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const clienteId = session.user.id;

    const item = await prisma.itemDesafio.findUniqueOrThrow({
      where: { id: itemId },
      include: { categoria: true },
    });

    if (!item.exigeFoto) {
      throw new AppError("Esse item não exige foto — use a marcação normal");
    }

    const hoje = obterDataDeHoje();

    const existente = await prisma.marcacaoItem.findUnique({
      where: { itemId_clienteId_data: { itemId, clienteId, data: hoje } },
    });
    if (existente) {
      throw new AppError("Você já marcou esse item hoje");
    }

    const arquivo = formData.get("foto");
    if (!(arquivo instanceof File) || arquivo.size === 0) {
      throw new AppError("Envie uma foto");
    }

    const fotoChave = await uploadComprovanteItem(arquivo, clienteId, lerRotacao(formData.get("rotacao")));

    try {
      await prisma.marcacaoItem.create({
        data: { itemId, clienteId, data: hoje, fotoChave, validado: false },
      });
    } catch (erro) {
      await apagarObjetoEmMelhorEsforco(fotoChave, "marcarItemComFoto: falha ao gravar no banco");
      throw erro;
    }

    const remetenteId = clienteId;
    agendarNotificacao(() =>
      notificarGestao({ tipo: "FOTO_AGUARDANDO_APROVACAO", link: "/painel/aprovacoes", atorId: remetenteId }),
    );

    revalidatePath("/cliente/desafios");
  });
}

export async function participarDesafioSurpresa(
  desafioSurpresaId: string,
  formData: FormData,
) {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const clienteId = session.user.id;

    const surpresa = await prisma.desafioSurpresa.findUniqueOrThrow({
      where: { id: desafioSurpresaId },
    });

    const jaParticipou = await prisma.participacaoSurpresa.findUnique({
      where: {
        desafioSurpresaId_clienteId: { desafioSurpresaId, clienteId },
      },
    });
    if (jaParticipou) {
      throw new AppError("Você já participou desse desafio surpresa");
    }

    let fotoChave: string | null = null;
    if (surpresa.exigeComprovacao) {
      const arquivo = formData.get("comprovacao");
      if (!(arquivo instanceof File) || arquivo.size === 0) {
        throw new AppError("Envie a foto de comprovação");
      }
      fotoChave = await uploadComprovante(arquivo, clienteId, lerRotacao(formData.get("rotacao")));
    }

    try {
      await prisma.participacaoSurpresa.create({
        data: { desafioSurpresaId, clienteId, fotoChave },
      });
    } catch (erro) {
      if (fotoChave) {
        await apagarObjetoEmMelhorEsforco(fotoChave, "participarDesafioSurpresa: falha ao gravar no banco");
      }
      throw erro;
    }

    const remetenteId = clienteId;
    agendarNotificacao(() =>
      notificarGestao({ tipo: "FOTO_AGUARDANDO_APROVACAO", link: "/painel/aprovacoes", atorId: remetenteId }),
    );

    revalidatePath("/cliente/desafios");
  });
}

async function obterDesafioRelevante() {
  const ativo = await prisma.desafio.findFirst({ where: { ativo: true } });
  if (ativo) {
    return ativo;
  }
  return prisma.desafio.findFirst({
    where: { ativo: false },
    orderBy: { criadoEm: "desc" },
  });
}

async function enviarFotoJornada(
  clienteId: string,
  arquivo: FormDataEntryValue | null,
  campo: "fotoAntesChave" | "fotoDepoisChave",
  rotacao: Rotacao = 0,
) {
  const desafio = await obterDesafioRelevante();
  if (!desafio) {
    throw new AppError("Nenhum desafio disponível no momento");
  }

  if (!(arquivo instanceof File) || arquivo.size === 0) {
    throw new AppError("Envie uma foto");
  }

  const existente = await prisma.jornadaDesafio.findUnique({
    where: { desafioId_clienteId: { desafioId: desafio.id, clienteId } },
  });

  const novaChave = await uploadFotoJornada(arquivo, clienteId, rotacao);

  try {
    await prisma.jornadaDesafio.upsert({
      where: { desafioId_clienteId: { desafioId: desafio.id, clienteId } },
      create: { desafioId: desafio.id, clienteId, [campo]: novaChave },
      update: { [campo]: novaChave },
    });
  } catch (erro) {
    await apagarObjetoEmMelhorEsforco(novaChave, "enviarFotoJornada: falha ao gravar no banco");
    throw erro;
  }

  const chaveAntiga = existente?.[campo];
  if (chaveAntiga) {
    await apagarObjetoEmMelhorEsforco(chaveAntiga, "enviarFotoJornada: foto substituída");
  }

  revalidatePath("/cliente/desafios");
}

export async function enviarFotoAntes(formData: FormData) {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const rotacao = lerRotacao(formData.get("rotacao"));
    await enviarFotoJornada(session.user.id, formData.get("foto"), "fotoAntesChave", rotacao);
  });
}

export async function enviarFotoDepois(formData: FormData) {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const rotacao = lerRotacao(formData.get("rotacao"));
    await enviarFotoJornada(session.user.id, formData.get("foto"), "fotoDepoisChave", rotacao);
  });
}

export async function marcarAvisoEncerramentoVisto() {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const clienteId = session.user.id;

    const desafio = await prisma.desafio.findFirst({
      where: { ativo: false },
      orderBy: { criadoEm: "desc" },
    });
    if (!desafio) {
      throw new AppError("Nenhum desafio encerrado encontrado");
    }

    await prisma.jornadaDesafio.upsert({
      where: { desafioId_clienteId: { desafioId: desafio.id, clienteId } },
      create: { desafioId: desafio.id, clienteId, avisoEncerramentoVisto: true },
      update: { avisoEncerramentoVisto: true },
    });

    revalidatePath("/cliente/desafios");
  });
}

export async function salvarReflexao(formData: FormData) {
  return executarAction(async () => {
    const session = await requererPapel(["CLIENTE"]);
    const clienteId = session.user.id;

    // O maxLength do formulário não basta: o limite vale no servidor. Uma
    // reflexão antiga acima do limite continua salva e exibida, mas só volta
    // a ser gravada depois de encurtada.
    const parseTexto = (campo: CampoReflexao) => {
      const valor = formData.get(campo);
      if (typeof valor !== "string") return null;
      const texto = normalizarQuebrasDeLinha(valor);
      if (texto.trim() === "") return null;
      if (texto.length > LIMITE_CARACTERES_REFLEXAO) {
        throw new AppError(
          `A resposta "${PERGUNTAS_REFLEXAO[campo]}" passou de ${LIMITE_CARACTERES_REFLEXAO} caracteres. Encurte para salvar.`,
        );
      }
      return texto;
    };
    const reflexoes = {
      reflexaoMudou: parseTexto("reflexaoMudou"),
      reflexaoOrgulho: parseTexto("reflexaoOrgulho"),
      reflexaoContinuar: parseTexto("reflexaoContinuar"),
    };

    const desafio = await prisma.desafio.findFirst({
      where: { ativo: false },
      orderBy: { criadoEm: "desc" },
    });
    if (!desafio) {
      throw new AppError("Nenhum desafio encerrado encontrado");
    }

    await prisma.jornadaDesafio.upsert({
      where: { desafioId_clienteId: { desafioId: desafio.id, clienteId } },
      create: { desafioId: desafio.id, clienteId, ...reflexoes },
      update: reflexoes,
    });

    revalidatePath("/cliente/desafios");
  });
}
