#!/usr/bin/env python3
"""Dal PDF di una circolare al testo per il sito, e il controllo che i due dicano la stessa cosa.

    python3 strumenti/circolari/testo.py bozza circolare.pdf             scrive l'HTML da mettere dopo «<!-- testo -->»
    python3 strumenti/circolari/testo.py confronta circolare.pdf articolo.html    elenca ogni parola in più, in meno o diversa

La bozza va riletta: titoli (in minuscolo, con le sigle maiuscole), tabelle e note a piè di pagina. Il confronto deve
finire senza differenze: sul sito non si aggiunge, non si toglie e non si riassume niente della circolare. Serve pdfplumber.
"""
import difflib
import html
import re
import sys
from collections import Counter

import pdfplumber

PIEDE = 780  # dal bordo alto, in punti: più giù c'è il piè di pagina
PUNTI = "\uf0b7\u2022\uf0a7\uf0d8\uf06e"
TRATTO = r"[-\u2010\u2011\u00ad]"


def righe(pagina):
    """Le righe della pagina, fuori dalle tabelle: ognuna è un elenco di lettere da sinistra a destra."""
    tabelle = [t for t in pagina.find_tables() if len(t.rows) > 1 and max(len(r.cells) for r in t.rows) > 1 and any((c or "").strip() for r in t.extract() for c in r)]

    def dentro(c):
        x, y = (c["x0"] + c["x1"]) / 2, (c["top"] + c["bottom"]) / 2
        return any(t.bbox[0] <= x <= t.bbox[2] and t.bbox[1] <= y <= t.bbox[3] for t in tabelle)

    esce = []
    for c in sorted((c for c in pagina.chars if c["top"] < PIEDE and not dentro(c)), key=lambda c: c["bottom"]):
        # le lettere in apice hanno la base più in alto: stanno nella riga che le contiene
        if esce and c["bottom"] - esce[-1]["base"] < 4.5:
            esce[-1]["c"].append(c)
        elif c["text"].strip():
            esce.append({"base": c["bottom"], "c": [c]})
    for r in esce:
        r["c"].sort(key=lambda c: c["x0"])
        while r["c"] and not r["c"][-1]["text"].strip():
            r["c"].pop()
        r["corpo"] = Counter(round(c["size"], 1) for c in r["c"] if c["text"].strip()).most_common(1)[0][0]
        r["base"] = Counter(round(c["bottom"], 1) for c in r["c"] if abs(c["size"] - r["corpo"]) < 0.3).most_common(1)[0][0]
        r["x0"], r["x1"] = r["c"][0]["x0"], r["c"][-1]["x1"]
    esce = [r for r in esce if r["c"]]
    for t in tabelle:
        esce.append({"base": t.bbox[1], "tabella": t.extract()})
    return sorted(esce, key=lambda r: r["base"])


def scrivi(lettere, corpo):
    """Le lettere di una riga in HTML, con corsivo e apici."""
    pezzi, prima = [], None
    for c in lettere:
        t = c["text"]
        if prima is not None and t != " " and prima["text"] != " " and c["x0"] - prima["x1"] > corpo * 0.18:
            pezzi.append((" ", pezzi[-1][1]))
        prima = c
        apice = c["size"] < corpo * 0.8 and t.strip()
        pezzi.append((t, "sup" if apice else "em" if "Italic" in c["fontname"] else ""))
    fuori, ora = "", ""
    for t, stile in pezzi:
        if t == " ":
            fuori += " "
            continue
        if stile != ora:
            coda = re.search(r"\s*$", fuori).group()
            if ora:
                fuori = fuori[: len(fuori) - len(coda)] + f"</{ora}>" + coda
            if stile:
                fuori += f"<{stile}>"
            ora = stile
        fuori += html.escape(t, quote=False)
    return re.sub(r"\s+", " ", fuori + (f"</{ora}>" if ora else "")).strip()


def unisci(a, b, titolo=False):
    """Due righe dello stesso capoverso. Il trattino a fine riga sparisce solo se divide una parola."""
    if titolo and re.search(rf"[A-ZÀÈÉÌÒÙ]{TRATTO}$", a) and re.match(r"[A-ZÀÈÉÌÒÙ]", b):
        return a[:-1] + b
    if re.search(rf"[a-zàèéìòù]{TRATTO}(</em>)?$", a) and re.match(r"(<em>)?[a-zàèéìòù]", b) and not re.search(rf"\d{TRATTO}$", a):
        a = re.sub(rf"{TRATTO}((?:</em>)?)$", r"\1", a)
        return re.sub(r"</em><em>", "", a + b)
    if re.search(rf"[\dA-Za-z]{TRATTO}(</em>)?$", a) and re.match(r"(<em>)?\w", b):
        return a + b
    return re.sub(r"</em> <em>", " ", f"{a} {b}")


def blocchi(pdf):
    """I blocchi del testo, dalla seconda pagina: [tipo, HTML]. I numeri dei paragrafi non si tengono: li conta «tolti»."""
    fatti, tolti = [], ""
    with pdfplumber.open(pdf) as d:
        for pagina in d.pages[1:]:
            rr = righe(pagina)
            destra = max((r["x1"] for r in rr if "c" in r), default=0)
            prima = None
            for r in rr:
                if "tabella" in r:
                    fatti.append(["table", r["tabella"]])
                    prima = None
                    continue
                corpo = r["corpo"]
                tutte = [c for c in r["c"] if c["text"].strip()]
                neretto = sum("Bold" in c["fontname"] for c in tutte) / len(tutte)
                corsivo = sum("Italic" in c["fontname"] for c in tutte) / len(tutte)
                punto = tutte[0]["text"] in PUNTI or "Symbol" in tutte[0]["fontname"]
                testo = "".join(c["text"] for c in r["c"]).strip()
                numero = re.match(r"(\d+(?:\.\d+)*)\.?\s+(?=\S)", testo)
                if neretto > 0.9 and corsivo > 0.7:
                    tipo = "h4"
                elif neretto > 0.9 and numero and corpo > 10.8:
                    tipo = "h2"
                elif neretto > 0.9 and (numero or testo.upper() == testo):
                    tipo = "h3" if not numero or numero.group(1).count(".") < 2 else "h4"
                else:
                    tipo = "li" if punto else "p"
                lettere = r["c"]
                if punto:
                    k = lettere.index(tutte[0]) + 1
                    lettere = lettere[k:]
                    tolti += tutte[0]["text"]
                    while lettere and not lettere[0]["text"].strip():
                        lettere = lettere[1:]
                elif numero and tipo in ("h2", "h3", "h4"):
                    n = len(numero.group(1).replace(" ", ""))
                    tolti += "".join(c["text"] for c in tutte[:n])
                    lettere = lettere[lettere.index(tutte[n - 1]) + 1 :]
                    while lettere and lettere[0]["text"] in " .":
                        lettere = lettere[1:]
                scritto = scrivi(lettere, corpo)
                if tipo[0] == "h":
                    scritto = re.sub(r"</?em>", "", scritto)
                ultimo = fatti[-1] if fatti else None
                vicina = prima is not None and r["base"] - prima["base"] < 1.55 * corpo
                aperto = ultimo is not None and isinstance(ultimo[1], str) and not re.search(r"[.;:!?»”](</em>|</sup>|<sup>\d+</sup>)*$", ultimo[1])
                segue = ultimo is not None and not punto and (
                    # un titolo su due righe
                    (tipo[0] == "h" and ultimo[0] == tipo and vicina and not numero)
                    # la riga prima arriva al margine, oppure la frase è rimasta aperta (anche a cavallo di due pagine)
                    or (tipo == "p" and ultimo[0] in ("p", "li") and (vicina and prima["x1"] > destra - 14 or aperto or prima is None and scritto[:1].islower()))
                )
                if segue:
                    ultimo[1] = unisci(ultimo[1], scritto, tipo[0] == "h")
                else:
                    fatti.append([tipo, scritto])
                prima = r
    return fatti, tolti


def in_minuscolo(titolo, sigle, nomi):
    """«EFFETTI AI FINI IRPEF» → «Effetti ai fini IRPEF», con le sigle che nel testo sono sempre maiuscole."""
    if titolo.upper() != titolo:
        return titolo
    t = re.sub(r"[^\W\d_]+", lambda m: m.group() if m.group() in sigle else nomi.get(m.group(), m.group().lower()), titolo)
    k = re.search(r"[^\W\d_]", t)
    return t[: k.start()] + t[k.start()].upper() + t[k.start() + 1 :] if k else t


def bozza(fatti):
    corrente = " ".join(re.sub(r"<[^>]+>", "", b[1]) for b in fatti if b[0] in ("p", "li"))
    parole = Counter(re.findall(r"[^\W\d_]+", corrente))
    sigle = {w for w in parole if len(w) > 1 and w.isupper() and parole[w] > parole.get(w.lower(), 0)}
    nomi = {w.upper(): w for w in parole if w[:1].isupper() and not w.isupper() and w.lower() not in parole and re.search(rf"[a-zàèéìòù,’'] ?{w}\b", corrente)}
    esce, lista = [], []

    def chiudi():
        if lista:
            esce.append("<ul>" + "".join(f"<li>{x}</li>" for x in lista) + "</ul>")
            lista.clear()

    for tipo, x in fatti:
        if tipo == "li":
            lista.append(x)
            continue
        chiudi()
        if tipo == "table":
            cella = lambda c: html.escape(re.sub(rf"([a-zàèéìòù]){TRATTO}\n([a-zàèéìòù])", r"\1\2", c or "").replace("\n", " "), quote=False)
            esce.append("<table><tbody>" + "".join("<tr>" + "".join(f"<{t}>{cella(c)}</{t}>" for c in riga for t in ["th" if n == 0 else "td"]) + "</tr>" for n, riga in enumerate(x)) + "</tbody></table>")
        else:
            esce.append(f"<{tipo}>{in_minuscolo(x, sigle, nomi) if tipo[0] == 'h' else x}</{tipo}>")
    chiudi()
    return "\n".join(esce)


def parole(testo):
    testo = html.unescape(re.sub(r"<(/?)(sup|em|strong|b|i|u|a|span)\b[^>]*>", "", testo))
    testo = re.sub(r"<[^>]+>", " ", testo).lower().replace("’", "'").replace("–", "-")
    return re.findall(r"[^\W_]+|[%€§]", testo)


def lettere(testo):
    return Counter(c for c in testo.lower() if c.isalnum())


def confronta(pdf, articolo):
    corpo = open(articolo, encoding="utf-8").read()
    corpo = corpo.split("<!-- testo -->", 1)[-1]
    guai = []
    # la lettura del PDF deve aver preso tutto: si contano le lettere della pagina, senza passare dalle righe
    fatti, tolti = blocchi(pdf)
    fatto = bozza(fatti)
    with pdfplumber.open(pdf) as d:
        pagina = lettere("".join(c["text"] for p in d.pages[1:] for c in p.chars if c["top"] < PIEDE))
    letto = lettere(html.unescape(re.sub(r"<[^>]+>", " ", fatto)) + tolti)
    if pagina != letto:
        guai.append(f"la lettura del PDF non torna: mancano {dict(pagina - letto)}, in più {dict(letto - pagina)}")
    a, b = parole(fatto), parole(corpo)
    for op, i, j, k, l in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op != "equal":
            guai.append(f"…{' '.join(a[max(0, i - 6):i])} [PDF: {' '.join(a[i:j]) or 'niente'} | sito: {' '.join(b[k:l]) or 'niente'}] {' '.join(a[j:j + 4])}…")
    for g in guai:
        print(g)
    print(f"{len(a)} parole nella circolare, {len(b)} sul sito: {len(guai)} differenze" if guai else f"{len(a)} parole, tutte uguali")
    return 1 if guai else 0


if __name__ == "__main__":
    v = sys.argv[1:]
    if len(v) == 2 and v[0] == "bozza":
        print(bozza(blocchi(v[1])[0]))
    elif len(v) == 3 and v[0] == "confronta":
        sys.exit(confronta(v[1], v[2]))
    else:
        sys.exit(__doc__)
