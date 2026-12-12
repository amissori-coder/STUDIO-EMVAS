-- AlterTable
ALTER TABLE "Client" ADD COLUMN "driveFolderId" TEXT;

-- AlterTable
ALTER TABLE "Document" ADD COLUMN "driveError" TEXT;
ALTER TABLE "Document" ADD COLUMN "driveFileId" TEXT;

-- AlterTable
ALTER TABLE "DocumentFolder" ADD COLUMN "driveFolderId" TEXT;

-- AlterTable
ALTER TABLE "GoogleAccount" ADD COLUMN "calendarError" TEXT;
ALTER TABLE "GoogleAccount" ADD COLUMN "calendarId" TEXT;
ALTER TABLE "GoogleAccount" ADD COLUMN "calendarSyncAt" DATETIME;
ALTER TABLE "GoogleAccount" ADD COLUMN "contactGroup" TEXT;
ALTER TABLE "GoogleAccount" ADD COLUMN "contactsError" TEXT;
ALTER TABLE "GoogleAccount" ADD COLUMN "contactsSyncAt" DATETIME;

-- CreateTable
CREATE TABLE "GoogleLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "chiave" TEXT NOT NULL,
    "googleId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GoogleLink_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "GoogleLink_accountId_tipo_idx" ON "GoogleLink"("accountId", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "GoogleLink_accountId_tipo_chiave_key" ON "GoogleLink"("accountId", "tipo", "chiave");
