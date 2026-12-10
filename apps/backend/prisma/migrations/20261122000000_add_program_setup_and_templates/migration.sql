-- DropIndex
DROP INDEX "participant_payments_programId_userId_key";

-- AlterTable
ALTER TABLE "participant_payments" ADD COLUMN     "stage" TEXT NOT NULL DEFAULT 'final';

-- AlterTable
ALTER TABLE "programs" ADD COLUMN     "setup" JSONB,
ADD COLUMN     "templateId" TEXT,
ADD COLUMN     "workshops" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "workshop_attendance" (
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workshop" TEXT NOT NULL,
    "attendedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workshop_attendance_pkey" PRIMARY KEY ("programId","userId","workshop")
);

-- CreateTable
CREATE TABLE "participant_checkins" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "note" TEXT NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "participant_checkins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_templates" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "months" INTEGER NOT NULL DEFAULT 6,
    "setup" JSONB NOT NULL,
    "workshops" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tasks" JSONB NOT NULL DEFAULT '[]',
    "sessions" JSONB NOT NULL DEFAULT '[]',
    "updatedById" TEXT,

    CONSTRAINT "program_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "participant_checkins_programId_userId_idx" ON "participant_checkins"("programId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "participant_payments_programId_userId_stage_key" ON "participant_payments"("programId", "userId", "stage");

-- AddForeignKey
ALTER TABLE "workshop_attendance" ADD CONSTRAINT "workshop_attendance_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workshop_attendance" ADD CONSTRAINT "workshop_attendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participant_checkins" ADD CONSTRAINT "participant_checkins_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participant_checkins" ADD CONSTRAINT "participant_checkins_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participant_checkins" ADD CONSTRAINT "participant_checkins_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_templates" ADD CONSTRAINT "program_templates_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "program_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

