// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAfter } = vi.hoisted(() => ({ mockAfter: vi.fn() }));
vi.mock("next/server", () => ({ after: mockAfter }));

import { agendarNotificacao } from "./agendar";

beforeEach(() => {
  mockAfter.mockReset();
});

describe("agendarNotificacao", () => {
  it("dentro de uma requisição, entrega a tarefa pro after sem executar na hora", () => {
    const tarefa = vi.fn().mockResolvedValue(undefined);
    agendarNotificacao(tarefa);
    expect(mockAfter).toHaveBeenCalledTimes(1);
    expect(tarefa).not.toHaveBeenCalled();
  });

  it("fora de uma requisição (after lança), executa a tarefa na hora", () => {
    mockAfter.mockImplementation(() => {
      throw new Error("after was called outside a request scope");
    });
    const tarefa = vi.fn().mockResolvedValue(undefined);
    agendarNotificacao(tarefa);
    expect(tarefa).toHaveBeenCalledTimes(1);
  });

  it("erro da tarefa vira log, sem rejeição solta", async () => {
    const erroConsole = vi.spyOn(console, "error").mockImplementation(() => {});
    mockAfter.mockImplementation(() => {
      throw new Error("fora da requisição");
    });
    agendarNotificacao(() => Promise.reject(new Error("falhou")));
    await new Promise((r) => setTimeout(r, 0));
    expect(erroConsole).toHaveBeenCalled();
    erroConsole.mockRestore();
  });
});
