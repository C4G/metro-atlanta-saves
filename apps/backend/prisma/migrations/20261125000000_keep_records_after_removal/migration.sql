
-- DropForeignKey
ALTER TABLE "checkpoints" DROP CONSTRAINT "checkpoints_userId_programId_fkey";

-- DropForeignKey
ALTER TABLE "requirement_completions" DROP CONSTRAINT "requirement_completions_userId_programId_fkey";

-- CreateIndex
CREATE INDEX "checkpoints_programId_userId_idx" ON "checkpoints"("programId", "userId");

-- CreateIndex
CREATE INDEX "requirement_completions_programId_idx" ON "requirement_completions"("programId");

-- AddForeignKey
ALTER TABLE "checkpoints" ADD CONSTRAINT "checkpoints_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkpoints" ADD CONSTRAINT "checkpoints_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_completions" ADD CONSTRAINT "requirement_completions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_completions" ADD CONSTRAINT "requirement_completions_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

