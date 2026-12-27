-- Gli iscritti non passano più da Mailchimp: via la chiave salvata e l'annotazione sulle cancellazioni da riportare.
DELETE FROM "Setting" WHERE "key" LIKE 'mailchimp.%';
UPDATE "Contatto" SET "iscrizione" = NULL WHERE "iscrizione" = 'IN_ATTESA';
ALTER TABLE "Contatto" DROP COLUMN "daComunicare";
