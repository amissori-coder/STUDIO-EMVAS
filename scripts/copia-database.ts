// Copia coerente del database, fatta dall'interno dell'applicazione.
//
// Uso (dal contenitore):  npx tsx scripts/copia-database.ts /app/data/copie/emvas-20261130-0230.db
//
// Serve quando il backup non può leggere il file del database dall'esterno in sicurezza. Su macOS
// l'applicazione gira dentro la macchina virtuale di Docker: i blocchi che SQLite mette sul file non
// sono visibili al Mac, quindi una copia fatta dal Mac mentre l'applicazione scrive potrebbe risultare
// rovinata. «VACUUM INTO» scrive invece un database completo e integro, visto da dentro.
// Sui server Linux deploy/backup.sh continua a usare sqlite3 direttamente.
import { PrismaClient } from "@prisma/client";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

try {
  process.loadEnvFile();
} catch {
  // nessun file .env: valgono le variabili d'ambiente (come nel contenitore)
}

async function main() {
  const destinazione = path.resolve(process.argv[2] ?? "");
  if (!process.argv[2] || !destinazione.endsWith(".db")) {
    console.error("Indica il file di destinazione, con estensione .db: npx tsx scripts/copia-database.ts /percorso/copia.db");
    process.exit(2);
  }
  if (existsSync(destinazione)) {
    console.error(`[copia] ${destinazione} esiste già: non sovrascrivo una copia precedente.`);
    process.exit(1);
  }
  mkdirSync(path.dirname(destinazione), { recursive: true });

  const prisma = new PrismaClient();
  try {
    // il percorso è un parametro di sistema, non un dato dell'utente; l'apice va comunque raddoppiato
    await prisma.$executeRawUnsafe(`VACUUM INTO '${destinazione.replace(/'/g, "''")}'`);
  } catch (e) {
    rmSync(destinazione, { force: true });
    console.error("[copia] la copia del database non è riuscita:", (e as Error).message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }

  // la copia si controlla prima di dichiararla buona
  const copia = new PrismaClient({ datasources: { db: { url: `file:${destinazione}` } } });
  try {
    const esito = await copia.$queryRawUnsafe<{ quick_check: string }[]>("PRAGMA quick_check");
    if (esito[0]?.quick_check !== "ok") throw new Error(`controllo di integrità: ${JSON.stringify(esito[0])}`);
  } catch (e) {
    rmSync(destinazione, { force: true });
    console.error("[copia] la copia non è integra ed è stata scartata:", (e as Error).message);
    process.exit(1);
  } finally {
    await copia.$disconnect();
  }
  console.log(`[copia] database copiato in ${destinazione}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
