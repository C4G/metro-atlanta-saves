-- AlterTable
ALTER TABLE "programs" ADD COLUMN "savingsGoal" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "participant_payments" ADD COLUMN "notifiedAt" TIMESTAMP(3),
ADD COLUMN "proofViewedAt" TIMESTAMP(3);

-- DropIndex
DROP INDEX "participant_payments_programId_userId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "participant_payments_programId_userId_key" ON "participant_payments"("programId", "userId");
