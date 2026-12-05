"use strict";

(() => {
    const t = (testo, variabili) => window.MagonaI18n
        ? window.MagonaI18n.t(testo, variabili)
        : testo;
    const i18n = window.MagonaI18n;
    const trailList = document.getElementById("trail-list");
    const status = document.getElementById("trail-list-status");
    const overview = document.getElementById("trail-overview");
    const totalCount = document.getElementById("trail-total-count");
    const totalDistance = document.getElementById("trail-total-distance");
    const totalAscent = document.getElementById("trail-total-ascent");
    const ascentNote = document.getElementById("trail-ascent-note");
    const searchForm = document.getElementById("trail-search-form");
    const searchInput = document.getElementById("trail-search");
    const SVG_NS = "http://www.w3.org/2000/svg";
    const PREVIEW_WIDTH = 400;
    const PREVIEW_HEIGHT = 300;
    const PREVIEW_PADDING = 34;

    function conLingua(href) {
        if (!i18n || i18n.lang !== "en") return href;
        const url = new URL(href, window.location.href);
        url.searchParams.set("lang", "en");
        return url.href;
    }

    function showError(message, error) {
        console.error(message, error);
        status.textContent = message;
        status.classList.add("error");
    }

    function makeLink(text, href, className) {
        const link = document.createElement("a");
        link.className = className;
        link.href = href;
        link.textContent = text;
        return link;
    }

    async function fetchJSON(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
        return { data: await response.json(), url: response.url };
    }

    function svgElement(name, attributes = {}) {
        const element = document.createElementNS(SVG_NS, name);
        for (const [key, value] of Object.entries(attributes)) {
            element.setAttribute(key, value);
        }
        return element;
    }

    function trailLines(geometry) {
        if (!geometry || !["LineString", "MultiLineString"].includes(geometry.type)) return [];
        const sourceLines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
        const lines = [];
        for (const line of sourceLines) {
            if (!Array.isArray(line)) continue;
            const points = line.filter((coordinate) =>
                Array.isArray(coordinate) && coordinate.length >= 2 &&
                Number.isFinite(coordinate[0]) && Number.isFinite(coordinate[1]) &&
                coordinate[0] >= -180 && coordinate[0] <= 180 &&
                coordinate[1] >= -90 && coordinate[1] <= 90
            ).map((coordinate) => [coordinate[0], coordinate[1]]);
            if (points.length >= 2) lines.push(points);
        }
        return lines;
    }

    function createTrailVisual(geojson) {
        const visual = document.createElement("div");
        visual.className = "trail-card-visual";
        visual.setAttribute("aria-hidden", "true");

        const svg = svgElement("svg", {
            viewBox: `0 0 ${PREVIEW_WIDTH} ${PREVIEW_HEIGHT}`,
            preserveAspectRatio: "xMidYMid meet",
            focusable: "false"
        });

        for (let index = 0; index < 5; index += 1) {
            const y = 34 + index * 54;
            svg.append(svgElement("path", {
                d: `M-20 ${y} C 70 ${y - 18}, 150 ${y + 22}, 230 ${y - 4} S 350 ${y + 20}, 420 ${y - 8}`,
                class: "trail-preview-contour"
            }));
        }

        const lines = trailLines(geojson?.features?.[0]?.geometry);
        if (lines.length) {
            const points = lines.flat();
            const longitudes = points.map((point) => point[0]);
            const latitudes = points.map((point) => point[1]);
            const minLon = Math.min(...longitudes);
            const maxLon = Math.max(...longitudes);
            const minLat = Math.min(...latitudes);
            const maxLat = Math.max(...latitudes);
            const spanLon = Math.max(maxLon - minLon, 1e-5);
            const spanLat = Math.max(maxLat - minLat, 1e-5);
            const scale = Math.min(
                (PREVIEW_WIDTH - PREVIEW_PADDING * 2) / spanLon,
                (PREVIEW_HEIGHT - PREVIEW_PADDING * 2) / spanLat
            );
            const drawnWidth = spanLon * scale;
            const drawnHeight = spanLat * scale;
            const offsetX = (PREVIEW_WIDTH - drawnWidth) / 2;
            const offsetY = (PREVIEW_HEIGHT - drawnHeight) / 2;
            const project = ([longitude, latitude]) => [
                offsetX + (longitude - minLon) * scale,
                PREVIEW_HEIGHT - offsetY - (latitude - minLat) * scale
            ];
            const pathFor = (line) => line.map((coordinate, index) => {
                const [x, y] = project(coordinate);
                return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            }).join(" ");

            for (const line of lines) {
                const path = pathFor(line);
                svg.append(svgElement("path", { d: path, class: "trail-preview-line-halo" }));
                svg.append(svgElement("path", { d: path, class: "trail-preview-line" }));
            }

            const start = project(lines[0][0]);
            const finish = project(lines[lines.length - 1][lines[lines.length - 1].length - 1]);
            svg.append(svgElement("circle", { cx: start[0], cy: start[1], r: 6, class: "trail-preview-start" }));
            svg.append(svgElement("circle", { cx: finish[0], cy: finish[1], r: 6, class: "trail-preview-finish" }));
        }

        visual.append(svg);
        return visual;
    }

    async function loadTrailGeometry(entry, indexUrl) {
        if (typeof entry.geojson !== "string" || !/^[a-z0-9][a-z0-9-]*\.geojson$/.test(entry.geojson)) {
            return null;
        }
        try {
            const result = await fetchJSON(new URL(entry.geojson, indexUrl));
            const geojson = result.data;
            return geojson?.type === "FeatureCollection" &&
                Array.isArray(geojson.features) &&
                geojson.features.length === 1 ? geojson : null;
        } catch (error) {
            console.warn(`Impossibile caricare l'anteprima di ${entry.id}.`, error);
            return null;
        }
    }


    async function loadTrailCard(entry, indexUrl) {

        if (!entry || typeof entry.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(entry.id) ||
            typeof entry.metadata !== "string") {
            throw new Error("Voce non valida nell'indice dei sentieri.");
        }
        const metadataResult = await fetchJSON(new URL(entry.metadata, indexUrl));
        const metadata = metadataResult.data;
        if (metadata?.id !== entry.id || typeof metadata.name !== "string" || !metadata.sourceMetrics || !metadata.computed) {
            throw new Error(`Metadati non validi per ${entry.id}.`);
        }

        const geojson = await loadTrailGeometry(entry, indexUrl);
        const card = document.createElement("article");
        card.className = "trail-list-card";
        card.append(createTrailVisual(geojson));

        const body = document.createElement("div");
        body.className = "trail-list-body";

        const badge = document.createElement("span");
        badge.className = "badge";
        const difficulty = metadata.sourceMetrics.difficulty;
        badge.textContent = /^non indicata$/i.test(difficulty) ?
            t("Difficoltà non indicata") : t("Difficoltà {difficolta}", { difficolta: t(difficulty) });

        const title = document.createElement("h2");
        title.textContent = t(metadata.name);

        const length = i18n
            ? i18n.number(Number(metadata.computed.lengthKm), { maximumFractionDigits: 2 })
            : Number(metadata.computed.lengthKm).toLocaleString("it-IT", { maximumFractionDigits: 2 });
        const bikeType = metadata.sourceMetrics.bikeType;
        card.dataset.search = `${t(metadata.name)} ${metadata.area || ""} ${difficulty} ${metadata.sourceMetrics.type || ""} ${bikeType || ""}`;
        const summary = document.createElement("p");
        summary.className = "trail-list-summary";
        summary.textContent = t("{lunghezza} km calcolati · {tipologia}{bici}", {
            lunghezza: length,
            tipologia: t(metadata.sourceMetrics.type),
            bici: typeof bikeType === "string" && bikeType ? ` · ${t(bikeType)}` : ""
        });

        body.append(badge, title);

        if (typeof metadata.area === "string" && metadata.area) {
            const area = document.createElement("p");
            area.className = "trail-list-area";
            area.textContent = metadata.area;
            body.append(area);
        }

        body.append(summary);

        if (typeof metadata.description === "string" && metadata.description) {
            const description = document.createElement("p");
            description.className = "trail-list-description";
            description.textContent = t(metadata.description);
            body.append(description);
        }

        const actions = document.createElement("div");
        actions.className = "trail-card-actions";
        const detailsUrl = conLingua(`sentieri/${encodeURIComponent(metadata.id)}.html`);
        const mapUrl = conLingua(`mappa.html?trail=${encodeURIComponent(metadata.id)}`);
        actions.append(
            makeLink(t("Apri la scheda"), detailsUrl, "btn btn-primary"),
            makeLink(t("Vedi sulla mappa"), mapUrl, "btn btn-secondary")
        );
        body.append(actions);
        card.append(body);
        trailList.append(card);
        return {
            lengthKm: metadata.computed.lengthKm,
            ascentM: metadata.sourceMetrics.ascentM
        };
    }

    function aggiornaRiepilogo(misure) {
        const distanze = misure.map((misura) => misura.lengthKm).filter(Number.isFinite);
        const dislivelli = misure.map((misura) => misura.ascentM).filter(Number.isFinite);
        const formatta = (valore, opzioni) => i18n
            ? i18n.number(valore, opzioni)
            : valore.toLocaleString("it-IT", opzioni);

        totalCount.textContent = formatta(misure.length);
        totalDistance.textContent = `${formatta(distanze.reduce((totale, km) => totale + km, 0), { maximumFractionDigits: 2 })} km`;
        totalAscent.textContent = `${formatta(dislivelli.reduce((totale, metri) => totale + metri, 0))} m`;
        ascentNote.textContent = t("Dato parziale: valori disponibili per {numero} percorsi su {totale}.", {
            numero: dislivelli.length,
            totale: misure.length
        });
        overview.hidden = false;
    }

    function normalizzaRicerca(valore) {
        return String(valore || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase()
            .trim();
    }

    function filtraSentieri() {
        const query = normalizzaRicerca(searchInput?.value);
        let visible = 0;
        for (const card of trailList.querySelectorAll(".trail-list-card")) {
            const matches = !query || normalizzaRicerca(card.dataset.search).includes(query);
            card.hidden = !matches;
            if (matches) visible += 1;
        }
        if (query) {
            status.textContent = visible === 1
                ? t("È stato trovato 1 sentiero.")
                : t("Sono stati trovati {numero} sentieri.", { numero: visible });
            status.classList.toggle("error", visible === 0);
        } else if (trailList.children.length) {
            status.textContent = trailList.children.length === 1
                ? t("È disponibile 1 percorso.")
                : t("Sono disponibili {numero} percorsi.", { numero: trailList.children.length });
            status.classList.remove("error");
        }
    }

    searchInput?.addEventListener("input", filtraSentieri);
    searchForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        filtraSentieri();
    });

    async function loadTrailList() {
        try {
            const indexResult = await fetchJSON("data/trails/index.json");
            const entries = indexResult.data?.trails;
            if (!Array.isArray(entries) || entries.length === 0) {
                throw new Error("L'indice dei sentieri è vuoto o non valido.");
            }
            const failures = [];
            const misure = [];
            for (const entry of entries) {
                try {
                    misure.push(await loadTrailCard(entry, indexResult.url));
                } catch (error) {
                    console.error(`Impossibile caricare ${entry?.id || "un sentiero"}.`, error);
                    failures.push(entry?.id || "sentiero");
                }
            }
            if (trailList.children.length === 0) throw new Error("Nessuna scheda valida è stata caricata.");
            aggiornaRiepilogo(misure);
            status.textContent = failures.length ?
                t("Schede caricate con errori nei dati: {elenco}.", { elenco: failures.join(", ") }) :
                trailList.children.length === 1 ? t("È disponibile 1 percorso.") :
                    t("Sono disponibili {numero} percorsi.", { numero: trailList.children.length });
            if (failures.length) status.classList.add("error");
        } catch (error) {
            showError(t("Impossibile caricare le schede dei sentieri."), error);
        }
    }

    loadTrailList();
})();
