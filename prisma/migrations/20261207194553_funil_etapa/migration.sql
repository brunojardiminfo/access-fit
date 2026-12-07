-- AlterTable
ALTER TABLE "CrmTask" ADD COLUMN     "etapa" TEXT NOT NULL DEFAULT 'chamar',
ADD COLUMN     "etapaEm" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "CrmTask_etapa_updatedAt_idx" ON "CrmTask"("etapa", "updatedAt");
