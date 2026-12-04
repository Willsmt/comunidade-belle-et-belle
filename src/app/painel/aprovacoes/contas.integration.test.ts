import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { aprovarConta, rejeitarConta } from "./actions";

const comTermo = { consentimento: { create: { versaoTermo: "v-teste" } } };

beforeEach(async () => {
  const gestora = await prisma.user.create({
    data: {
      email: "gestora@x.com",
      status: "ATIVO",
      papeis: { create: { papel: "GESTORA" } },
      ...comTermo,
    },
  });
  mockAuth.mockResolvedValue({
    user: { id: gestora.id, status: "ATIVO", papeis: ["GESTORA"] },
  });
});

afterEach(async () => {
  await limparBanco();
});

describe("aprovar/rejeitar conta só da fila (Postgres real)", () => {
  it("aprovarConta recusa PENDENTE sem termo e não muda nada; com termo, aprova", async () => {
    const semTermo = await prisma.user.create({
      data: { email: "semtermo@x.com", status: "PENDENTE" },
    });
    const comTermoAceito = await prisma.user.create({
      data: { email: "comtermo@x.com", status: "PENDENTE", ...comTermo },
    });

    await expect(aprovarConta(semTermo.id)).rejects.toThrow(
      "Esta conta ainda não aceitou o termo de consentimento.",
    );
    const semTermoDepois = await prisma.user.findUniqueOrThrow({
      where: { id: semTermo.id },
      select: { status: true, aprovadoPor: true, papeis: { select: { papel: true } } },
    });
    expect(semTermoDepois).toEqual({ status: "PENDENTE", aprovadoPor: null, papeis: [] });

    await aprovarConta(comTermoAceito.id);
    const aprovada = await prisma.user.findUniqueOrThrow({
      where: { id: comTermoAceito.id },
      select: { status: true, papeis: { select: { papel: true } } },
    });
    expect(aprovada).toEqual({ status: "ATIVO", papeis: [{ papel: "CLIENTE" }] });
  });

  it("rejeitarConta recusa PENDENTE sem termo e não apaga; com termo, apaga", async () => {
    const semTermo = await prisma.user.create({
      data: { email: "semtermo@x.com", status: "PENDENTE" },
    });
    const comTermoAceito = await prisma.user.create({
      data: { email: "comtermo@x.com", status: "PENDENTE", ...comTermo },
    });

    await expect(rejeitarConta(semTermo.id)).rejects.toThrow(
      "Esta conta ainda não aceitou o termo de consentimento.",
    );
    expect(await prisma.user.count({ where: { id: semTermo.id } })).toBe(1);

    await rejeitarConta(comTermoAceito.id);
    expect(await prisma.user.count({ where: { id: comTermoAceito.id } })).toBe(0);
  });

  it("rejeitarConta não apaga conta ATIVO (isso é com deletarMembro)", async () => {
    const ativa = await prisma.user.create({
      data: {
        email: "ativa@x.com",
        status: "ATIVO",
        papeis: { create: { papel: "CLIENTE" } },
        ...comTermo,
      },
    });

    await expect(rejeitarConta(ativa.id)).rejects.toThrow(
      "Essa conta não está mais aguardando aprovação.",
    );
    expect(await prisma.user.count({ where: { id: ativa.id } })).toBe(1);
  });
});
