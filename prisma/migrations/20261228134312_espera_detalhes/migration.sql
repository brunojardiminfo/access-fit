-- AlterTable
ALTER TABLE "Waitlist" ADD COLUMN     "observacao" TEXT,
ADD COLUMN     "origem" TEXT NOT NULL DEFAULT 'site',
ADD COLUMN     "tamanho" TEXT;

-- CreateIndex
CREATE INDEX "Waitlist_notified_productId_idx" ON "Waitlist"("notified", "productId");
