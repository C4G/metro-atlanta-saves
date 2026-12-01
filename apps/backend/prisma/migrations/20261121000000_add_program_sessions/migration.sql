-- CreateTable
CREATE TABLE "program_sessions" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "programId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "timeZone" TEXT NOT NULL DEFAULT 'America/New_York',
    "place" TEXT,
    "link" TEXT,
    "reminderDaysBefore" INTEGER,
    "reminderSentAt" TIMESTAMP(3),

    CONSTRAINT "program_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "program_sessions_programId_startsAt_idx" ON "program_sessions"("programId", "startsAt");

-- AddForeignKey
ALTER TABLE "program_sessions" ADD CONSTRAINT "program_sessions_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

