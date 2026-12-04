import { redirect } from "next/navigation";
import {
  Bell,
  Camera,
  CircleCheck,
  CircleX,
  FileText,
  Heart,
  MessageCircle,
  Star,
  Trophy,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { auth } from "@/auth";
import type { TipoNotificacao } from "@/generated/prisma/client";
import { textoDaNotificacao } from "@/lib/notificacoes/texto";
import { tempoRelativo } from "@/lib/notificacoes/tempo-relativo";
import { cn } from "@/lib/utils";
import { abrirNotificacao } from "./actions";
import { BotaoMarcarTodasComoLidas } from "./botao-marcar-todas";
import { listarNotificacoes } from "./queries";

const ICONES: Record<TipoNotificacao, LucideIcon> = {
  DESAFIO_ENCERRADO: Trophy,
  COMENTARIO_NO_POST: MessageCircle,
  CURTIDA_NO_POST: Heart,
  NOVO_DESAFIO: Trophy,
  POST_EM_DESTAQUE: Star,
  FOTO_DESAFIO_APROVADA: CircleCheck,
  FOTO_DESAFIO_REJEITADA: CircleX,
  CONTA_AGUARDANDO_APROVACAO: UserPlus,
  FOTO_AGUARDANDO_APROVACAO: Camera,
  PLANO_RECEBIDO: FileText,
};

export default async function NotificacoesPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const notificacoes = await listarNotificacoes(session.user.id);
  const temNaoLidas = notificacoes.some((notificacao) => notificacao.lidaEm === null);
  const agora = new Date();

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-heading text-2xl text-foreground">Notificações</h1>
        {temNaoLidas && <BotaoMarcarTodasComoLidas />}
      </div>

      {notificacoes.length === 0 ? (
        <div className="mt-10 flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
          <Bell aria-hidden className="size-8" />
          Nenhuma notificação por enquanto.
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-2">
          {notificacoes.map((notificacao) => {
            const Icone = ICONES[notificacao.tipo];
            const { ator, texto } = textoDaNotificacao(notificacao);
            const naoLida = notificacao.lidaEm === null;
            return (
              <li key={notificacao.id}>
                <form action={abrirNotificacao.bind(null, notificacao.id)}>
                  <button
                    type="submit"
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted",
                      naoLida ? "border-primary/30 bg-primary/5" : "border-border bg-background",
                    )}
                  >
                    <Icone aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                    <span className="flex-1">
                      <span className="text-foreground">
                        {ator && <strong className="font-semibold">{ator} </strong>}
                        {texto}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {tempoRelativo(notificacao.atualizadoEm, agora)}
                      </span>
                    </span>
                    {naoLida && (
                      <>
                        <span className="sr-only">Não lida.</span>
                        <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                      </>
                    )}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
