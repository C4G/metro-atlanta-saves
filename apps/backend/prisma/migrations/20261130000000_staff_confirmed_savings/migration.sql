-- AlterTable
ALTER TABLE "checkpoints" ADD COLUMN "reportedSavedMoney" DOUBLE PRECISION,
ADD COLUMN "savingsConfirmedAt" TIMESTAMP(3),
ADD COLUMN "savingsConfirmedById" TEXT,
ADD COLUMN "savingsRejectedAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "checkpoints" ADD CONSTRAINT "checkpoints_savingsConfirmedById_fkey" FOREIGN KEY ("savingsConfirmedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Approved months keep their amount as confirmed
UPDATE "checkpoints" AS c
SET "savingsConfirmedAt" = c."updatedAt"
WHERE c."savedMoney" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "images" AS i WHERE i."checkpointId" = c."id" AND i."imageVerified");

-- Unreviewed amounts were typed by participants, so they wait for staff
UPDATE "checkpoints"
SET "reportedSavedMoney" = "savedMoney", "savedMoney" = NULL
WHERE "savedMoney" IS NOT NULL AND "savingsConfirmedAt" IS NULL;
