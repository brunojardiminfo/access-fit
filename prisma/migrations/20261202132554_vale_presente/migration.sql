-- CreateTable
CREATE TABLE "ValePresente" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "valor" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "compradorId" TEXT NOT NULL,
    "paraQuem" TEXT,
    "mensagem" TEXT,
    "usadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emitidoEm" TIMESTAMP(3),
    "usadoEm" TIMESTAMP(3),

    CONSTRAINT "ValePresente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ValePresente_codigo_key" ON "ValePresente"("codigo");

-- CreateIndex
CREATE INDEX "ValePresente_status_createdAt_idx" ON "ValePresente"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "ValePresente" ADD CONSTRAINT "ValePresente_compradorId_fkey" FOREIGN KEY ("compradorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValePresente" ADD CONSTRAINT "ValePresente_usadoPorId_fkey" FOREIGN KEY ("usadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
