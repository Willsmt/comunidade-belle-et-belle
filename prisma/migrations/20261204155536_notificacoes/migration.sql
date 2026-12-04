-- CreateEnum
CREATE TYPE "TipoNotificacao" AS ENUM ('COMENTARIO_NO_POST', 'CURTIDA_NO_POST', 'NOVO_DESAFIO', 'POST_EM_DESTAQUE', 'FOTO_DESAFIO_APROVADA', 'FOTO_DESAFIO_REJEITADA', 'CONTA_AGUARDANDO_APROVACAO', 'FOTO_AGUARDANDO_APROVACAO', 'PLANO_RECEBIDO');

-- CreateTable
CREATE TABLE "Notificacao" (
    "id" TEXT NOT NULL,
    "destinatarioId" TEXT NOT NULL,
    "atorId" TEXT,
    "tipo" "TipoNotificacao" NOT NULL,
    "link" TEXT NOT NULL,
    "chaveAgrupamento" TEXT,
    "quantidade" INTEGER NOT NULL DEFAULT 1,
    "lidaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notificacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notificacao_destinatarioId_lidaEm_atualizadoEm_idx" ON "Notificacao"("destinatarioId", "lidaEm", "atualizadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "Notificacao_destinatarioId_chaveAgrupamento_key" ON "Notificacao"("destinatarioId", "chaveAgrupamento");

-- AddForeignKey
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_destinatarioId_fkey" FOREIGN KEY ("destinatarioId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacao" ADD CONSTRAINT "Notificacao_atorId_fkey" FOREIGN KEY ("atorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
