"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Rotacao } from "@/lib/storage/comprimir-imagem";

const PROXIMA_ROTACAO: Record<Rotacao, Rotacao> = { 0: 90, 90: 180, 180: 270, 270: 0 };

export function proximaRotacao(rotacao: Rotacao): Rotacao {
  return PROXIMA_ROTACAO[rotacao];
}

const CLASSE_INPUT =
  "text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-secondary-foreground";

// Input de foto com prévia e "girar". A rotação vai num input hidden
// (nomeRotacao) e é aplicada de verdade no servidor por comprimirImagem —
// aqui ela só é refletida visualmente via CSS.
export function SeletorDeFoto({
  rotulo,
  name,
  nomeRotacao = "rotacao",
  accept = "image/jpeg,image/png,image/webp",
  required = false,
}: {
  rotulo: string;
  name: string;
  nomeRotacao?: string;
  accept?: string;
  required?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rotacao, setRotacao] = useState<Rotacao>(0);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // form.reset() nativo limpa o input de arquivo, mas não o estado daqui:
  // sem isso a prévia antiga continuaria na tela depois de um envio.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    function aoResetar() {
      setRotacao(0);
      setPreviewUrl(null);
    }
    form.addEventListener("reset", aoResetar);
    return () => form.removeEventListener("reset", aoResetar);
  }, []);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = event.target.files?.[0];
    setRotacao(0);
    setPreviewUrl(arquivo ? URL.createObjectURL(arquivo) : null);
  }

  function remover() {
    if (inputRef.current) inputRef.current.value = "";
    setRotacao(0);
    setPreviewUrl(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        className={
          previewUrl ? "sr-only" : "flex flex-col gap-1.5 text-sm font-medium text-foreground"
        }
      >
        {rotulo}
        <input
          ref={inputRef}
          type="file"
          name={name}
          accept={accept}
          required={required}
          onChange={handleChange}
          className={previewUrl ? "hidden" : CLASSE_INPUT}
        />
      </label>

      {previewUrl && (
        <div className="flex flex-col gap-2">
          <div className="flex aspect-square w-full max-w-xs items-center justify-center overflow-hidden rounded-lg bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element -- blob: local, next/image não se aplica */}
            <img
              src={previewUrl}
              alt="Prévia da foto selecionada"
              style={{ transform: `rotate(${rotacao}deg)` }}
              className="size-full object-contain transition-transform"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRotacao(proximaRotacao)}
            >
              <RotateCw aria-hidden className="size-4" />
              Girar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => inputRef.current?.click()}
            >
              Trocar foto
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={remover}>
              Remover foto
            </Button>
          </div>
        </div>
      )}

      <input type="hidden" name={nomeRotacao} value={rotacao} />
    </div>
  );
}
