"use client";

import { useState, type ReactElement } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

// Substitui o window.confirm: o gatilho abre um AlertDialog acessível e
// onConfirmar só roda quando a pessoa clica em "Confirmar".
export function DialogoConfirmacao({
  gatilho,
  mensagem,
  titulo = "Tem certeza?",
  onConfirmar,
}: {
  gatilho: ReactElement;
  mensagem: string;
  titulo?: string;
  onConfirmar: () => void;
}) {
  const [aberto, setAberto] = useState(false);

  return (
    <AlertDialog open={aberto} onOpenChange={setAberto}>
      <AlertDialogTrigger render={gatilho} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{mensagem}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button
            type="button"
            onClick={() => {
              setAberto(false);
              onConfirmar();
            }}
          >
            Confirmar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
