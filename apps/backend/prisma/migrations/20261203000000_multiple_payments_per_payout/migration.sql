-- DropIndex
DROP INDEX "participant_payments_programId_userId_stage_key";

-- CreateIndex
CREATE INDEX "participant_payments_programId_userId_idx" ON "participant_payments"("programId", "userId");
