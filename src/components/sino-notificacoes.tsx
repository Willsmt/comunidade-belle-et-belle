"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { contarNotificacoesNaoLidas } from "@/app/notificacoes/actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const EVENTO_ATUALIZAR_NOTIFICACOES = "notificacoes:atualizar";

// O layout raiz não re-renderiza na navegação: o contador se atualiza sozinho
// a cada troca de rota, quando o app volta a ficar visível e por evento.
export function SinoNotificacoes() {
  const pathname = usePathname();
  const [naoLidas, setNaoLidas] = useState(0);

  const atualizar = useCallback(() => {
    contarNotificacoesNaoLidas()
      .then(setNaoLidas)
      .catch(() => {});
  }, []);

  useEffect(() => {
    atualizar();
  }, [pathname, atualizar]);

  useEffect(() => {
    function aoFicarVisivel() {
      if (document.visibilityState === "visible") atualizar();
    }
    document.addEventListener("visibilitychange", aoFicarVisivel);
    window.addEventListener(EVENTO_ATUALIZAR_NOTIFICACOES, atualizar);
    return () => {
      document.removeEventListener("visibilitychange", aoFicarVisivel);
      window.removeEventListener(EVENTO_ATUALIZAR_NOTIFICACOES, atualizar);
    };
  }, [atualizar]);

  return (
    <Link
      href="/notificacoes"
      aria-label={naoLidas > 0 ? `Notificações, ${naoLidas} não lidas` : "Notificações"}
      className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative")}
    >
      <Bell />
      {naoLidas > 0 && (
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground"
        >
          {naoLidas > 9 ? "9+" : naoLidas}
        </span>
      )}
    </Link>
  );
}
