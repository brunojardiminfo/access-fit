-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "paidAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Expense_paidAt_dueDate_idx" ON "Expense"("paidAt", "dueDate");
