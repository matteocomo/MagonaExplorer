#!/usr/bin/env python3
"""Unisce le informazioni delle schede in data/schede-sentieri.csv ai metadati.

Uso: python3 tools/importa-schede-sentieri.py

Ogni riga della tabella aggiorna data/trails/<id>.json. I campi vuoti non
modificano i dati esistenti. Dopo l'importazione rigenerare le pagine con:

    python3 tools/genera-pagine-sentieri.py

Colonne della tabella:
id; distanza_km; salita_m; discesa_m; difficolta; tipologia; tipo_bici;
attivita; direzione; visibilita; cani; ebike; fondo; ultima_verifica; descrizione

Le attività multiple si separano con "|". I numeri accettano virgola o punto.
"""

import csv
import json
import os
import re
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(BASE, "data", "schede-sentieri.csv")
TRAILS_DIR = os.path.join(BASE, "data", "trails")
DEFAULT_SOURCE = "Scheda del percorso"
METRIC_FIELDS = ("distanza_km", "salita_m", "discesa_m", "difficolta", "tipologia", "tipo_bici")


def parse_number(value):
    cleaned = re.sub(r"[^0-9,.\-]", "", value or "").replace(",", ".")
    if cleaned in ("", "-", ".", "-."):
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def parse_activities(value):
    if not value:
        return []
    parts = value.split("|") if "|" in value else value.split(",")
    return [part.strip() for part in parts if part.strip()]


def main():
    if not os.path.isfile(CSV_PATH):
        sys.exit(f"Scheda non trovata: {CSV_PATH}")
    updated = []
    with open(CSV_PATH, encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle, delimiter=";")
        headers = [field.strip().lower() for field in (reader.fieldnames or [])]
        if "id" not in headers:
            sys.exit("La scheda deve avere una colonna 'id'.")
        for raw in reader:
            row = {(key or "").strip().lower(): (value or "").strip() for key, value in raw.items()}
            trail_id = row.get("id")
            if not trail_id or trail_id.startswith("#"):
                continue
            if not any(row.get(field) for field in METRIC_FIELDS) and not any(
                row.get(field) for field in ("attivita", "direzione", "visibilita", "cani", "ebike", "fondo", "ultima_verifica", "descrizione")
            ):
                continue
            path = os.path.join(TRAILS_DIR, f"{trail_id}.json")
            if not os.path.isfile(path):
                print(f"Salto {trail_id}: metadati assenti.")
                continue
            with open(path, encoding="utf-8") as file_handle:
                metadata = json.load(file_handle)
            before = json.dumps(metadata, ensure_ascii=False, sort_keys=True)

            metrics = metadata.get("sourceMetrics")
            if not isinstance(metrics, dict):
                metrics = {}
                metadata["sourceMetrics"] = metrics
            applied = False
            distance = parse_number(row.get("distanza_km"))
            climb = parse_number(row.get("salita_m"))
            descent = parse_number(row.get("discesa_m"))
            if distance is not None:
                metrics["lengthKm"] = abs(distance)
                applied = True
            if climb is not None:
                metrics["ascentM"] = abs(climb)
                applied = True
            if descent is not None:
                metrics["descentM"] = abs(descent)
                applied = True
            if row.get("difficolta"):
                metrics["difficulty"] = row["difficolta"]
                applied = True
            if row.get("tipologia"):
                metrics["type"] = row["tipologia"]
                applied = True
            if row.get("tipo_bici"):
                metrics["bikeType"] = row["tipo_bici"]
                applied = True
            if applied:
                metrics["status"] = "dichiarato"
                source = metadata.get("source")
                if not isinstance(source, dict):
                    source = {}
                    metadata["source"] = source
                source["name"] = DEFAULT_SOURCE

            access = metadata.get("access")
            if not isinstance(access, dict):
                access = {}
            access_updated = False
            activity_list = parse_activities(row.get("attivita"))
            if activity_list:
                access["activities"] = activity_list
                access_updated = True
            for csv_key, json_key in (
                ("direzione", "direction"),
                ("visibilita", "visibility"),
                ("cani", "dogsAllowed"),
                ("ebike", "ebikeAllowed"),
            ):
                if row.get(csv_key):
                    access[json_key] = row[csv_key]
                    access_updated = True
            if access_updated:
                metadata["access"] = access

            if row.get("fondo"):
                metadata["surface"] = row["fondo"]
            if row.get("ultima_verifica"):
                metadata["lastVerified"] = row["ultima_verifica"]
            if row.get("descrizione"):
                metadata["description"] = row["descrizione"]

            after = json.dumps(metadata, ensure_ascii=False, sort_keys=True)
            if after != before:
                with open(path, "w", encoding="utf-8", newline="") as file_handle:
                    json.dump(metadata, file_handle, ensure_ascii=False, indent=2)
                    file_handle.write("\n")
                updated.append(trail_id)
                print(f"Scheda aggiornata: {trail_id}")
            else:
                print(f"Nessuna modifica: {trail_id}")
    print("Schede modificate:", ", ".join(updated) if updated else "nessuna")


if __name__ == "__main__":
    main()
