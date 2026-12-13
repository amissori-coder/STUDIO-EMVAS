-- Allegati delle email salvati da soli nella cartella «Da smistare» del cliente.

-- AlterTable
ALTER TABLE "DocumentFolder" ADD COLUMN "sistema" TEXT;

-- AlterTable
ALTER TABLE "Document" ADD COLUMN "automatico" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "EmailMessage" ADD COLUMN "allegatiStato" TEXT;
ALTER TABLE "EmailMessage" ADD COLUMN "allegatiTentativi" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "EmailMessage_allegatiStato_idx" ON "EmailMessage"("allegatiStato");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentFolder_clientId_sistema_key" ON "DocumentFolder"("clientId", "sistema");

-- Le email ricevute con allegati e ancora senza cliente: i loro allegati si salveranno da soli appena
-- qualcuno le associa. Quelle già associate restano come sono (per loro c'è «Salva tra i documenti»):
-- la posta già smistata non si riversa tutta insieme tra i documenti.
UPDATE "EmailMessage" SET "allegatiStato" = 'DA_SALVARE'
WHERE "hasAttachments" = 1
  AND "clientId" IS NULL
  AND ("labelIds" IS NULL OR "labelIds" NOT LIKE '%SENT%')
  AND lower("fromAddr") NOT IN (SELECT lower("googleEmail") FROM "GoogleAccount")
  AND lower("fromAddr") NOT IN (SELECT lower("email") FROM "User" WHERE "ruolo" <> 'CLIENTE');
