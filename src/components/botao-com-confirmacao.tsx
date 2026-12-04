"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DialogoConfirmacao } from "@/components/dialogo-confirmacao";

export function BotaoComConfirmacao({
  label,
  mensagemConfirmacao,
  action,
  disabled,
}: {
  label: string;
  mensagemConfirmacao: string;
  action: () => Promise<void>;
  disabled?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function executar() {
    setErro(null);
    startTransition(async () => {
      try {
        await action();
      } catch (error) {
        setErro(
          error instanceof Error
            ? error.message
            : "Não foi possível concluir a ação.",
        );
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <DialogoConfirmacao
        mensagem={mensagemConfirmacao}
        onConfirmar={executar}
        gatilho={
          <Button type="button" variant="outline" size="sm" disabled={isPending || disabled}>
            {isPending ? "..." : label}
          </Button>
        }
      />
      {erro && (
        <p role="alert" className="text-xs text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
