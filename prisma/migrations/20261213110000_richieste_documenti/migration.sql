-- Richieste di documenti dallo studio al cliente (area clienti).

-- CreateTable
CREATE TABLE "DocumentRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "titolo" TEXT NOT NULL,
    "nota" TEXT,
    "folderId" TEXT,
    "scadenza" DATETIME,
    "stato" TEXT NOT NULL DEFAULT 'APERTA',
    "taskId" TEXT,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consegnataAt" DATETIME,
    "chiusaAt" DATETIME,
    "solleciti" INTEGER NOT NULL DEFAULT 0,
    "sollecitoAt" DATETIME,
    CONSTRAINT "DocumentRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DocumentRequest_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "DocumentFolder" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DocumentRequest_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DocumentRequest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- AlterTable (una colonna con riferimento e valore nullo si aggiunge senza ricostruire la tabella dei documenti)
ALTER TABLE "Document" ADD COLUMN "requestId" TEXT REFERENCES "DocumentRequest" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Document_requestId_idx" ON "Document"("requestId");

-- CreateIndex
CREATE INDEX "DocumentRequest_clientId_stato_idx" ON "DocumentRequest"("clientId", "stato");

-- CreateIndex
CREATE INDEX "DocumentRequest_stato_scadenza_idx" ON "DocumentRequest"("stato", "scadenza");
