"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { enviarFoto } from "./actions";
import { Button } from "@/components/ui/button";
import { SeletorDeFoto } from "@/components/seletor-de-foto";

export function FormularioUpload() {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      try {
        await enviarFoto(formData);
        formRef.current?.reset();
        router.refresh();
      } catch (error) {
        setErro(
          error instanceof Error && error.message
            ? error.message
            : "Não foi possível enviar a foto. Confira o formato (JPEG, PNG ou WebP) e o tamanho (até 5MB).",
        );
      }
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      aria-label="Enviar foto de evolução"
      noValidate
      className="flex flex-col gap-3"
    >
      <SeletorDeFoto rotulo="Foto" name="arquivo" required />
      <p className="text-xs text-muted-foreground">
        Sua foto fica privada por padrão: só você vê. Se quiser, você pode
        torná-la pública no seu perfil ou compartilhá-la em um post no feed.
      </p>
      <Button type="submit" disabled={isPending}>
        {isPending ? "Enviando..." : "Enviar foto"}
      </Button>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </form>
  );
}
