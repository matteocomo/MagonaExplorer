#!/usr/bin/env python3
"""Genera una pagina HTML dedicata per ogni sentiero elencato in data/trails/index.json.

Uso: python3 tools/genera-pagine-sentieri.py

Ogni pagina viene scritta nella cartella "sentieri/" con nome <id>.html
e contiene i dati della scheda gia renderizzati (nessun caricamento via JavaScript),
inclusi il disegno SVG del tracciato e il profilo altimetrico quando il GPX ha le quote.
"""

import html
import json
import math
import os
import sys
from urllib.parse import quote

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRAILS_DIR = os.path.join(BASE, "data", "trails")
PAGES_DIR = os.path.join(BASE, "sentieri")
INDEX = os.path.join(TRAILS_DIR, "index.json")
TEMPLATE = os.path.join(BASE, "tools", "template-sentiero.html")


def esc(value):
    return html.escape("" if value is None else str(value), quote=True)


def numero(value, decimals=2):
    try:
        text = f"{float(value):.{decimals}f}"
    except (TypeError, ValueError):
        return esc(value)
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text.replace(".", ",")


def svg_number(value):
    return f"{float(value):.1f}".rstrip("0").rstrip(".")


def geometry_lines_raw(geometry):
    if not isinstance(geometry, dict):
        return []
    if geometry.get("type") == "LineString":
        source = [geometry.get("coordinates")]
    elif geometry.get("type") == "MultiLineString":
        source = geometry.get("coordinates") or []
    else:
        return []
    lines = []
    for line in source:
        if not isinstance(line, list):
            continue
        points = []
        for coordinate in line:
            if not isinstance(coordinate, list) or len(coordinate) < 2:
                continue
            lon, lat = coordinate[0], coordinate[1]
            if not isinstance(lon, (int, float)) or not isinstance(lat, (int, float)):
                continue
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                continue
            elevation = None
            if len(coordinate) >= 3 and isinstance(coordinate[2], (int, float)):
                elevation = float(coordinate[2])
            points.append((float(lon), float(lat), elevation))
        if len(points) >= 2:
            lines.append(points)
    return lines


def trail_lines(geometry):
    return [[(point[0], point[1]) for point in line] for line in geometry_lines_raw(geometry)]


def haversine(a, b):
    lon1, lat1 = a[0], a[1]
    lon2, lat2 = b[0], b[1]
    radius = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = phi2 - phi1
    d_lambda = math.radians(lon2 - lon1)
    value = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(value))


def elevation_series(geojson):
    if not isinstance(geojson, dict):
        return None
    features = geojson.get("features")
    if not isinstance(features, list) or not features:
        return None
    lines = geometry_lines_raw(features[0].get("geometry"))
    if not lines:
        return None
    total_km = 0.0
    series = []
    for line in lines:
        if any(point[2] is None for point in line):
            return None
        for index, point in enumerate(line):
            if index > 0:
                total_km += haversine(line[index - 1], point)
            series.append((total_km, point[2]))
    if not series or total_km <= 0:
        return None
    if len(series) > 240:
        step = math.ceil(len(series) / 240)
        sampled = series[::step]
        if sampled[-1] != series[-1]:
            sampled.append(series[-1])
        series = sampled
    return series, total_km


def render_track_svg(geojson, name):
    geometry = None
    if isinstance(geojson, dict):
        features = geojson.get("features")
        if isinstance(features, list) and features and isinstance(features[0], dict):
            geometry = features[0].get("geometry")
    lines = trail_lines(geometry)
    if not lines:
        return None
    points = [point for line in lines for point in line]
    longitudes = [point[0] for point in points]
    latitudes = [point[1] for point in points]
    min_lon, max_lon = min(longitudes), max(longitudes)
    min_lat, max_lat = min(latitudes), max(latitudes)
    span_lon = max(max_lon - min_lon, 1e-5)
    span_lat = max(max_lat - min_lat, 1e-5)
    width, height, padding = 400, 300, 34
    scale = min((width - padding * 2) / span_lon, (height - padding * 2) / span_lat)
    drawn_width = span_lon * scale
    drawn_height = span_lat * scale
    offset_x = (width - drawn_width) / 2
    offset_y = (height - drawn_height) / 2

    def project(point):
        return (
            offset_x + (point[0] - min_lon) * scale,
            height - offset_y - (point[1] - min_lat) * scale,
        )

    label = esc(f"Tracciato del {name}")
    parts = [
        f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="{label}" preserveAspectRatio="xMidYMid meet">'
    ]
    for index in range(5):
        y = 34 + index * 54
        parts.append(
            f'<path class="trail-preview-contour" d="M-20 {y} C 70 {y - 18}, 150 {y + 22}, '
            f'230 {y - 4} S 350 {y + 20}, 420 {y - 8}"></path>'
        )
    for line in lines:
        path = " ".join(
            ("M" if index == 0 else "L") +
            f"{svg_number(project(point)[0])} {svg_number(project(point)[1])}"
            for index, point in enumerate(line)
        )
        parts.append(f'<path class="trail-preview-line-halo" d="{path}"></path>')
        parts.append(f'<path class="trail-preview-line" d="{path}"></path>')
    start = project(lines[0][0])
    finish = project(lines[-1][-1])
    parts.append(
        f'<circle class="trail-preview-start" cx="{svg_number(start[0])}" '
        f'cy="{svg_number(start[1])}" r="6"></circle>'
    )
    parts.append(
        f'<circle class="trail-preview-finish" cx="{svg_number(finish[0])}" '
        f'cy="{svg_number(finish[1])}" r="6"></circle>'
    )
    parts.append("</svg>")
    return "".join(parts)


def render_elevation_svg(series, total_km, name):
    elevations = [value for _, value in series]
    min_ele = min(elevations)
    max_ele = max(elevations)
    span = max(max_ele - min_ele, 1.0)
    width, height = 400, 300
    left, right, top, bottom = 50, 16, 22, 34
    plot_width = width - left - right
    plot_height = height - top - bottom

    def project(distance, elevation):
        return (
            left + (distance / total_km) * plot_width,
            top + (max_ele - elevation) / span * plot_height,
        )

    coordinates = [project(distance, elevation) for distance, elevation in series]
    line_path = " ".join(
        ("M" if index == 0 else "L") + f"{svg_number(x)} {svg_number(y)}"
        for index, (x, y) in enumerate(coordinates)
    )
    baseline = top + plot_height
    area_path = (
        f"M{svg_number(coordinates[0][0])} {svg_number(baseline)} L"
        + " L".join(f"{svg_number(x)} {svg_number(y)}" for x, y in coordinates)
        + f" L{svg_number(coordinates[-1][0])} {svg_number(baseline)} Z"
    )
    label = esc(f"Profilo altimetrico del {name}")
    parts = [
        f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="{label}" preserveAspectRatio="xMidYMid meet">'
    ]
    for elevation in (min_ele, (min_ele + max_ele) / 2, max_ele):
        y = top + (max_ele - elevation) / span * plot_height
        parts.append(
            f'<line class="trail-elevation-grid" x1="{left}" y1="{svg_number(y)}" '
            f'x2="{width - right}" y2="{svg_number(y)}"></line>'
        )
        parts.append(
            f'<text class="trail-elevation-label" x="{left - 6}" y="{svg_number(y)}" '
            f'text-anchor="end" dominant-baseline="middle">{numero(elevation, 0)} m</text>'
        )
    parts.append(f'<path class="trail-elevation-area" d="{area_path}"></path>')
    parts.append(f'<path class="trail-elevation-line" d="{line_path}"></path>')
    start_x, start_y = coordinates[0]
    finish_x, finish_y = coordinates[-1]
    parts.append(
        f'<circle class="trail-elevation-start" cx="{svg_number(start_x)}" '
        f'cy="{svg_number(start_y)}" r="5"></circle>'
    )
    parts.append(
        f'<circle class="trail-elevation-finish" cx="{svg_number(finish_x)}" '
        f'cy="{svg_number(finish_y)}" r="5"></circle>'
    )
    parts.append(f'<text class="trail-elevation-label" x="{left}" y="{height - 10}">0 km</text>')
    parts.append(
        f'<text class="trail-elevation-label" x="{width - right}" y="{height - 10}" '
        f'text-anchor="end">{numero(total_km)} km</text>'
    )
    parts.append("</svg>")
    return "".join(parts)


def render_track_figure(geojson, meta):
    name = meta.get("name", "")
    track_svg = render_track_svg(geojson, name)
    if track_svg:
        return (
            '                    <figure class="trail-figure">\n'
            f'                        <div class="trail-card-visual">{track_svg}</div>\n'
            '                        <figcaption><strong>Tracciato</strong> · schema non in scala; '
            'verde = partenza, rosso = arrivo.</figcaption>\n'
            '                    </figure>'
        )
    return (
        '                    <figure class="trail-figure">\n'
        '                        <div class="trail-card-visual trail-elevation"><p class="trail-elevation-empty">'
        'Tracciato non disponibile.</p></div>\n'
        '                        <figcaption><strong>Tracciato</strong> · non disponibile.</figcaption>\n'
        '                    </figure>'
    )


def render_elevation_figure(geojson, meta):
    name = meta.get("name", "")
    elevation = elevation_series(geojson)
    if elevation:
        series, total_km = elevation
        elevations = [value for _, value in series]
        elevation_svg = render_elevation_svg(series, total_km, name)
        caption = (
            "<strong>Profilo altimetrico</strong> · quote GPX da "
            f"{numero(min(elevations), 0)} m a {numero(max(elevations), 0)} m, non filtrate."
        )
        return (
            '                    <figure class="trail-figure">\n'
            f'                        <div class="trail-card-visual trail-elevation">{elevation_svg}</div>\n'
            f'                        <figcaption>{caption}</figcaption>\n'
            '                    </figure>'
        )

    note = "Profilo altimetrico non disponibile: il file GPX non contiene quote altimetriche."
    metrics = meta.get("sourceMetrics") if isinstance(meta.get("sourceMetrics"), dict) else {}
    if metrics.get("ascentM") is not None and metrics.get("descentM") is not None:
        note += (
            f" La scheda riporta +{numero(metrics['ascentM'], 0)} m / "
            f"−{numero(metrics['descentM'], 0)} m."
        )
    return f'<p class="trail-elevation-empty">{esc(note)}</p>'


STATUS_LABELS = {
    "dichiarato": ("Dati dichiarati", "is-declared"),
    "preliminare": ("Dati preliminari", "is-preliminary"),
    "da verificare": ("Dati da verificare", "is-unverified"),
}


def render_badges(meta):
    metrics = meta.get("sourceMetrics") or {}
    difficulty = metrics.get("difficulty")
    if isinstance(difficulty, str) and difficulty and difficulty.lower() != "non indicata":
        label = f"Difficoltà {difficulty}"
    else:
        label = "Difficoltà non indicata"
    return f'<div class="trail-badges"><span class="badge">{esc(label)}</span></div>'


def render_description(meta):
    description = meta.get("description")
    if isinstance(description, str) and description.strip():
        return f'<p class="trail-prose">{esc(description)}</p>'
    return '<p class="trail-access-empty">Descrizione non disponibile: scheda in aggiornamento.</p>'


def render_facts(meta):
    computed = meta["computed"]
    metrics = meta["sourceMetrics"]
    facts = []

    length_km = computed.get("lengthKm")
    source_length = metrics.get("lengthKm")
    if length_km is not None:
        facts.append(("Lunghezza", f"{numero(length_km)} km", "Lunghezza calcolata dal GPX"))
    elif source_length is not None:
        facts.append(("Lunghezza", f"{numero(source_length)} km", "Dato della scheda"))

    ascent = computed.get("ascentM")
    descent = computed.get("descentM")
    source_ascent = metrics.get("ascentM")
    source_descent = metrics.get("descentM")
    if ascent is not None and descent is not None:
        facts.append(("D+ / D−", f"+{numero(ascent, 0)} m / −{numero(descent, 0)} m", "Calcolati dal GPX"))
    elif source_ascent is not None and source_descent is not None:
        facts.append(("D+ / D−", f"+{numero(source_ascent, 0)} m / −{numero(source_descent, 0)} m", "Dati della scheda"))

    difficulty = metrics.get("difficulty")
    if isinstance(difficulty, str) and difficulty and difficulty.lower() != "non indicata":
        facts.append(("Difficoltà", difficulty, None))
    trail_type = metrics.get("type")
    if isinstance(trail_type, str) and trail_type and trail_type.lower() != "non indicato":
        facts.append(("Tipologia", trail_type, None))
    if meta.get("surface"):
        facts.append(("Fondo", meta["surface"], None))
    if meta.get("lastVerified"):
        facts.append(("Ultima verifica", meta["lastVerified"], None))

    if not facts:
        return '<p class="trail-access-empty">Dati tecnici non disponibili: consulta i dettagli.</p>'
    out = ['<dl class="trail-facts">']
    for label, value, note in facts:
        cell = f"<dd>{esc(value)}"
        if note:
            cell += f"<small>{esc(note)}</small>"
        cell += "</dd>"
        out.append(f"    <div class=\"trail-fact\"><dt>{esc(label)}</dt>{cell}</div>")
    out.append("</dl>")
    return "\n".join(out)


def render_access(meta):
    access = meta.get("access") if isinstance(meta.get("access"), dict) else {}
    metrics = meta["sourceMetrics"]
    rows = []
    bike_type = metrics.get("bikeType")
    if isinstance(bike_type, str) and bike_type:
        rows.append(("Tipo di bici", bike_type))
    activities = access.get("activities")
    if isinstance(activities, list) and activities:
        rows.append(("Attività consentite", ", ".join(str(item) for item in activities)))
    for key, label in (
        ("direction", "Direzione"),
        ("visibility", "Segnaletica"),
        ("dogsAllowed", "Cani"),
        ("ebikeAllowed", "E-bike"),
    ):
        if access.get(key):
            rows.append((label, access[key]))

    if not rows:
        return '<p class="trail-access-empty">Dati su accesso e attività non disponibili. Verifica presso l’ente gestore.</p>'
    out = ['<dl class="trail-access-list">']
    for label, value in rows:
        out.append(f"    <dt>{esc(label)}</dt>")
        out.append(f"    <dd>{esc(value)}</dd>")
    out.append("</dl>")
    out.append('<p class="trail-card-note">Dati dichiarati nella scheda; verificare sul posto.</p>')
    return "\n".join(out)


def render_details(meta):
    computed = meta["computed"]
    metrics = meta["sourceMetrics"]
    source_name = (meta.get("source") or {}).get("name", "")
    status = metrics.get("status", "")

    length_km = computed.get("lengthKm")
    source_length = metrics.get("lengthKm")
    length_value = "Non disponibile" if length_km is None else f"{numero(length_km)} km (calcolata)"
    if source_length is None:
        length_note = f'{computed.get("lengthMethod", "")} Nessun valore di confronto disponibile.'
    else:
        length_note = f'{computed.get("lengthMethod", "")} {source_name}: {numero(source_length)} km, dato {status}.'

    ascent = computed.get("ascentM")
    descent = computed.get("descentM")
    source_ascent = metrics.get("ascentM")
    source_descent = metrics.get("descentM")
    if ascent is None or descent is None:
        if source_ascent is not None and source_descent is not None:
            elevation_value = (
                f'+{numero(source_ascent, 0)} m / −{numero(source_descent, 0)} m (scheda)'
            )
            elevation_note = (
                (computed.get("elevationMethod") or "Quote altimetriche non disponibili nel GPX.")
                + " Valori dalla scheda del percorso, non verificati sul terreno."
            )
        else:
            elevation_value = "Non disponibile"
            elevation_note = computed.get("elevationMethod") or "Quote altimetriche non disponibili."
    else:
        elevation_value = f'+{numero(ascent, 0)} m / −{numero(descent, 0)} m'
        elevation_note = computed.get("elevationMethod", "")
        if source_ascent is not None and source_descent is not None:
            elevation_note += (
                f' {source_name}: +{numero(source_ascent, 0)} m / '
                f'−{numero(source_descent, 0)} m, dato {status}.'
            )

    difficulty = metrics.get("difficulty") or "Non indicata"
    if difficulty.lower() == "non indicata":
        difficulty_value = difficulty
        difficulty_note = "Non specificata nel GPX; non verificata sul terreno."
    else:
        difficulty_value = f"{difficulty} ({status})"
        difficulty_note = f"Fonte: {source_name}; non verificata sul terreno."

    trail_type = metrics.get("type") or "Non indicato"
    if trail_type.lower() == "non indicato":
        type_value = trail_type
        type_note = "Non specificata nel GPX; non verificata sul terreno."
    else:
        type_value = f"{trail_type} ({status})"
        type_note = f"Fonte: {source_name}; non verificata sul terreno."

    try:
        segment_count = int(computed.get("segmentCount") or 0)
    except (TypeError, ValueError):
        segment_count = 0
    segment_label = "segmento" if segment_count == 1 else "segmenti"

    access = meta.get("access") if isinstance(meta.get("access"), dict) else {}
    access_rows = []
    bike_type = metrics.get("bikeType")
    if bike_type:
        access_rows.append(("Tipo di bici", bike_type, "Indicazione della scheda; verificare sul posto."))
    activity_list = access.get("activities")
    if isinstance(activity_list, list) and activity_list:
        access_rows.append((
            "Attività consentite",
            ", ".join(str(item) for item in activity_list),
            "Dati dichiarati nella scheda; verificare sul posto.",
        ))
    for key, label in (
        ("direction", "Direzione"),
        ("visibility", "Segnaletica"),
        ("dogsAllowed", "Cani"),
        ("ebikeAllowed", "E-bike"),
    ):
        if access.get(key):
            access_rows.append((label, access[key], None))

    rows = [
        ("Lunghezza", length_value, length_note),
        ("D+ / D−", elevation_value, elevation_note),
        ("Difficoltà", difficulty_value, difficulty_note),
        ("Tipologia", type_value, type_note),
        ("Stato dati", STATUS_LABELS.get(status, (status or "Non indicato", ""))[0], "Stato dichiarato nella scheda; non verificato sul terreno."),
        *access_rows,
        ("Fondo", meta.get("surface") or "Non documentato", None),
        ("Traccia", f'{numero(computed.get("pointCount"), 0)} punti, {numero(segment_count, 0)} {segment_label}', None),
        ("Ultima verifica", meta.get("lastVerified") or "Data non disponibile", None),
        ("Fonte", source_name or "Non indicata", "Indicazione della scheda di origine; verificare provenienza e diritti d'uso."),
    ]
    out = ['                    <dl class="trail-tech">']
    for label, value, note in rows:
        cell = f"<strong>{esc(value)}</strong>"
        if note:
            cell += f"<small>{esc(note)}</small>"
        out.append(f"                        <dt>{esc(label)}</dt>")
        out.append(f"                        <dd>{cell}</dd>")
    out.append("                    </dl>")
    return "\n".join(out)


def gpx_href(meta):
    url = (meta.get("source") or {}).get("url")
    if not isinstance(url, str) or not url:
        return ""
    href = os.path.normpath(os.path.join("data", "trails", url)).replace(os.sep, "/")
    return os.path.basename(href)


def render_sources(meta):
    href = gpx_href(meta)
    if not href:
        return ""
    return (
        '                    <div class="trail-card-sources">\n'
        f'                        <a href="{esc(href)}" target="_blank" rel="noopener noreferrer">Scarica il file GPX</a>\n'
        '                    </div>'
    )


def main():
    with open(TEMPLATE, encoding="utf-8") as handle:
        template = handle.read()
    with open(INDEX, encoding="utf-8") as handle:
        index = json.load(handle)

    entries = index.get("trails")
    if not isinstance(entries, list) or not entries:
        sys.exit("Indice dei sentieri vuoto o non valido.")

    generated = []
    for entry in entries:
        trail_id = entry.get("id")
        metadata_name = entry.get("metadata")
        if not isinstance(trail_id, str) or not isinstance(metadata_name, str):
            sys.exit("Voce dell'indice non valida.")

        with open(os.path.join(TRAILS_DIR, metadata_name), encoding="utf-8") as handle:
            meta = json.load(handle)

        if meta.get("id") != trail_id:
            sys.exit(f"ID non coerente in {metadata_name}.")
        for key in ("name", "area", "computed", "sourceMetrics"):
            if not meta.get(key):
                sys.exit(f"Campo '{key}' mancante in {metadata_name}.")
        if not (meta.get("source") or {}).get("url"):
            sys.exit(f"Campo 'source.url' mancante in {metadata_name}.")

        geojson = {}
        geojson_name = entry.get("geojson")
        if isinstance(geojson_name, str) and geojson_name:
            geojson_path = os.path.join(TRAILS_DIR, geojson_name)
            if os.path.isfile(geojson_path):
                with open(geojson_path, encoding="utf-8") as handle:
                    geojson = json.load(handle)

        values = {
            "NAME": esc(meta["name"]),
            "AREA": esc(meta["area"]),
            "BADGES": render_badges(meta),
            "GPX_LINK": esc(gpx_href(meta)),
            "TRACK_FIGURE": render_track_figure(geojson, meta),
            "DESCRIPTION_BLOCK": render_description(meta),
            "FACTS": render_facts(meta),
            "ACCESS": render_access(meta),
            "ENDPOINT": esc(meta.get("endpointNote", "")),
            "ELEVATION_FIGURE": render_elevation_figure(geojson, meta),
            "DETAILS": render_details(meta),
            "SOURCES": render_sources(meta),
            "MAP_LINK": f"../mappa.html?trail={quote(trail_id, safe='')}",
        }
        page = template
        for key, value in values.items():
            page = page.replace("{{" + key + "}}", value)
        if "{{" in page:
            sys.exit("Template non completamente compilato: segnaposto residui.")

        os.makedirs(PAGES_DIR, exist_ok=True)
        output = os.path.join(PAGES_DIR, f"{trail_id}.html")
        with open(output, "w", encoding="utf-8", newline="") as handle:
            handle.write(page)
        generated.append(os.path.basename(output))

    print("Pagine generate:", ", ".join(generated))


if __name__ == "__main__":
    main()
