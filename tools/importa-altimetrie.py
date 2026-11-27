#!/usr/bin/env python3
"""Inserisce le quote per punto nei GPX a partire da data/altimetrie/<id>.tsv.

Uso: python3 tools/importa-altimetrie.py

Formato accettato: tabella TSV o CSV con una riga per punto e le colonne
latitude, longitude e altitude (m); sono riconosciute anche le intestazioni
lat/lon/ele/quota. Le altre colonne vengono ignorate. Per ogni file
<id>.tsv o <id>.csv aggiorna sentieri/<id>.gpx aggiungendo o sostituendo <ele>.

Dopo l'importazione eseguire:

    python3 tools/genera-dati-sentieri.py
    python3 tools/genera-pagine-sentieri.py
"""

import csv
import glob
import os
import re
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALT_DIR = os.path.join(BASE, "data", "altimetrie")
GPX_DIR = os.path.join(BASE, "sentieri")
ID_PATTERN = re.compile(r"^(percorso-\d+)(-bis|-b)?$")
TRKPT_PATTERN = re.compile(r"<trkpt\b([^>]*?)(?:/>|>(.*?)</trkpt>)", re.S)
ATTR_PATTERN = re.compile(r'([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"')


def normalize_header(value):
    return re.sub(r"[^a-z]", "", (value or "").lower())


def parse_number(value):
    cleaned = re.sub(r"[^0-9,.\-]", "", value or "").replace(",", ".")
    if cleaned in ("", "-", ".", "-."):
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def coordinate_key(lat, lon):
    return (round(lat, 5), round(lon, 5))


def format_elevation(value):
    text = f"{value:.3f}".rstrip("0").rstrip(".")
    return text or "0"


def read_elevations(path):
    with open(path, encoding="utf-8-sig", newline="") as handle:
        sample = handle.readline()
        delimiter = "\t" if "\t" in sample else ";" if ";" in sample else ","
        handle.seek(0)
        reader = csv.DictReader(handle, delimiter=delimiter)
        fields = reader.fieldnames or []
        lat_field = lon_field = ele_field = None
        for field in fields:
            key = normalize_header(field)
            if key.startswith("lat") and lat_field is None:
                lat_field = field
            elif (key.startswith("lon") or key.startswith("lng")) and lon_field is None:
                lon_field = field
            elif (key.startswith("alt") or key.startswith("ele") or key.startswith("quota")) and ele_field is None:
                ele_field = field
        if not (lat_field and lon_field and ele_field):
            sys.exit(f"Colonne latitude/longitude/altitude mancanti in {os.path.basename(path)}.")
        elevations = {}
        for row in reader:
            lat = parse_number(row.get(lat_field))
            lon = parse_number(row.get(lon_field))
            elevation = parse_number(row.get(ele_field))
            if lat is None or lon is None or elevation is None:
                continue
            elevations[coordinate_key(lat, lon)] = elevation
    if not elevations:
        sys.exit(f"Nessuna quota valida in {os.path.basename(path)}.")
    return elevations


def lookup_elevation(elevations, lat, lon):
    key = coordinate_key(lat, lon)
    if key in elevations:
        return elevations[key]
    best_value = None
    best_distance = 1e-8
    for (candidate_lat, candidate_lon), value in elevations.items():
        distance = (candidate_lat - lat) ** 2 + (candidate_lon - lon) ** 2
        if distance < best_distance:
            best_distance = distance
            best_value = value
    return best_value


def update_gpx(gpx_path, elevations):
    with open(gpx_path, encoding="utf-8") as handle:
        text = handle.read()
    missing = []
    used = 0

    def replace(match):
        nonlocal used
        attributes = match.group(1)
        inner = match.group(2) or ""
        values = {key: value for key, value in ATTR_PATTERN.findall(attributes)}
        try:
            lat = float(values["lat"])
            lon = float(values["lon"])
        except (KeyError, TypeError, ValueError):
            missing.append("punto senza lat/lon valide")
            return match.group(0)
        elevation = lookup_elevation(elevations, lat, lon)
        if elevation is None:
            missing.append(f"{lat:.5f}, {lon:.5f}")
            return match.group(0)
        used += 1
        inner_clean = re.sub(r"<ele>.*?</ele>", "", inner, flags=re.S)
        leading = re.match(r"\s*", inner_clean).group(0)
        rest = inner_clean[len(leading):]
        if rest:
            new_inner = f"{leading}<ele>{format_elevation(elevation)}</ele>{rest}"
        else:
            new_inner = f"<ele>{format_elevation(elevation)}</ele>"
        return f"<trkpt{attributes}>{new_inner}</trkpt>"

    updated = TRKPT_PATTERN.sub(replace, text)
    return updated, used, missing


def main():
    if not os.path.isdir(ALT_DIR):
        sys.exit("Cartella data/altimetrie assente.")
    files = sorted(
        glob.glob(os.path.join(ALT_DIR, "*.tsv")) +
        glob.glob(os.path.join(ALT_DIR, "*.csv"))
    )
    if not files:
        sys.exit("Nessun file di altimetria in data/altimetrie.")
    updated = []
    errors = []
    for path in files:
        trail_id = os.path.splitext(os.path.basename(path))[0]
        if not ID_PATTERN.match(trail_id):
            print(f"Salto file con nome non riconosciuto: {os.path.basename(path)}")
            continue
        gpx_path = os.path.join(GPX_DIR, f"{trail_id}.gpx")
        if not os.path.isfile(gpx_path):
            errors.append(trail_id)
            print(f"ERRORE {trail_id}: GPX non trovato in sentieri/.")
            continue
        elevations = read_elevations(path)
        updated_text, used, missing = update_gpx(gpx_path, elevations)
        if missing:
            errors.append(trail_id)
            examples = ", ".join(missing[:5])
            print(
                f"ERRORE {trail_id}: {len(missing)} punti GPX senza quota "
                f"({examples}). File non modificato."
            )
            continue
        with open(gpx_path, "w", encoding="utf-8", newline="") as handle:
            handle.write(updated_text)
        extra = len(elevations) - used
        message = f"Altimetria aggiornata: {trail_id} ({used} punti)"
        if extra > 0:
            message += f"; {extra} righe non abbinate"
        print(message)
        updated.append(trail_id)
    if updated:
        print("Ora esegui: python3 tools/genera-dati-sentieri.py e python3 tools/genera-pagine-sentieri.py")
    if errors:
        sys.exit(1)


if __name__ == "__main__":
    main()
