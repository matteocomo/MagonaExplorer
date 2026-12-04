#!/usr/bin/env python3
"""Valida data/poi.geojson e i campi opzionali dei punti d'interesse."""

import json
import re
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse


BASE = Path(__file__).resolve().parent.parent
POI_PATH = BASE / "data" / "poi.geojson"
SIGNAL_PATH = BASE / "data" / "segnale.geojson"

CATEGORIES = {"acqua", "parcheggio", "interesse", "natura", "borgo", "barbecue", "ristoro"}
SECTIONS = {"luoghi", "servizi"}
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
LON_MIN, LON_MAX = 10.30, 11.00
LAT_MIN, LAT_MAX = 43.00, 43.50


def valid_date(value):
    if not isinstance(value, str) or not DATE.fullmatch(value):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def valid_url(value):
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def validate_signal(errors, warnings):
    if not SIGNAL_PATH.is_file():
        errors.append("ERRORE: file mancante: data/segnale.geojson")
        return 0
    try:
        data = json.loads(SIGNAL_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        errors.append(f"segnale.geojson: JSON non valido: {error}")
        return 0

    if not isinstance(data, dict) or data.get("type") != "FeatureCollection":
        errors.append("segnale.geojson: deve contenere una FeatureCollection.")
        return 0
    features = data.get("features")
    if not isinstance(features, list):
        errors.append("segnale.geojson: 'features' deve essere un array.")
        return 0

    ids = {}
    coordinates = {}
    valid_quality = {"assente", "scarsa", "buona"}
    valid_operators = {"TIM", "Vodafone", "WindTre", "Iliad", "altro"}

    for index, feature in enumerate(features, start=1):
        label = f"segnale Feature {index}"
        if not isinstance(feature, dict) or feature.get("type") != "Feature":
            errors.append(f"{label}: deve essere una Feature.")
            continue
        geometry = feature.get("geometry")
        if not isinstance(geometry, dict) or geometry.get("type") != "Point":
            errors.append(f"{label}: geometry deve essere Point.")
            continue
        coord = geometry.get("coordinates")
        if not isinstance(coord, list) or len(coord) != 2:
            errors.append(f"{label}: coordinates deve essere [longitudine, latitudine].")
            continue
        lon, lat = coord
        if (not isinstance(lon, (int, float)) or isinstance(lon, bool) or
                not isinstance(lat, (int, float)) or isinstance(lat, bool)):
            errors.append(f"{label}: coordinate non numeriche.")
            continue
        if not (LON_MIN <= lon <= LON_MAX and LAT_MIN <= lat <= LAT_MAX):
            errors.append(
                f"{label}: coordinate fuori dall'area Magona "
                f"({LON_MIN}-{LON_MAX} E, {LAT_MIN}-{LAT_MAX} N)."
            )
        coord_key = (lon, lat)
        if coord_key in coordinates:
            errors.append(
                f"{label}: coordinate duplicate (prima in Feature {coordinates[coord_key]})."
            )
        else:
            coordinates[coord_key] = index

        properties = feature.get("properties")
        if not isinstance(properties, dict):
            errors.append(f"{label}: properties deve essere un oggetto.")
            continue

        poi_id = properties.get("id")
        if not isinstance(poi_id, str) or not SLUG.fullmatch(poi_id):
            errors.append(f"{label}: id non valido; usare uno slug minuscolo.")
        elif poi_id in ids:
            errors.append(f"{label}: id duplicato '{poi_id}'.")
        else:
            ids[poi_id] = index

        quality = properties.get("qualita")
        if quality not in valid_quality:
            errors.append(
                f"{label}: qualita non valida {quality!r}; "
                "valori ammessi: assente, scarsa, buona."
            )
        operator = properties.get("operatore")
        if operator not in valid_operators:
            errors.append(
                f"{label}: operatore non valido {operator!r}; "
                "valori ammessi: TIM, Vodafone, WindTre, Iliad, altro."
            )
        data_test = properties.get("data_test")
        if not valid_date(data_test):
            errors.append(f"{label}: data_test deve essere una data YYYY-MM-DD valida.")
        note = properties.get("note")
        if not isinstance(note, str):
            errors.append(f"{label}: note deve essere un testo.")

    return len(features)


def main():
    errors = []
    warnings = []

    if not POI_PATH.is_file():
        print(f"ERRORE: file mancante: {POI_PATH}")
        return 1

    try:
        data = json.loads(POI_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        print(f"ERRORE: JSON non valido: {error}")
        return 1

    if not isinstance(data, dict) or data.get("type") != "FeatureCollection":
        print("ERRORE: il file deve contenere una FeatureCollection.")
        return 1
    features = data.get("features")
    if not isinstance(features, list):
        print("ERRORE: 'features' deve essere un array.")
        return 1

    ids = {}
    names = {}
    coordinates = {}

    for index, feature in enumerate(features, start=1):
        label = f"Feature {index}"
        if not isinstance(feature, dict) or feature.get("type") != "Feature":
            errors.append(f"{label}: deve essere una Feature.")
            continue

        geometry = feature.get("geometry")
        if not isinstance(geometry, dict) or geometry.get("type") != "Point":
            errors.append(f"{label}: geometry deve essere Point.")
            continue
        coordinates_value = geometry.get("coordinates")
        if not isinstance(coordinates_value, list) or len(coordinates_value) != 2:
            errors.append(f"{label}: coordinates deve essere [longitudine, latitudine].")
            continue
        lon, lat = coordinates_value
        if not isinstance(lon, (int, float)) or isinstance(lon, bool):
            errors.append(f"{label}: longitudine non numerica.")
        elif not -180 <= lon <= 180:
            errors.append(f"{label}: longitudine fuori dai limiti WGS84.")
        if not isinstance(lat, (int, float)) or isinstance(lat, bool):
            errors.append(f"{label}: latitudine non numerica.")
        elif not -90 <= lat <= 90:
            errors.append(f"{label}: latitudine fuori dai limiti WGS84.")

        if isinstance(lon, (int, float)) and isinstance(lat, (int, float)):
            if not (LON_MIN <= lon <= LON_MAX and LAT_MIN <= lat <= LAT_MAX):
                errors.append(
                    f"{label}: coordinate fuori dall'area Magona "
                    f"({LON_MIN}-{LON_MAX} E, {LAT_MIN}-{LAT_MAX} N)."
                )

        properties = feature.get("properties")
        if not isinstance(properties, dict):
            errors.append(f"{label}: properties deve essere un oggetto.")
            continue

        name = properties.get("nome")
        if not isinstance(name, str) or not name.strip():
            errors.append(f"{label}: 'nome' deve essere un testo non vuoto.")
            item_name = None
        else:
            item_name = name.strip()
            name_key = item_name.casefold()
            if name_key in names:
                errors.append(
                    f"{label}: nome duplicato '{item_name}' (prima in Feature {names[name_key]})."
                )
            else:
                names[name_key] = index

        category = properties.get("categoria")
        if category not in CATEGORIES:
            errors.append(
                f"{label}: categoria non valida {category!r}; "
                f"valori ammessi: {', '.join(sorted(CATEGORIES))}."
            )

        section = properties.get("sezione", "luoghi")
        if section not in SECTIONS:
            errors.append(
                f"{label}: sezione non valida {section!r}; ammessi: luoghi, servizi."
            )

        poi_id = properties.get("id")
        if poi_id is not None:
            if not isinstance(poi_id, str) or not SLUG.fullmatch(poi_id):
                errors.append(
                    f"{label}: id '{poi_id}' non valido; usare uno slug "
                    "minuscolo con lettere, numeri e trattini."
                )
            elif poi_id in ids:
                errors.append(
                    f"{label}: id duplicato '{poi_id}' (prima in Feature {ids[poi_id]})."
                )
            else:
                ids[poi_id] = index

        if "url" in properties:
            url = properties["url"]
            if not valid_url(url):
                errors.append(f"{label}: url non valido '{url}'.")

        if "ultima_verifica" in properties:
            checked = properties["ultima_verifica"]
            if not valid_date(checked):
                errors.append(
                    f"{label}: ultima_verifica deve essere una data YYYY-MM-DD valida."
                )

        if "potabile" in properties:
            potable = properties["potabile"]
            if category != "acqua":
                errors.append(
                    f"{label}: potabile è ammesso solo con categoria 'acqua'."
                )
            elif potable is not None and not isinstance(potable, bool):
                errors.append(
                    f"{label}: potabile deve essere true, false o null."
                )

        if "consenso_titolare" in properties:
            consent = properties["consenso_titolare"]
            if category != "ristoro":
                errors.append(
                    f"{label}: consenso_titolare è ammesso solo con categoria 'ristoro'."
                )
            elif not isinstance(consent, bool):
                errors.append(
                    f"{label}: consenso_titolare deve essere true oppure false."
                )

        if category == "ristoro" and properties.get("consenso_titolare") is not True:
            warnings.append(
                f"{label}: ristoro nascosto dalla mappa e dalle pagine "
                "perché consenso_titolare != true."
            )

        if "orari" in properties and not isinstance(properties["orari"], str):
            errors.append(f"{label}: orari deve essere un testo.")

        if "borgo" in properties:
            borgo = properties["borgo"]
            if not isinstance(borgo, str) or not SLUG.fullmatch(borgo):
                errors.append(
                    f"{label}: borgo '{borgo}' non valido; usare uno slug "
                    "minuscolo con lettere, numeri e trattini."
                )

        if isinstance(lon, (int, float)) and isinstance(lat, (int, float)):
            coord_key = (lon, lat)
            if coord_key in coordinates:
                errors.append(
                    f"{label}: coordinate duplicate (prima in Feature {coordinates[coord_key]})."
                )
            else:
                coordinates[coord_key] = index

    signal_count = validate_signal(errors, warnings)

    if errors:
        print("Validazione POI fallita:")
        for error in errors:
            print(f"- {error}")
    else:
        print(
            f"Validazione POI riuscita: {len(features)} feature; "
            f"segnale: {signal_count} feature."
        )

    for warning in warnings:
        print(f"- AVVERTENZA: {warning}")

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
