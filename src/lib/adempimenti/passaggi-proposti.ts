// I passaggi proposti per gli adempimenti principali del catalogo: valgono finché lo studio non li
// modifica (AdempimentoTemplate.passaggi = null). Sono un punto di partenza, non una regola: ogni studio
// lavora a modo suo e li cambia dal catalogo. Gli adempimenti che non compaiono qui restano senza passaggi.
//
// Gli `id` non vanno cambiati: sono le colonne della tabella per adempimento e restano scritti sulle
// pratiche già avviate.
import type { PassaggioModello } from "@/lib/adempimenti/passaggi";

const lavoro = (id: string, nome: string): PassaggioModello => ({ id, nome, tipo: "NORMALE", documenti: [] });
const raccolta = (documenti: string[], nome = "Raccolta documenti"): PassaggioModello => ({ id: "raccolta", nome, tipo: "DOCUMENTI", documenti });

const QUIETANZA = lavoro("quietanza", "Quietanza di pagamento");
const F24 = lavoro("f24", "F24 al cliente");
const INVIO = lavoro("invio", "Invio telematico");

/** Un versamento: si calcola, si manda l'F24 al cliente, si archivia la quietanza. */
const VERSAMENTO = [lavoro("calcolo", "Calcolo"), F24, QUIETANZA];
const LIQUIDAZIONE_IVA = [lavoro("registrazioni", "Registrazioni del periodo"), lavoro("liquidazione", "Liquidazione"), F24, QUIETANZA];
/** Una comunicazione telematica fatta con i dati che lo studio ha già. */
const COMUNICAZIONE = [lavoro("controllo", "Controllo dei dati"), lavoro("predisposizione", "Predisposizione"), INVIO, lavoro("ricevuta", "Ricevuta archiviata")];
const DICHIARAZIONE_SOCIETA = [lavoro("dati", "Dati di bilancio e riprese fiscali"), lavoro("elaborazione", "Elaborazione"), INVIO, lavoro("ricevuta", "Ricevuta al cliente")];
const DOCUMENTI_PERSONA = [
  "Certificazione Unica (CU) e altri redditi dell'anno",
  "Spese sanitarie e altre spese detraibili",
  "Interessi del mutuo, assicurazioni e contributi versati",
  "Variazioni di familiari a carico, immobili e terreni",
];
const DICHIARAZIONE_PERSONA = [raccolta(DOCUMENTI_PERSONA), lavoro("elaborazione", "Elaborazione"), lavoro("firma", "Controllo e firma del cliente"), INVIO, lavoro("ricevuta", "Ricevuta al cliente")];

export const PASSAGGI_PROPOSTI: Record<string, PassaggioModello[]> = {
  // IVA
  IVA_LIQ_MENSILE: LIQUIDAZIONE_IVA,
  IVA_LIQ_TRIMESTRALE: LIQUIDAZIONE_IVA,
  IVA_SALDO_ANNUALE: VERSAMENTO,
  IVA_ACCONTO: VERSAMENTO,
  LIPE: COMUNICAZIONE,
  IVA_DICHIARAZIONE: COMUNICAZIONE,
  IVA_TR: COMUNICAZIONE,
  INTRASTAT: COMUNICAZIONE,
  ESTEROMETRO: COMUNICAZIONE,
  BOLLO_FE: VERSAMENTO,

  // Imposte dirette e dichiarazioni
  IMPOSTE_SALDO_ACCONTO: VERSAMENTO,
  IMPOSTE_SECONDO_ACCONTO: VERSAMENTO,
  REDDITI_PF: DICHIARAZIONE_PERSONA,
  MODELLO_730: DICHIARAZIONE_PERSONA,
  REDDITI_SP: DICHIARAZIONE_SOCIETA,
  REDDITI_SC: DICHIARAZIONE_SOCIETA,
  REDDITI_ENC: DICHIARAZIONE_SOCIETA,
  IRAP: DICHIARAZIONE_SOCIETA,

  // Lavoro e previdenza
  F24_RITENUTE_CONTRIBUTI: [lavoro("dati", "Ritenute e contributi del mese"), F24, QUIETANZA],
  UNIEMENS: COMUNICAZIONE,
  CU: [lavoro("dati", "Dati dei percipienti"), lavoro("elaborazione", "Elaborazione"), INVIO, lavoro("consegna", "Consegna ai percipienti")],
  MODELLO_770: [
    raccolta(["F24 delle ritenute versate nell'anno", "Certificazioni Uniche rilasciate"]),
    lavoro("quadratura", "Quadratura di ritenute e versamenti"),
    INVIO,
    lavoro("ricevuta", "Ricevuta al cliente"),
  ],
  TFR_IMPOSTA_SOSTITUTIVA: VERSAMENTO,
  INAIL_AUTOLIQUIDAZIONE: [lavoro("dati", "Retribuzioni e dichiarazione delle retribuzioni"), F24, QUIETANZA],
  INPS_ARTIGIANI_COMMERCIANTI: VERSAMENTO,
  INPS_GESTIONE_SEPARATA: VERSAMENTO,

  // Societario, camerale, tributi locali
  BILANCIO_APPROVAZIONE: [
    raccolta(["Estratti conto al 31 dicembre", "Inventario di magazzino al 31 dicembre", "Elenco di crediti e debiti da verificare"]),
    lavoro("chiusura", "Scritture di chiusura e assestamento"),
    lavoro("bozza", "Bozza di bilancio e nota integrativa"),
    lavoro("assemblea", "Verbale di assemblea e approvazione"),
  ],
  BILANCIO_DEPOSITO: [lavoro("pratica", "Bilancio in formato XBRL e pratica"), lavoro("firma", "Firma digitale"), lavoro("deposito", "Deposito al Registro Imprese"), lavoro("ricevuta", "Ricevuta al cliente")],
  TASSA_LIBRI_SOCIALI: VERSAMENTO,
  DIRITTO_CAMERALE: VERSAMENTO,
  IMU: VERSAMENTO,
  DICHIARAZIONE_IMU: COMUNICAZIONE,

  // Percorsi su misura
  AVVIO_SRL: [
    raccolta(
      ["Documento d'identità e codice fiscale di ogni socio", "Denominazione, sede, oggetto sociale, capitale e quote", "Dati di chi amministrerà la società"],
      "Documenti e dati dei soci",
    ),
    lavoro("incarico", "Incarico e adeguata verifica antiriciclaggio"),
    lavoro("statuto", "Statuto e atto costitutivo con il notaio"),
    lavoro("pec", "PEC e firma digitale dell'amministratore"),
    lavoro("atto", "Versamento del capitale e firma dell'atto"),
    lavoro("registro", "Registro Imprese e partita IVA"),
    lavoro("previdenza", "Posizioni INPS e INAIL"),
    lavoro("libri", "Libri sociali e tassa di concessione"),
    lavoro("autorizzazioni", "SCIA o autorizzazioni, se l'attività le richiede"),
    lavoro("contabilita", "Conto corrente, fatturazione elettronica e impianto contabile"),
    lavoro("scheda", "Scheda cliente completa e adempimenti pianificati"),
  ],
};
