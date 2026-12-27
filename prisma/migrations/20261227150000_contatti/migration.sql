-- CreateTable
CREATE TABLE "BozzaCircolare" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titolo" TEXT NOT NULL,
    "numero" INTEGER,
    "introduzione" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "pdfNome" TEXT NOT NULL,
    "pdfPercorso" TEXT NOT NULL,
    "mancanti" TEXT,
    "wpId" INTEGER,
    "wpPdf" TEXT,
    "wpModificata" TEXT,
    "link" TEXT,
    "pubblicataIl" DATETIME,
    "creataDaId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BozzaCircolare_creataDaId_fkey" FOREIGN KEY ("creataDaId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Contatto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "nome" TEXT,
    "azienda" TEXT,
    "telefono" TEXT,
    "note" TEXT,
    "origine" TEXT NOT NULL,
    "iscrizione" TEXT,
    "iscrittoIl" DATETIME,
    "disiscrittoIl" DATETIME,
    "daComunicare" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Categoria" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Comunicazione" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "oggetto" TEXT NOT NULL,
    "testo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "filtro" TEXT NOT NULL,
    "stato" TEXT NOT NULL,
    "quando" DATETIME,
    "aggiungiDopo" BOOLEAN NOT NULL DEFAULT false,
    "problema" TEXT,
    "inviataIl" DATETIME,
    "creataDaId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Comunicazione_creataDaId_fkey" FOREIGN KEY ("creataDaId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComunicazioneInvio" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "comunicazioneId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "esito" TEXT NOT NULL DEFAULT 'IN_CORSO',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ComunicazioneInvio_comunicazioneId_fkey" FOREIGN KEY ("comunicazioneId") REFERENCES "Comunicazione" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "_CategoriaToContatto" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_CategoriaToContatto_A_fkey" FOREIGN KEY ("A") REFERENCES "Categoria" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_CategoriaToContatto_B_fkey" FOREIGN KEY ("B") REFERENCES "Contatto" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BozzaCircolare_updatedAt_idx" ON "BozzaCircolare"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Contatto_email_key" ON "Contatto"("email");

-- CreateIndex
CREATE INDEX "Contatto_iscrizione_idx" ON "Contatto"("iscrizione");

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_nome_key" ON "Categoria"("nome");

-- CreateIndex
CREATE INDEX "Comunicazione_stato_idx" ON "Comunicazione"("stato");

-- CreateIndex
CREATE INDEX "ComunicazioneInvio_email_idx" ON "ComunicazioneInvio"("email");

-- CreateIndex
CREATE INDEX "ComunicazioneInvio_createdAt_idx" ON "ComunicazioneInvio"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ComunicazioneInvio_comunicazioneId_email_key" ON "ComunicazioneInvio"("comunicazioneId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "_CategoriaToContatto_AB_unique" ON "_CategoriaToContatto"("A", "B");

-- CreateIndex
CREATE INDEX "_CategoriaToContatto_B_index" ON "_CategoriaToContatto"("B");

