#!/usr/bin/env python3
"""Il PDF di una circolare per la clientela con la grafica dello studio.

    python3 strumenti/circolari/pdf.py originale.pdf file/documenti/2027/3_titolo_breve.pdf

Toglie dal modello di partenza la riga «Inserire intestazione dello Studio» e il nome dell'editore dal piè di pagina, e
sistema la copertina come nelle circolari già pubblicate: «Circolari per la clientela», il titolo, il logo Emvas in basso
a destra. Le scritte si tolgono davvero dal file, non si coprono. Il testo della circolare non si tocca: alla fine si
confronta con l'originale parola per parola e, se qualcosa non torna, il PDF non si scrive. Serve pypdf.
"""
import io
import re
import sys
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, ByteStringObject, ContentStream, DecodedStreamObject, FloatObject, NameObject, NumberObject, TextStringObject

QUI = Path(__file__).resolve().parent
LOGO = QUI.parent.parent / "risorse/img/logo.png"
EDITORE = "EUTEKNE"
SEGNAPOSTO = "inserire intestazione dello studio"
PIEDE = 60  # sotto questa altezza (punti dal fondo) c'è il piè di pagina
# la copertina delle circolari già pubblicate, in punti dal fondo della pagina
SCRITTA_SU = 692  # bordo alto di «Circolari per la clientela»
TITOLO_SU = 500  # bordo alto del titolo, salvo i titoli lunghi
LOGO_LARGO = 156


class Fermo(Exception):
    """Il PDF non è fatto come gli altri: meglio fermarsi che pubblicare una pagina sbagliata."""


def byte(x):
    return x.original_bytes if isinstance(x, (TextStringObject, ByteStringObject)) else b""


class Pagina:
    """Le istruzioni di una pagina, con la posizione di ogni scritta."""

    def __init__(self, pagina, scrittore):
        self.pagina, self.scrittore = pagina, scrittore
        self.ops = ContentStream(pagina.get_contents(), scrittore).operations
        self.larghezze = {}
        for nome, f in pagina["/Resources"].get("/Font", {}).items():
            f = f.get_object()
            if "/Widths" in f:
                self.larghezze[nome] = (f["/FirstChar"], [float(w.get_object()) for w in f["/Widths"].get_object()])

    def scritte(self):
        """(posizione dell'istruzione, testo, stato) per ogni scritta; lo stato dice carattere, corpo e punto della pagina."""
        s = {"f": None, "tc": 0.0, "tw": 0.0, "m": [1, 0, 0, 1, 0, 0], "tl": 0.0, "tm": None}
        for i, (a, op) in enumerate(self.ops):
            op = op.decode() if isinstance(op, bytes) else op
            if op == "BT":
                s["m"], s["tm"] = [1, 0, 0, 1, 0, 0], None
            elif op == "Tm":
                s["m"], s["tm"] = [float(x) for x in a], i
            elif op in ("Td", "TD", "T*"):
                x, y = (0, -s["tl"]) if op == "T*" else (float(a[0]), float(a[1]))
                if op == "TD":
                    s["tl"] = -y
                m = s["m"]
                s["m"] = m[:4] + [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]]
            elif op == "TL":
                s["tl"] = float(a[0])
            elif op == "Tf":
                s["f"], s["corpo"] = a[0], float(a[1])
            elif op == "Tc":
                s["tc"] = float(a[0])
            elif op == "Tw":
                s["tw"] = float(a[0])
            elif op in ("Tj", "TJ"):
                pezzi = a[0] if op == "TJ" else [a[0]]
                yield i, b"".join(byte(x) for x in pezzi).decode("cp1252", "replace"), dict(s)

    def togli(self, i, parola, s):
        """Toglie una parola (e lo spazio dopo) da una scritta e tira indietro quello che segue sulla stessa riga."""
        a, op = self.ops[i]
        pezzi = list(a[0]) if (op in (b"TJ", "TJ")) else [a[0]]
        testo = b"".join(byte(x) for x in pezzi)
        inizio = testo.upper().index(parola.encode())
        fine = inizio + len(parola)
        while fine < len(testo) and testo[fine : fine + 1] == b" ":
            fine += 1
        prima, larghezze = self.larghezze[s["f"]]
        nuovi, k, tolto = [], 0, 0.0
        for x in pezzi:
            if not byte(x):  # un avvicinamento fra lettere: se sta fra quelle tolte va via con loro
                if inizio < k <= fine:
                    tolto -= float(x) / 1000 * s["corpo"]
                else:
                    nuovi.append(x)
                continue
            resta = b""
            for b in byte(x):
                if inizio <= k < fine:
                    tolto += larghezze[b - prima] / 1000 * s["corpo"] + s["tc"] + (s["tw"] if b == 32 else 0)
                else:
                    resta += bytes([b])
                k += 1
            if resta:
                nuovi.append(ByteStringObject(resta))
        self.ops[i] = ([ArrayObject(nuovi)], b"TJ")
        for j in range(i + 1, len(self.ops)):
            b, op = self.ops[j]
            op = op.decode() if isinstance(op, bytes) else op
            if op in ("ET", "Tm", "T*"):
                break
            if op in ("Td", "TD"):
                if abs(float(b[1])) < 0.001:
                    self.ops[j] = ([FloatObject(round(float(b[0]) - tolto, 4)), b[1]], op.encode())
                break

    def chiudi(self, dopo=b""):
        c = ContentStream(None, self.scrittore)
        c.operations = self.ops
        nuovo = DecodedStreamObject()
        nuovo.set_data(c.get_data() + dopo)
        self.pagina[NameObject("/Contents")] = self.scrittore._add_object(nuovo.flate_encode())


def immagine_logo(scrittore):
    """Il logo del sito come immagine del PDF; dove il PNG è trasparente si vede il bianco del foglio."""
    from PIL import Image

    img = Image.open(LOGO).convert("RGBA")
    foglio = Image.new("RGB", img.size, "white")
    foglio.paste(img, mask=img.getchannel("A"))
    x = DecodedStreamObject()
    x.set_data(foglio.tobytes())
    x = x.flate_encode()
    x.update({NameObject("/Type"): NameObject("/XObject"), NameObject("/Subtype"): NameObject("/Image"), NameObject("/Width"): NumberObject(img.width), NameObject("/Height"): NumberObject(img.height), NameObject("/ColorSpace"): NameObject("/DeviceRGB"), NameObject("/BitsPerComponent"): NumberObject(8)})
    return scrittore._add_object(x), img.height / img.width


def copertina(p, scrittore):
    """Segnaposto via, scritta e titolo in alto come nelle altre circolari, logo in basso a destra. Restituisce il titolo."""
    titolo, tolta = [], False
    for i, testo, s in list(p.scritte()):
        corpo = s["m"][3] * s["corpo"]
        if testo.strip().lower() == SEGNAPOSTO:
            p.ops[i] = ([ArrayObject()], b"TJ")
            tolta = True
        elif corpo > 19 and testo.strip() and s["m"][5] > PIEDE:
            titolo.append((s["tm"], testo, s["m"][5], corpo))
    if not tolta:
        raise Fermo("in copertina non c'è «Inserire intestazione dello Studio»: il modello è cambiato")
    if not titolo:
        raise Fermo("in copertina non si trova il titolo")
    immagini = [i for i, (_, op) in enumerate(p.ops) if op in (b"Do", "Do")]
    if len(immagini) != 1:
        raise Fermo(f"in copertina ci sono {len(immagini)} immagini invece di una")
    cm = max(i for i in range(immagini[0]) if p.ops[i][1] in (b"cm", "cm"))
    a = [float(x) for x in p.ops[cm][0]]
    p.ops[cm] = ([FloatObject(x) for x in a[:5]] + [FloatObject(round(SCRITTA_SU - a[3], 2))], b"cm")
    # il titolo sale tutto insieme: si spostano i punti da cui partono le sue righe
    alto, basso = max(y + c * 0.8 for _, _, y, c in titolo), min(y for _, _, y, _ in titolo)
    su = min(TITOLO_SU, SCRITTA_SU - a[3] - 60) - alto
    if len(titolo) > 5:
        su += 30
    for tm in {t for t, *_ in titolo}:
        m = [float(x) for x in p.ops[tm][0]]
        p.ops[tm] = ([FloatObject(x) for x in m[:5]] + [FloatObject(round(m[5] + su, 2))], b"Tm")
    logo, forma = immagine_logo(scrittore)
    p.pagina["/Resources"]["/XObject"][NameObject("/LogoStudio")] = logo
    alt = LOGO_LARGO * forma
    y = min(basso + su - 86, 299) - alt
    if y < PIEDE + 20:
        raise Fermo("il titolo è troppo lungo: il logo finirebbe sul piè di pagina")
    p.chiudi(f"\nq {LOGO_LARGO} 0 0 {alt:.2f} {538.3 - LOGO_LARGO:.2f} {y:.2f} cm /LogoStudio Do Q\n".encode())
    return re.sub(r"\s+", " ", " ".join(t for _, t, *_ in titolo)).strip()


def testo_di(pdf):
    """Il testo pagina per pagina, senza spazi: quello che si confronta prima e dopo."""
    import pdfplumber

    with pdfplumber.open(pdf) as d:
        return ["".join(c["text"] for c in p.chars) for p in d.pages]


def prepara(origine, arrivo):
    byte_origine = Path(origine).read_bytes()
    scrittore = PdfWriter(clone_from=PdfReader(io.BytesIO(byte_origine)))
    titolo = None
    for n, pagina in enumerate(scrittore.pages):
        p = Pagina(pagina, scrittore)
        nel_piede = 0
        for i, testo, s in list(p.scritte()):
            if EDITORE in testo.upper():
                if s["m"][5] > PIEDE:
                    raise Fermo(f"pagina {n + 1}: il nome dell'editore è nel testo («{testo.strip()[:80]}»), da guardare a mano")
                p.togli(i, EDITORE, s)
                nel_piede += 1
        if nel_piede != 1:
            raise Fermo(f"pagina {n + 1}: nel piè di pagina il nome dell'editore compare {nel_piede} volte, me ne aspettavo una")
        if n == 0:
            titolo = copertina(p, scrittore)
        else:
            p.chiudi()
        # i collegamenti al sito dell'editore si tolgono, gli altri restano
        if "/Annots" in pagina:
            tieni = [x for x in pagina["/Annots"].get_object() if EDITORE.lower() not in str(x.get_object().get("/A", "")).lower()]
            pagina[NameObject("/Annots")] = ArrayObject(tieni)
    radice = scrittore.root_object
    for k in ("/Metadata", "/OpenAction"):
        if k in radice:
            del radice[k]
    prima = testo_di(io.BytesIO(byte_origine))
    m = re.search(r"NUMERO\s*(\d+)\s*-\s*(\d+)\s*([A-Z]+)\s*(\d{4})", re.sub(r"\s+", " ", prima[0]))
    if not m:
        raise Fermo("nel piè di pagina non si leggono numero e data")
    numero, giorno, mese, anno = m.groups()
    scrittore.metadata = {"/Title": f"Circolare n. {numero}/{anno} - {titolo}", "/Author": "Emvas STP S.r.l."}
    esce = io.BytesIO()
    scrittore.write(esce)

    # il testo di prima, tolte le due scritte, deve essere identico a quello di dopo
    def liscio(t):
        return re.sub(r"\s+", "", t).lower()

    dopo = testo_di(io.BytesIO(esce.getvalue()))
    for n, (a, b) in enumerate(zip(prima, dopo, strict=True)):
        a = liscio(a).replace("circolarieutekne", "circolari", 1).replace(SEGNAPOSTO.replace(" ", ""), "")
        if sorted(a) != sorted(liscio(b)) or (n and a != liscio(b)):
            raise Fermo(f"pagina {n + 1}: il testo non è più quello dell'originale")
    if EDITORE.lower() in " ".join(dopo).lower() or EDITORE.lower().encode() in esce.getvalue().lower():
        raise Fermo("nel PDF resta il nome dell'editore")
    Path(arrivo).parent.mkdir(parents=True, exist_ok=True)
    Path(arrivo).write_bytes(esce.getvalue())
    print(f"Circolare n. {numero} del {giorno} {mese.lower()} {anno}\nTitolo: {titolo}\nPagine: {len(dopo)}\nScritto: {arrivo}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    try:
        prepara(*sys.argv[1:])
    except Fermo as e:
        sys.exit(f"NON PREPARATO, {e}")
