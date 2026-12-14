-- Pratiche a passaggi: i passaggi sul modello di adempimento e su ogni attività.

-- AlterTable (null = valgono i passaggi proposti dal catalogo; nessun dato da convertire)
ALTER TABLE "AdempimentoTemplate" ADD COLUMN "passaggi" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "passaggiCreati" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "TaskStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "ordine" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'NORMALE',
    "documenti" TEXT NOT NULL DEFAULT '[]',
    "chiave" TEXT,
    "fattoAt" DATETIME,
    "fattoDaId" TEXT,
    "automatico" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskStep_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskStep_fattoDaId_fkey" FOREIGN KEY ("fattoDaId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- AlterTable (una colonna con riferimento e valore nullo si aggiunge senza ricostruire la tabella)
ALTER TABLE "DocumentRequest" ADD COLUMN "stepId" TEXT REFERENCES "TaskStep" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "TaskStep_taskId_ordine_idx" ON "TaskStep"("taskId", "ordine");

-- CreateIndex
CREATE INDEX "DocumentRequest_stepId_idx" ON "DocumentRequest"("stepId");
