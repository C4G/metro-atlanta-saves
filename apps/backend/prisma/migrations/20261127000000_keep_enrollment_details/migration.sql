-- CreateTable
CREATE TABLE "former_participants" (
    "userId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "removedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "former_participants_pkey" PRIMARY KEY ("userId","programId")
);

-- AddForeignKey
ALTER TABLE "former_participants" ADD CONSTRAINT "former_participants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "former_participants" ADD CONSTRAINT "former_participants_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

