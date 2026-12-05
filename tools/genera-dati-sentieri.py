#!/usr/bin/env python3
"""Importa i GPX esportati, li ripulisce e genera i dati dei sentieri.

Uso: python3 tools/genera-dati-sentieri.py

Passi eseguiti:
- legge i file GPX presenti in data/gpx/ (cartella locale, ignorata da git);
- rimuove creator, autore, copyright, link e riferimenti esterni dal GPX;
- salva una copia pulita e normalizzata in sentieri/<id>.gpx;
- genera data/trails/<id>.geojson e data/trails/<id>.json;
- aggiorna data/trails/index.json.

I metadati curati di percorso-7-bis non vengono sovrascritti: il file GPX e i
dati gia presenti restano quelli del sito.
"""

import glob
import json
import math
import os
import re
import sys
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape as xml_escape

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GPX_SRC = os.path.join(BASE, "data", "gpx")
GPX_DST = os.path.join(BASE, "sentieri")
TRAILS_DIR = os.path.join(BASE, "data", "trails")
INDEX = os.path.join(TRAILS_DIR, "index.json")

AREA = "Macchia della Magona, Bibbona (LI)"
PROTECTED_IDS = {"percorso-7-bis"}

NAME_OVERRIDES = {
    "percorso-1": "Percorso 1",
    "percorso-1-b": "Percorso 1B",
    "percorso-2": "Percorso 2",
    "percorso-2-bis": "Percorso 2 Bis",
    "percorso-3": "Percorso 3",
    "percorso-3-b": "Percorso 3B",
    "percorso-4": "Percorso 4",
    "percorso-5": "Percorso 5 - Botro Grande - L'Aia Vecchia",
    "percorso-6": "Percorso 6",
    "percorso-7": "Percorso 7",
    "percorso-7-bis": "Percorso 7 Bis",
    "percorso-8": "Percorso 8",
    "percorso-9": "Percorso 9",
    "percorso-9-b": "Percorso 9B",
    "percorso-10": "Percorso 10 - Il Terminino - Golazze Aperte",
    "percorso-10-bis": "Percorso 10 Bis",
    "percorso-11-b": "Percorso 11B",
    "percorso-16--immaginetta-golazze-aperte-452805": "Percorso 16 - Immaginetta - Golazze Aperte",
    "percorso-17": "Percorso 17",
    "22-619280": "Sentiero 22",
    "23-554780": "Sentiero 23",
    "39": "Sentiero 39",
    "il-santo": "Il Santo",
    "la--pruno-455018": "La Pruno",
}

LENGTH_METHOD = "Somma delle distanze geodetiche fra punti consecutivi (Haversine), senza semplificazione."
ELEVATION_METHOD = "Somma grezza delle differenze fra quote consecutive, senza filtro; valori non validati."
NO_ELEVATION_METHOD = "Non calcolabile: il file GPX non contiene quote altimetriche."
ENDPOINT_NOTE = (
    "Il marcatore verde indica il primo punto e quello rosso l'ultimo punto ordinato nel GPX; "
    "non sono waypoint o accessi ufficiali."
)


def local_name(tag):
    return tag.rsplit("}", 1)[-1]


def trail_id_from_filename(filename):
    stem = os.path.splitext(os.path.basename(filename))[0]
    return stem if re.fullmatch(r"[a-z0-9][a-z0-9-]*", stem) else None


def sort_key(trail_id):
    match = re.match(r"^percorso-(\d+)(?:-(bis|b))?(?:-|$)", trail_id or "")
    if not match:
        return (10**9, trail_id or "")
    suffix_order = {"b": 1, "bis": 2}.get(match.group(2), 0)
    return (int(match.group(1)), suffix_order)


def children(element, name):
    return [child for child in element if local_name(child.tag) == name]


def child_text(element, name):
    for child in element:
        if local_name(child.tag) == name:
            return (child.text or "").strip()
    return ""


def trail_name_from_gpx(root):
    for track in children(root, "trk"):
        name = child_text(track, "name")
        if not name:
            continue
        name = re.sub(r"\s*\|\s*[^|]+$", "", name)
        name = re.sub(r"\s+(?:Multi(?:-Use)? Trail|Mountain Biking Trail)\s*-\s*Bibbona\s*$", "", name, flags=re.I)
        name = name.replace('"', "").strip()
        name = re.sub(
            r"^(Percorso \d+) (b|bis)$",
            lambda match: f"{match.group(1)} {'Bis' if len(match.group(2)) > 1 else match.group(2).upper()}",
            name,
            flags=re.I,
        )
        if name:
            return name
    return ""


def clean_gpx(text, name):
    """Rimuove creator e metadati di autore/link, mantenendo intatti i punti."""
    escaped = xml_escape(name)
    text = re.sub(r'creator="[^"]*"', 'creator="Magona Explorer"', text, count=1)
    metadata = f"<metadata>\n\t\t<name>{escaped}</name>\n\t</metadata>"
    if re.search(r"<metadata>.*?</metadata>", text, flags=re.S):
        text = re.sub(r"<metadata>.*?</metadata>", metadata, text, count=1, flags=re.S)
    else:
        text = re.sub(r"(<gpx[^>]*>)", r"\1\n\t" + metadata, text, count=1)
    text = re.sub(r"<author>.*?</author>", "", text, flags=re.S)
    text = re.sub(r"<copyright>.*?</copyright>", "", text, flags=re.S)
    text = re.sub(r"<link\b[^>]*>.*?</link>", "", text, flags=re.S)
    text = re.sub(r"<link\b[^>]*/>", "", text)
    text = re.sub(
        r"(<trk>\s*<name>).*?(</name>)",
        lambda match: f"{match.group(1)}{escaped}{match.group(2)}",
        text,
        count=1,
        flags=re.S,
    )
    return text


def read_tracks(path):
    root = ET.parse(path).getroot()
    segments = []
    elevations = []
    for track in children(root, "trk"):
        for segment in children(track, "trkseg"):
            points = []
            segment_elevations = []
            for point in children(segment, "trkpt"):
                try:
                    lon = float(point.get("lon"))
                    lat = float(point.get("lat"))
                except (TypeError, ValueError):
                    raise ValueError(f"Punto GPX non valido in {os.path.basename(path)}.")
                if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                    raise ValueError(f"Coordinate fuori intervallo in {os.path.basename(path)}.")
                ele_text = child_text(point, "ele")
                ele = float(ele_text) if ele_text else None
                points.append([lon, lat] + ([ele] if ele is not None else []))
                segment_elevations.append(ele)
            if len(points) >= 2:
                segments.append(points)
                elevations.append(segment_elevations)
    if not segments:
        raise ValueError(f"Nessun segmento GPX valido in {os.path.basename(path)}.")
    if not all(ele is not None for segment in elevations for ele in segment):
        segments = [[point[:2] for point in segment] for segment in segments]
    return segments, elevations


def haversine(a, b):
    lon1, lat1 = a[0], a[1]
    lon2, lat2 = b[0], b[1]
    radius = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = phi2 - phi1
    d_lambda = math.radians(lon2 - lon1)
    value = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(value))


def compute_metrics(segments, elevations):
    point_count = sum(len(segment) for segment in segments)
    length_km = 0.0
    for segment in segments:
        for previous, current in zip(segment, segment[1:]):
            length_km += haversine(previous, current)

    has_elevation = all(ele is not None for segment in elevations for ele in segment)
    ascent = descent = 0.0
    if has_elevation:
        for segment in elevations:
            for previous, current in zip(segment, segment[1:]):
                difference = current - previous
                if difference > 0:
                    ascent += difference
                else:
                    descent -= difference

    return {
        "pointCount": point_count,
        "segmentCount": len(segments),
        "lengthKm": round(length_km, 2),
        "lengthMethod": LENGTH_METHOD,
        "ascentM": int(round(ascent)) if has_elevation else None,
        "descentM": int(round(descent)) if has_elevation else None,
        "elevationMethod": ELEVATION_METHOD if has_elevation else NO_ELEVATION_METHOD,
    }, has_elevation


def geometry_for(segments):
    if len(segments) == 1:
        return {"type": "LineString", "coordinates": segments[0]}
    return {"type": "MultiLineString", "coordinates": segments}


def write_json(path, data):
    with open(path, "w", encoding="utf-8", newline="") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def generate_trail_data(trail_id, gpx_path):
    segments, elevations = read_tracks(gpx_path)
    computed, has_elevation = compute_metrics(segments, elevations)
    name = NAME_OVERRIDES.get(trail_id) or trail_name_from_gpx(ET.parse(gpx_path).getroot()) or trail_id
    segments_label = "un segmento originale" if computed["segmentCount"] == 1 else \
        f'{computed["segmentCount"]} segmenti originali'

    geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "nome": name,
                    "descrizione": f"Traccia GPX: {segments_label}, senza collegamenti aggiunti.",
                },
                "geometry": geometry_for(segments),
            }
        ],
    }
    write_json(os.path.join(TRAILS_DIR, f"{trail_id}.geojson"), geojson)

    description = (
        "Traccia ricavata dal file GPX. Nessun collegamento è stato aggiunto alla geometria."
        if has_elevation else
        "Traccia ricavata dal file GPX. Il file non contiene descrizione, quote altimetriche "
        "o dati di verifica sul terreno; nessun collegamento è stato aggiunto alla geometria."
    )

    metadata_path = os.path.join(TRAILS_DIR, f"{trail_id}.json")
    existing = {}
    if os.path.isfile(metadata_path):
        with open(metadata_path, encoding="utf-8") as handle:
            existing = json.load(handle)

    source = existing.get("source") if isinstance(existing.get("source"), dict) else {}
    metadata = {
        "id": trail_id,
        "name": existing.get("name") or name,
        "area": existing.get("area") or AREA,
        "description": existing.get("description") or description,
        "computed": computed,
        "sourceMetrics": existing.get("sourceMetrics") or {
            "status": "da verificare",
            "lengthKm": None,
            "ascentM": None,
            "descentM": None,
            "difficulty": "Non indicata",
            "type": "MTB",
        },
        "surface": existing.get("surface"),
        "lastVerified": existing.get("lastVerified"),
        "source": {
            "name": source.get("name") or "Traccia GPX",
            "url": f"../../sentieri/{trail_id}.gpx",
        },
        "endpointNote": existing.get("endpointNote") or ENDPOINT_NOTE,
    }
    if isinstance(existing.get("access"), dict):
        metadata["access"] = existing["access"]
    write_json(metadata_path, metadata)
    print(
        f"Generato {trail_id}: {computed['pointCount']} punti, "
        f"{computed['lengthKm']:.2f} km"
        + ("" if has_elevation else ", quota non disponibile")
    )


def import_clean_gpx():
    if not os.path.isdir(GPX_SRC):
        print("Nessun file da importare: cartella data/gpx assente.")
        return
    raw_files = sorted(glob.glob(os.path.join(GPX_SRC, "*.gpx")))
    if not raw_files:
        print("Nessun file GPX da importare in data/gpx.")
        return
    seen = set()
    for path in raw_files:
        trail_id = trail_id_from_filename(path)
        if not trail_id:
            print(f"Salto file con nome non riconosciuto: {os.path.basename(path)}")
            continue
        if trail_id in seen:
            sys.exit(f"File GPX duplicato per {trail_id}.")
        seen.add(trail_id)
        if trail_id in PROTECTED_IDS:
            print(f"Salto {trail_id}: i dati curati del sito restano invariati.")
            continue
        root = ET.parse(path).getroot()
        name = NAME_OVERRIDES.get(trail_id) or trail_name_from_gpx(root) or trail_id
        with open(path, encoding="utf-8") as handle:
            raw_text = handle.read()
        cleaned = clean_gpx(raw_text, name)
        os.makedirs(GPX_DST, exist_ok=True)
        with open(os.path.join(GPX_DST, f"{trail_id}.gpx"), "w", encoding="utf-8", newline="") as handle:
            handle.write(cleaned)
        print(f"GPX ripulito: {os.path.basename(path)} -> sentieri/{trail_id}.gpx")


def update_index():
    entries = []
    paths = glob.glob(os.path.join(GPX_DST, "*.gpx"))
    for path in sorted(paths, key=lambda item: sort_key(trail_id_from_filename(item))):
        trail_id = trail_id_from_filename(path)
        if not trail_id:
            sys.exit(f"File GPX con nome non riconosciuto: {os.path.basename(path)}")
        geojson_name = f"{trail_id}.geojson"
        metadata_name = f"{trail_id}.json"
        geojson_path = os.path.join(TRAILS_DIR, geojson_name)
        metadata_path = os.path.join(TRAILS_DIR, metadata_name)
        if not os.path.isfile(geojson_path) or not os.path.isfile(metadata_path):
            sys.exit(f"Dati mancanti per {trail_id}: eseguire prima la generazione.")
        with open(metadata_path, encoding="utf-8") as handle:
            metadata = json.load(handle)
        if metadata.get("id") != trail_id:
            sys.exit(f"ID non coerente in {metadata_name}.")
        entries.append({"id": trail_id, "geojson": geojson_name, "metadata": metadata_name})

    if not entries:
        sys.exit("Nessun sentiero disponibile in sentieri/.")
    write_json(INDEX, {"trails": entries})
    print(f"Indice aggiornato: {len(entries)} sentieri.")


def main():
    import_clean_gpx()
    if not os.path.isdir(GPX_DST):
        sys.exit("Cartella sentieri/ assente.")
    paths = glob.glob(os.path.join(GPX_DST, "*.gpx"))
    for path in sorted(paths, key=lambda item: sort_key(trail_id_from_filename(item))):
        trail_id = trail_id_from_filename(path)
        if not trail_id:
            sys.exit(f"File GPX con nome non riconosciuto: {os.path.basename(path)}")
        if trail_id in PROTECTED_IDS:
            print(f"Mantengo i dati curati di {trail_id}.")
            continue
        generate_trail_data(trail_id, path)
    update_index()


if __name__ == "__main__":
    main()
