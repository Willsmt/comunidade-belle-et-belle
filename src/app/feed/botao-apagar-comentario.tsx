"use client";

import { Trash2 } from "lucide-react";
import { apagarComentario } from "./actions";
import { Button } from "@/components/ui/button";
import { DialogoConfirmacao } from "@/components/dialogo-confirmacao";
import { useAcaoComErro } from "@/hooks/use-acao-com-erro";

function construirFormDataComentarioId(comentarioId: string) {
  const formData = new FormData();
  formData.set("comentarioId", comentarioId);
  return formData;
}

export function BotaoApagarComentario({ comentarioId }: { comentarioId: string }) {
  const { isPending, erro, executar } = useAcaoComErro();

  return (
    <div className="flex flex-col items-end gap-1">
      <DialogoConfirmacao
        mensagem="Apagar esse comentário? Essa ação não pode ser desfeita."
        onConfirmar={() => executar(() => apagarComentario(construirFormDataComentarioId(comentarioId)))}
        gatilho={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={isPending}
          >
            <Trash2 />
            <span className="sr-only">Apagar</span>
          </Button>
        }
      />
      {erro && <p role="alert">{erro}</p>}
    </div>
  );
}
