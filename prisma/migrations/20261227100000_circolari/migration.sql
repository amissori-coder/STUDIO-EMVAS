-- CreateTable
CREATE TABLE "Circolare" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "wpId" INTEGER NOT NULL,
    "titolo" TEXT NOT NULL,
    "numero" INTEGER,
    "sommario" TEXT,
    "link" TEXT NOT NULL,
    "pdf" TEXT,
    "pubblicataIl" DATETIME NOT NULL,
    "stato" TEXT NOT NULL,
    "subito" BOOLEAN NOT NULL DEFAULT false,
    "vistaIl" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inviataIl" DATETIME
);

-- CreateTable
CREATE TABLE "CircolareInvio" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "circolareId" TEXT NOT NULL,
    "destinatario" TEXT NOT NULL,
    "telefoni" INTEGER NOT NULL DEFAULT 0,
    "email" TEXT NOT NULL DEFAULT 'NO',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CircolareInvio_circolareId_fkey" FOREIGN KEY ("circolareId") REFERENCES "Circolare" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- AlterTable
-- Colonne aggiunte senza ricreare le tabelle: i dati esistenti non si spostano.
ALTER TABLE "Client" ADD COLUMN "circolari" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "avvisoCircolari" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "Circolare_wpId_key" ON "Circolare"("wpId");

-- CreateIndex
CREATE INDEX "Circolare_pubblicataIl_idx" ON "Circolare"("pubblicataIl");

-- CreateIndex
CREATE INDEX "Circolare_stato_idx" ON "Circolare"("stato");

-- CreateIndex
CREATE UNIQUE INDEX "CircolareInvio_circolareId_destinatario_key" ON "CircolareInvio"("circolareId", "destinatario");

