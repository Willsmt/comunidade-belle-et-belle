import type { Session } from "next-auth";
import type { Papel, StatusConta } from "@/generated/prisma/client";
import { VERSAO_TERMO_ATUAL } from "@/lib/consentimento/versao-termo";

type UsuarioParaSessao = {
  status: StatusConta;
  papeis: { papel: Papel }[];
  consentimento: { versaoTermo: string } | null;
} | null;

export function enrichSession(
  session: Session,
  userId: string,
  dbUser: UsuarioParaSessao,
): Session {
  if (!dbUser) {
    return session;
  }

  session.user.id = userId;
  session.user.status = dbUser.status;
  session.user.papeis = dbUser.papeis.map((p) => p.papel);
  // Só vale o aceite da versão vigente: subir VERSAO_TERMO_ATUAL manda todas
  // as contas de volta ao termo até reaceitarem.
  session.user.temConsentimento =
    dbUser.consentimento?.versaoTermo === VERSAO_TERMO_ATUAL;

  return session;
}
