"use client";

import { useState, useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { marcarTodasComoLidas } from "./actions";
import { EVENTO_ATUALIZAR_NOTIFICACOES } from "@/components/sino-notificacoes";
import { Button } from "@/components/ui/button";

export function BotaoMarcarTodasComoLidas() {
  const [isPending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function marcar() {
    setErro(null);
    startTransition(async () => {
      try {
        await marcarTodasComoLidas();
        window.dispatchEvent(new Event(EVENTO_ATUALIZAR_NOTIFICACOES));
      } catch {
        setErro("Não foi possível marcar como lidas.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={marcar}>
        <CheckCheck aria-hidden className="size-4" />
        {isPending ? "Marcando..." : "Marcar todas como lidas"}
      </Button>
      {erro && (
        <p role="alert" className="text-xs text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
