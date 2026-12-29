-- Per lo studio la verifica in due passaggi diventa obbligatoria (src/lib/auth/protezioni.ts): chi è già dentro senza
-- averla attivata esce da tutti i dispositivi, così al prossimo accesso, dopo la password, la configura (/login/attiva).
-- I clienti non sono toccati. Nessun dato cambia, solo la versione della sessione di amministratori e collaboratori.
UPDATE "User" SET "sessionVersion" = "sessionVersion" + 1 WHERE "ruolo" IN ('ADMIN', 'COLLABORATORE') AND "totpAttivo" = 0;
