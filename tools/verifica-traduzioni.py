#!/usr/bin/env python3
"""Verifica la copertura del catalogo inglese usato dal sito.

Il catalogo i18n/en.js è indicizzato dal testo italiano (stile gettext): questo
script raccoglie i testi traducibili delle pagine HTML e delle chiamate
MagonaI18n.t(...) nei file JavaScript, poi segnala le voci mancanti.

Uso:
  python3 tools/verifica-traduzioni.py            # controlla e segnala le mancanze
  python3 tools/verifica-traduzioni.py --elenco   # elenca tutti i testi raccolti
"""

import argparse
import html.parser
import json
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
CATALOGO = BASE / "i18n" / "en.js"
CARTELLE_PAGINE = [BASE, BASE / "sentieri"]
TEMPLATE_SENTIERO = BASE / "tools" / "template-sentiero.html"
CARTELLA_JS = BASE / "js"

TAG_SENZA_TESTO = {"script", "style", "noscript", "textarea", "pre", "code", "svg"}
TAG_VUOTI = {"area", "base", "br", "col", "embed", "hr", "img", "input",
             "link", "meta", "param", "source", "track", "wbr"}
ATTRIBUTI_TRADUCIBILI = ("aria-label", "title", "placeholder", "alt")
RE_CHIAMATA_T = re.compile(
    r'(?<![A-Za-z0-9_$.])(?:t|terrainT|weatherT|siteT|homeT)\(\s*"((?:[^"\\]|\\.)*)"'
)


class Raccoglitore(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pila = []
        self.ignorati = 0
        self.testi = set()
        self.attributi = set()

    def handle_starttag(self, tag, attrs):
        coppie = dict(attrs)
        ignora = "data-i18n-ignore" in coppie
        if self.ignorati == 0 and not ignora:
            for nome in ATTRIBUTI_TRADUCIBILI:
                valore = (coppie.get(nome) or "").strip()
                if valore:
                    self.attributi.add(valore)
            if tag == "meta" and coppie.get("name") == "description":
                valore = (coppie.get("content") or "").strip()
                if valore:
                    self.attributi.add(valore)
        if tag not in TAG_VUOTI:
            self.pila.append((tag, ignora))
            if ignora:
                self.ignorati += 1

    def handle_startendtag(self, tag, attrs):
        coppie = dict(attrs)
        if self.ignorati == 0 and "data-i18n-ignore" not in coppie:
            for nome in ATTRIBUTI_TRADUCIBILI:
                valore = (coppie.get(nome) or "").strip()
                if valore:
                    self.attributi.add(valore)

    def handle_endtag(self, tag):
        while self.pila:
            nome, ignora = self.pila.pop()
            if ignora:
                self.ignorati = max(0, self.ignorati - 1)
            if nome == tag:
                break

    def handle_data(self, data):
        if self.ignorati > 0:
            return
        if any(nome in TAG_SENZA_TESTO for nome, _ in self.pila):
            return
        testo = data.strip()
        if testo:
            self.testi.add(testo)


def pagine_html():
    for cartella in CARTELLE_PAGINE:
        for percorso in sorted(cartella.glob("*.html")):
            if percorso.is_file():
                yield percorso
    if TEMPLATE_SENTIERO.is_file():
        yield TEMPLATE_SENTIERO


def raccogli_html():
    testi, attributi = set(), set()
    for percorso in pagine_html():
        raccoglitore = Raccoglitore()
        raccoglitore.feed(percorso.read_text(encoding="utf-8"))
        raccoglitore.close()
        testi.update(raccoglitore.testi)
        attributi.update(raccoglitore.attributi)
    return testi, attributi


def raccogli_javascript():
    testi = set()
    for percorso in sorted(CARTELLA_JS.glob("*.js")):
        sorgente = percorso.read_text(encoding="utf-8")
        for trovato in RE_CHIAMATA_T.finditer(sorgente):
            try:
                testi.add(json.loads(f'"{trovato.group(1)}"'))
            except json.JSONDecodeError:
                testi.add(trovato.group(1))
    return testi


def raccogli_dati():
    """Testi che finiscono nelle pagine generate dai dati (schede, punti)."""
    testi = set()
    indice = BASE / "data" / "trails" / "index.json"
    if indice.is_file():
        for voce in json.loads(indice.read_text(encoding="utf-8")).get("trails", []):
            percorso = BASE / "data" / "trails" / voce.get("metadata", "")
            if not percorso.is_file():
                continue
            meta = json.loads(percorso.read_text(encoding="utf-8"))
            for chiave in ("name", "area", "description", "endpointNote"):
                if isinstance(meta.get(chiave), str):
                    testi.add(meta[chiave])
            for gruppo in ("computed", "sourceMetrics", "access"):
                dati = meta.get(gruppo)
                if isinstance(dati, dict):
                    for valore in dati.values():
                        if isinstance(valore, str):
                            testi.add(valore)
                        elif isinstance(valore, list):
                            testi.update(str(elemento) for elemento in valore)
    poi = BASE / "data" / "poi.geojson"
    if poi.is_file():
        for elemento in json.loads(poi.read_text(encoding="utf-8")).get("features", []):
            descrizione = (elemento.get("properties") or {}).get("descrizione")
            if isinstance(descrizione, str):
                testi.add(descrizione)
    return testi


def carica_messaggi():
    if not CATALOGO.is_file():
        return set()
    sorgente = CATALOGO.read_text(encoding="utf-8")
    sorgente = re.sub(r"(?m)^\s*//.*$", "", sorgente)
    trovato = re.search(r'"messages"\s*:\s*\{', sorgente)
    if not trovato:
        return set()
    inizio = trovato.end() - 1
    profondita = 0
    in_stringa = False
    escape = False
    fine = None
    for indice in range(inizio, len(sorgente)):
        carattere = sorgente[indice]
        if in_stringa:
            if escape:
                escape = False
            elif carattere == "\\":
                escape = True
            elif carattere == '"':
                in_stringa = False
            continue
        if carattere == '"':
            in_stringa = True
        elif carattere == "{":
            profondita += 1
        elif carattere == "}":
            profondita -= 1
            if profondita == 0:
                fine = indice + 1
                break
    if fine is None:
        return set()
    oggetto = sorgente[inizio:fine]
    oggetto = re.sub(r",(\s*})", r"\1", oggetto)
    return set(json.loads(oggetto).keys())


def nomi_propri():
    nomi = {"Magona Explorer", "Macchia della Magona, Bibbona (LI)"}
    indice = BASE / "data" / "trails" / "index.json"
    if indice.is_file():
        for voce in json.loads(indice.read_text(encoding="utf-8")).get("trails", []):
            percorso = BASE / "data" / "trails" / voce.get("metadata", "")
            if percorso.is_file():
                nome = json.loads(percorso.read_text(encoding="utf-8")).get("name")
                if isinstance(nome, str) and not nome.startswith("Percorso "):
                    nomi.add(nome)
    poi = BASE / "data" / "poi.geojson"
    if poi.is_file():
        for elemento in json.loads(poi.read_text(encoding="utf-8")).get("features", []):
            nome = (elemento.get("properties") or {}).get("nome")
            if isinstance(nome, str):
                nomi.add(nome)
    return nomi


NON_TRADURRE = {
    "Home", "Liberty", "Positron", "Satellite", "Gravel", "MTB", "Singletrack",
    "CC BY 4.0", "112", "Esri", "Open-Meteo", "Open-Meteo.com", "OpenFreeMap",
    "OpenMapTiles", "OpenStreetMap", "OpenStreetMap contributors",
    "Amazon Web Services", "Open-Meteo GmbH", "Mapzen / Tilezen;",
    "unpkg/Cloudflare", "tilezen/joerd — attribution.md",
}


REGOLE_DINAMICHE = [
    re.compile(r"^Percorso \d"),
    re.compile(r"^.+ — Magona Explorer$"),
    re.compile(r"^Scheda del percorso .+ — Macchia della Magona, Bibbona \(LI\)\.$"),
    re.compile(r"^(?:Tracciato|Profilo altimetrico) (?:del|di|della|dei|delle) .+$"),
    re.compile(r"^Difficoltà (?!non indicata$).+$"),
    re.compile(r"^.+ \((?:dichiarato|preliminare|da verificare)\)$"),
    re.compile(r"^.+ \((?:calcolata|scheda)\)$"),
    re.compile(r"^Fonte: .+$"),
    re.compile(r"^\+?\d+(?:[.,]\d+)? m / −\d+(?:[.,]\d+)? m(?: \(scheda\))?$"),
    re.compile(r"^\d+ punti, \d+ segment[oi]$"),
    re.compile(r"^Somma delle distanze geodetiche fra punti consecutivi \(Haversine\), senza semplificazione\..+$"),
    re.compile(r"^Somma grezza delle differenze fra quote consecutive, senza filtro; valori non validati\..+$"),
    re.compile(r"^· quote GPX da .+$"),
    re.compile(r"^Profilo altimetrico · quote GPX da .+$"),
    re.compile(r"^(?:[\d\s.,+\-−/×°%()]+)(?:km|m|mm|W/m²|m³/m³)?$"),
    re.compile(r"^(?:https?://|www\.).+$"),
    re.compile(r"^[^A-Za-zÀ-ÿ]+$"),
]


def ignorabile(testo, nomi):
    if "{{" in testo or "}}" in testo:
        return True
    return (testo in nomi or testo in NON_TRADURRE or
            any(regola.match(testo) for regola in REGOLE_DINAMICHE))


def main():
    argomenti = argparse.ArgumentParser(description=__doc__)
    argomenti.add_argument("--elenco", action="store_true", help="elenca tutti i testi raccolti")
    argomenti.add_argument("--inutilizzate", action="store_true",
                           help="elenca anche le voci del catalogo non usate direttamente")
    opzioni = argomenti.parse_args()

    testi_html, attributi_html = raccogli_html()
    testi_js = raccogli_javascript()
    testi_dati = raccogli_dati()
    raccolti = testi_html | attributi_html | testi_js | testi_dati
    nomi = nomi_propri()
    traducibili = {testo for testo in raccolti if not ignorabile(testo, nomi)}
    messaggi = carica_messaggi()

    if opzioni.elenco:
        for testo in sorted(traducibili):
            print(testo)
        print(f"\nTotale: {len(traducibili)} testi unici "
              f"(HTML {len(testi_html | attributi_html)}, JS {len(testi_js)}).", file=sys.stderr)
        return 0

    mancanti = sorted(traducibili - messaggi)
    inutilizzate = sorted(messaggi - raccolti)

    print(f"Testi traducibili: {len(traducibili)}")
    print(f"Voci nel catalogo: {len(messaggi)}")
    print(f"Traduzioni mancanti: {len(mancanti)}")
    for testo in mancanti:
        print("  MANCA:", repr(testo))
    if inutilizzate:
        print(f"Voci non usate direttamente nel codice (possono servire a dati e testi dinamici): {len(inutilizzate)}")
        if opzioni.inutilizzate:
            for testo in inutilizzate:
                print("  NON USATA:", repr(testo))
    return 1 if mancanti else 0


if __name__ == "__main__":
    sys.exit(main())

