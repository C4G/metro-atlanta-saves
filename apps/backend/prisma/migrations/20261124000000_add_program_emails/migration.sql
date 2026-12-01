-- CreateTable
CREATE TABLE "program_emails" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "programId" TEXT NOT NULL,
    "senderId" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "groupLabel" TEXT NOT NULL,
    "sentCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "program_emails_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_email_recipients" (
    "emailId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "program_email_recipients_pkey" PRIMARY KEY ("emailId","userId")
);

-- CreateIndex
CREATE INDEX "program_emails_programId_createdAt_idx" ON "program_emails"("programId", "createdAt");

-- AddForeignKey
ALTER TABLE "program_emails" ADD CONSTRAINT "program_emails_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_emails" ADD CONSTRAINT "program_emails_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "program_email_recipients_userId_idx" ON "program_email_recipients"("userId");

-- AddForeignKey
ALTER TABLE "program_email_recipients" ADD CONSTRAINT "program_email_recipients_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "program_emails"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_email_recipients" ADD CONSTRAINT "program_email_recipients_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
