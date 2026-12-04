-- CreateTable
CREATE TABLE "ResultadoDesafio" (
    "id" TEXT NOT NULL,
    "desafioId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "posicao" INTEGER NOT NULL,
    "pontos" INTEGER NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultadoDesafio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ResultadoDesafio_desafioId_posicao_idx" ON "ResultadoDesafio"("desafioId", "posicao");

-- CreateIndex
CREATE INDEX "ResultadoDesafio_clienteId_idx" ON "ResultadoDesafio"("clienteId");

-- CreateIndex
CREATE UNIQUE INDEX "ResultadoDesafio_desafioId_clienteId_key" ON "ResultadoDesafio"("desafioId", "clienteId");

-- AddForeignKey
ALTER TABLE "ResultadoDesafio" ADD CONSTRAINT "ResultadoDesafio_desafioId_fkey" FOREIGN KEY ("desafioId") REFERENCES "Desafio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultadoDesafio" ADD CONSTRAINT "ResultadoDesafio_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
