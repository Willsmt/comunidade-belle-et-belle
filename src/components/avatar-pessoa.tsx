"use client";

import { useEffect, useRef, useState } from "react";
import { obterIniciais } from "@/lib/iniciais";
import { cn } from "@/lib/utils";

const TAMANHOS = {
  sm: "size-6 text-[10px]",
  lg: "size-16 text-lg",
} as const;

export function AvatarPessoa({
  nome,
  fotoUrl,
  tamanho = "sm",
  className,
}: {
  nome: string | null;
  fotoUrl: string | null;
  tamanho?: keyof typeof TAMANHOS;
  className?: string;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  // Guarda qual URL falhou: se a foto mudar, tenta de novo.
  const [urlComFalha, setUrlComFalha] = useState<string | null>(null);
  const mostrarFoto = Boolean(fotoUrl) && urlComFalha !== fotoUrl;

  // Com SSR a imagem pode falhar antes da hidratação, e aí o onError não
  // dispara: confere o estado da <img> assim que o componente monta.
  useEffect(() => {
    const img = imgRef.current;
    if (img && fotoUrl && img.complete && img.naturalWidth === 0) {
      setUrlComFalha(fotoUrl);
    }
  }, [fotoUrl]);

  if (mostrarFoto && fotoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- mistura R2 assinado e foto do Google
      <img
        ref={imgRef}
        src={fotoUrl}
        alt={`Foto de perfil de ${nome ?? ""}`}
        onError={() => setUrlComFalha(fotoUrl)}
        className={cn(TAMANHOS[tamanho], "shrink-0 rounded-full object-cover", className)}
      />
    );
  }

  return (
    <div
      className={cn(
        TAMANHOS[tamanho],
        "flex shrink-0 items-center justify-center rounded-full bg-secondary font-medium text-secondary-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {obterIniciais(nome)}
    </div>
  );
}
