-- CreateTable
CREATE TABLE "payment_proofs" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "path" TEXT NOT NULL,

    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_proofs_paymentId_idx" ON "payment_proofs"("paymentId");

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "participant_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CopyExistingProofs
INSERT INTO "payment_proofs" ("id", "createdAt", "paymentId", "name", "type", "path")
SELECT gen_random_uuid()::text, "createdAt", "id", "proofName", "proofType", "proofPath"
FROM "participant_payments";

-- AlterTable
ALTER TABLE "participant_payments" DROP COLUMN "proofName",
DROP COLUMN "proofPath",
DROP COLUMN "proofType";
