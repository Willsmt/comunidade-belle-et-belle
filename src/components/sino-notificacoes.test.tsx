// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockContar } = vi.hoisted(() => ({ mockContar: vi.fn() }));
vi.mock("@/app/notificacoes/actions", () => ({ contarNotificacoesNaoLidas: mockContar }));
vi.mock("next/navigation", () => ({ usePathname: () => "/feed" }));

import { EVENTO_ATUALIZAR_NOTIFICACOES, SinoNotificacoes } from "./sino-notificacoes";

beforeEach(() => {
  mockContar.mockReset();
});

describe("SinoNotificacoes", () => {
  it("mostra o total de não lidas e leva pra página de notificações", async () => {
    mockContar.mockResolvedValue(3);
    render(<SinoNotificacoes />);
    expect(await screen.findByText("3")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Notificações, 3 não lidas" });
    expect(link.getAttribute("href")).toBe("/notificacoes");
  });

  it("limita o contador em 9+", async () => {
    mockContar.mockResolvedValue(12);
    render(<SinoNotificacoes />);
    expect(await screen.findByText("9+")).toBeTruthy();
  });

  it("sem não lidas não mostra contador", async () => {
    mockContar.mockResolvedValue(0);
    render(<SinoNotificacoes />);
    await waitFor(() => expect(mockContar).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: "Notificações" })).toBeTruthy();
    expect(screen.queryByText("0")).toBeNull();
  });

  it("recarrega o contador quando recebe o evento de atualização", async () => {
    mockContar.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    render(<SinoNotificacoes />);
    expect(await screen.findByText("2")).toBeTruthy();

    act(() => {
      window.dispatchEvent(new Event(EVENTO_ATUALIZAR_NOTIFICACOES));
    });

    await waitFor(() => expect(screen.queryByText("2")).toBeNull());
  });
});
