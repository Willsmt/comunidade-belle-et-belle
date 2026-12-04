"use client";

import { participarDesafioSurpresa } from "./actions";
import { Button } from "@/components/ui/button";
import { useAcaoComErro } from "@/hooks/use-acao-com-erro";
import { SeletorDeFoto } from "@/components/seletor-de-foto";

export function FormularioParticiparSurpresa({
  surpresaId,
  titulo,
  exigeComprovacao,
}: {
  surpresaId: string;
  titulo: string;
  exigeComprovacao: boolean;
}) {
  const { isPending, erro, executar } = useAcaoComErro();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    executar(() => participarDesafioSurpresa(surpresaId, formData));
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={`Participar de ${titulo}`}
      className="flex flex-col gap-2"
    >
      {exigeComprovacao && (
        <SeletorDeFoto rotulo="Foto de comprovação" name="comprovacao" required />
      )}
      {erro && <p role="alert">{erro}</p>}
      <Button type="submit" size="sm" disabled={isPending}>
        {isPending ? "Enviando..." : "Participar"}
      </Button>
    </form>
  );
}
