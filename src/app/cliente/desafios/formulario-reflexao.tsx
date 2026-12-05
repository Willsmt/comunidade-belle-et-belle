"use client";

import { useState } from "react";
import { salvarReflexao } from "./actions";
import { Button } from "@/components/ui/button";
import { useAcaoComErro } from "@/hooks/use-acao-com-erro";
import { cn } from "@/lib/utils";
import {
  CAMPOS_REFLEXAO,
  LIMITE_CARACTERES_REFLEXAO,
  PERGUNTAS_REFLEXAO,
  contarCaracteresReflexao,
  type CampoReflexao,
} from "@/lib/desafios/reflexao";

function CampoDeReflexao({
  campo,
  valorInicial,
}: {
  campo: CampoReflexao;
  valorInicial: string | null;
}) {
  const [caracteres, setCaracteres] = useState(() =>
    contarCaracteresReflexao(valorInicial ?? ""),
  );
  // Só acontece com reflexão salva antes do limite existir: o maxLength impede
  // digitar além dele, mas não corta o texto já carregado.
  const passouDoLimite = caracteres > LIMITE_CARACTERES_REFLEXAO;
  const idContador = `${campo}-contador`;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={campo} className="text-sm font-medium text-foreground">
        {PERGUNTAS_REFLEXAO[campo]}
      </label>
      <textarea
        id={campo}
        name={campo}
        defaultValue={valorInicial ?? ""}
        rows={3}
        maxLength={LIMITE_CARACTERES_REFLEXAO}
        aria-describedby={idContador}
        aria-invalid={passouDoLimite || undefined}
        onChange={(event) => setCaracteres(contarCaracteresReflexao(event.target.value))}
        className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
      />
      <p
        id={idContador}
        className={cn(
          "flex justify-between gap-3 text-xs",
          passouDoLimite ? "text-destructive" : "text-muted-foreground",
        )}
      >
        <span>
          {passouDoLimite &&
            `Esta resposta passou do limite de ${LIMITE_CARACTERES_REFLEXAO} caracteres. Ela continua aparecendo como está, mas para salvar de novo é preciso encurtar.`}
        </span>
        <span className="shrink-0 tabular-nums">
          {caracteres}/{LIMITE_CARACTERES_REFLEXAO}
        </span>
      </p>
    </div>
  );
}

export function FormularioReflexao(valores: Record<CampoReflexao, string | null>) {
  const { isPending, erro, executar } = useAcaoComErro();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    executar(() => salvarReflexao(formData));
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Salvar reflexão final"
      className="flex flex-col gap-3"
    >
      {CAMPOS_REFLEXAO.map((campo) => (
        <CampoDeReflexao key={campo} campo={campo} valorInicial={valores[campo]} />
      ))}
      {erro && <p role="alert">{erro}</p>}
      <Button type="submit" disabled={isPending}>
        {isPending ? "Salvando..." : "Salvar reflexão"}
      </Button>
    </form>
  );
}
