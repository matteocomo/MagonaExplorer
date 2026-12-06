"use strict";

(async () => {
    const t = (testo, variabili) => window.MagonaI18n
        ? window.MagonaI18n.t(testo, variabili)
        : testo;
    const i18n = window.MagonaI18n;

    // Le risorse della mappa arrivano da servizi esterni: attende il consenso
    // raccolto dal banner iniziale prima di contattarli.
    async function attendiConsenso() {
        if (!window.MagonaConsent) {
            await new Promise((resolve) => window.addEventListener("magona-consent-ready", resolve, { once: true }));
        }
        await window.MagonaConsent?.ready;
    }

    const maplibreDist = "https://unpkg.com/maplibre-gl@6.17.0/dist";
    const maplibreCssUrl = `${maplibreDist}/maplibre-gl.css`;
    const maplibreModuleUrl = `${maplibreDist}/maplibre-gl.mjs`;
    const mapCacheName = "magona-map-v2"; // Deve coincidere con CACHE_VERSION in sw.js.
    const mapCacheMarker = "__magona_map_offline__";
    const offlineMaxTiles = 240;

    function caricaStileMappa() {
        const url = maplibreCssUrl;
        if (document.querySelector(`link[rel="stylesheet"][href="${url}"]`)) return Promise.resolve();
        return new Promise((resolve) => {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = url;
            link.integrity = "sha384-S+OnE5M4U3Qc2nR0RgljGrVs06xqfRg8L7uFk/pOF5+sRuSDG4oKkqKZmFrx7w09";
            link.crossOrigin = "anonymous";
            link.addEventListener("load", resolve, { once: true });
            link.addEventListener("error", resolve, { once: true });
            document.head.append(link);
        });
    }

    await attendiConsenso();

    const mapElement = document.getElementById("map");
    const mapLoading = document.getElementById("map-loading");
    const mapStatus = document.getElementById("map-status");
    const tilesStatus = document.getElementById("tiles-status");
    const trailsStatus = document.getElementById("trails-status");
    const poiStatus = document.getElementById("poi-status");
    const styleSelect = document.getElementById("map-style");
    const filters = document.getElementById("map-filters");
    const terrainControls = document.getElementById("map-terrain-controls");
    const terrain3dInput = document.getElementById("map-terrain-3d");
    const terrain3dSettings = document.getElementById("map-terrain-3d-settings");
    const terrainExaggerationInput = document.getElementById("map-terrain-exaggeration");
    const terrainExaggerationValue = document.getElementById("map-terrain-exaggeration-value");
    const resetButton = document.getElementById("map-reset");
    const mapFrame = document.getElementById("map-frame");
    const expandButton = document.getElementById("map-expand");
    const expandLabel = document.getElementById("map-expand-label");
    const closeButton = document.getElementById("map-close");
    const mapMenu = document.getElementById("map-menu");
    const menuCurrent = document.getElementById("map-menu-current");
    const mapLegend = document.getElementById("map-legend");
    const legendEmpty = document.getElementById("map-legend-empty");
    const searchForm = document.getElementById("map-search-form");
    const searchInput = document.getElementById("map-search");
    const searchButton = document.getElementById("map-search-submit");
    const searchStatus = document.getElementById("map-search-status");
    const searchResults = document.getElementById("map-search-results");
    const guideDialog = document.getElementById("map-guide");
    const guideOpenButton = document.getElementById("map-guide-open");
    const guideCount = document.getElementById("map-guide-count");
    const guideProgress = document.getElementById("map-guide-progress");
    const guideStepText = document.getElementById("map-guide-step-text");
    const guideBackButton = document.getElementById("map-guide-back");
    const guideNextButton = document.getElementById("map-guide-next");
    const locationButton = document.getElementById("map-location");
    const offlineButton = document.getElementById("map-offline");
    const wakeLockButton = document.getElementById("map-wakelock");
    const gestureHint = document.getElementById("map-gesture-hint");
    const gestureHintText = document.getElementById("map-gesture-hint-text");
    const gestureHintExpandButton = document.getElementById("map-gesture-hint-expand");
    const wakeLockHint = document.getElementById("map-wakelock-hint");
    const wakeLockHintText = document.getElementById("map-wakelock-hint-text");
    const wakeLockHintOff = document.getElementById("map-wakelock-hint-off");
    const wakeLockHintClose = document.getElementById("map-wakelock-hint-close");
    const offlineHint = document.getElementById("map-offline-hint");
    const offlineHintText = document.getElementById("map-offline-hint-text");
    const offlineHintOff = document.getElementById("map-offline-hint-off");
    const offlineHintClose = document.getElementById("map-offline-hint-close");
    const coarsePointer = window.matchMedia("(pointer: coarse)");
    const isMacPlatform = navigator.userAgent.includes("Mac");
    const mapsOfflineCapable = Boolean(offlineButton && "serviceWorker" in navigator && "caches" in window && window.isSecureContext);
    const wakeLockCapable = Boolean(wakeLockButton && "wakeLock" in navigator && window.isSecureContext);

    const mapBounds = [10.30, 43.00, 11.00, 43.50];
    const satelliteTileSize = 256;
    const satelliteAttribution = `${t("Immagini:")} <a href="https://www.esri.com/" target="_blank" rel="noopener noreferrer">Esri</a>, Maxar, Earthstar Geographics`;
    const satelliteTileRoot = "https://server.arcgisonline.com/ArcGIS/rest/services";
    const satelliteImageryTile = `${satelliteTileRoot}/World_Imagery/MapServer/tile/{z}/{y}/{x}`;
    const satelliteRasterSource = (path) => ({
        type: "raster",
        tiles: [`${satelliteTileRoot}/${path}/MapServer/tile/{z}/{y}/{x}`],
        tileSize: 256,
        maxzoom: 19,
        bounds: mapBounds,
        attribution: satelliteAttribution
    });
    const satelliteStyle = {
        version: 8,
        glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
        sources: {
            "satellite-imagery": satelliteRasterSource("World_Imagery"),
            "satellite-roads": satelliteRasterSource("Reference/World_Transportation"),
            "satellite-labels": satelliteRasterSource("Reference/World_Boundaries_and_Places")
        },
        layers: [
            { id: "satellite-imagery", type: "raster", source: "satellite-imagery", paint: { "raster-fade-duration": 0 } },
            { id: "satellite-roads", type: "raster", source: "satellite-roads", paint: { "raster-fade-duration": 0 } },
            { id: "satellite-labels", type: "raster", source: "satellite-labels", paint: { "raster-fade-duration": 0 } }
        ]
    };
    const styles = {
        magona: "https://tiles.openfreemap.org/styles/liberty",
        liberty: "https://tiles.openfreemap.org/styles/liberty",
        positron: "https://tiles.openfreemap.org/styles/positron",
        satellite: satelliteStyle
    };
    const styleNames = {
        magona: "Magona",
        liberty: "Liberty",
        positron: "Positron",
        satellite: "Satellite"
    };
    const terrainSourceId = "terrain-dem";
    const terrainHillshadeLayerId = "terrain-hillshade";
    const terrainBounds = [10.48, 43.14, 10.80, 43.40];
    const trailColors = ["#d83e28", "#176786", "#655496", "#ad6723"];
    const trailSelectionSourceId = "trail-selection";
    const trailSelectionGlowLayerId = "trail-selection-glow";
    const trailSelectionCasingLayerId = "trail-selection-casing";
    const trailSelectionLineLayerId = "trail-selection-line";
    const emptyCollection = { type: "FeatureCollection", features: [] };
    const trailLabelSourceId = "trail-labels";
    const trailLabelLayerId = "trail-labels";
    const signalSourceId = "map-mobile-coverage";
    const signalLayerId = "mobile-coverage";
    const poiCategories = {
        acqua: { label: "Punto acqua", color: "#0f7d97" },
        parcheggio: { label: "Parcheggio", color: "#4a44a8" },
        interesse: { label: "Punto d’interesse", color: "#7c3aed" },
        natura: { label: "Natura", color: "#397547" },
        borgo: { label: "Borgo", color: "#9a6a33" },
        barbecue: { label: "Barbecue", color: "#c25b32" },
        ristoro: { label: "Ristoro", color: "#b08a20" }
    };
    const poiIconOptions = { width: 48, height: 54, pixelRatio: 2 };
    const poiGlyphs = {
        acqua: drawWaterGlyph,
        parcheggio: drawParkingGlyph,
        interesse: drawStarGlyph,
        natura: drawLeafGlyph,
        borgo: drawVillageGlyph,
        barbecue: drawBarbecueGlyph,
        ristoro: drawRefreshmentGlyph
    };
    const guideSteps = [
        "Cerca un sentiero, un comune o un luogo usando il campo di ricerca.",
        "Apri “Aspetto e informazioni” per scegliere la mappa di base (Magona, Liberty, Positron o Satellite), attivare il rilievo 3D e mostrare o nascondere i livelli.",
        "Tocca o clicca un sentiero: la traccia resta evidenziata. Fuori dallo schermo intero lo zoom richiede Ctrl/⌘ o due dita; in schermo intero è libero.",
        "Usa i pulsanti sulla sinistra per salvare la mappa visibile e per tenere lo schermo acceso durante l’escursione."
    ];
    const visibility = {
        sentieri: true,
        acqua: true,
        parcheggio: true,
        interesse: true,
        natura: true,
        borgo: true,
        barbecue: true,
        ristoro: true,
        segnale: true
    };

    let map;
    let currentStyle = "magona";
    let guideStep = 0;
    let styleReady = false;
    let dataLoadingStarted = false;
    let poiData = { type: "FeatureCollection", features: [] };
    let signalData = { type: "FeatureCollection", features: [] };
    let initialBounds = null;
    const trails = [];
    const interactiveLayerIds = [];
    const poiLayerIds = {};
    const placeCache = new Map();
    let searchController = null;
    let searchVersion = 0;
    let searchMarker = null;
    let searchPopup = null;
    let userMarker = null;
    let userPopup = null;
    let userPopupOpen = false;
    let activePopup = null;
    let activePopupKey = null;
    let gestureHintTimeout;
    let wakeLockHintTimeout;
    let offlineHintTimeout;
    let selectedTrailId = null;
    let selectionPulseFrame = null;
    let selectionPulseStart = 0;
    let terrainApplyTimer = null;
    let offlineBusy = false;
    let mapWorkerPromise = null;
    let wakeLockSentinel = null;
    let wakeLockWanted = false;
    let networkWasOffline = !navigator.onLine;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function showError(element, message, error) {
        console.error(message, error);
        element.textContent = message;
        element.classList.add("error");
    }

    async function fetchJSON(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
        return { data: await response.json(), url: response.url };
    }

    function conLingua(href) {
        if (!i18n || i18n.lang !== "en") return href;
        const url = new URL(href, window.location.href);
        url.searchParams.set("lang", "en");
        return url.href;
    }

    let mapLoadingTimer = null;

    function hideMapLoading() {
        if (!mapLoading) return;
        if (mapLoadingTimer) {
            clearTimeout(mapLoadingTimer);
            mapLoadingTimer = null;
        }
        mapLoading.setAttribute("aria-hidden", "true");
        mapLoading.hidden = true;
    }

    function showMapLoading() {
        if (!mapLoading) return;
        mapLoading.hidden = false;
        mapLoading.removeAttribute("aria-hidden");
        if (mapLoadingTimer) clearTimeout(mapLoadingTimer);
        mapLoadingTimer = setTimeout(hideMapLoading, 12000);
    }

    let maplibregl;
    await caricaStileMappa();
    try {
        maplibregl = await import(maplibreModuleUrl);
    } catch (error) {
        hideMapLoading();
        showError(mapStatus, t("La libreria della mappa non è disponibile."), error);
        return;
    }

    function validId(id) {
        return typeof id === "string" && /^[a-z0-9][a-z0-9-]*$/.test(id);
    }

    function coordinatesFor(geometry) {
        if (!geometry || !["LineString", "MultiLineString"].includes(geometry.type)) {
            throw new Error("Geometria del sentiero non valida: attesa LineString o MultiLineString.");
        }
        const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
        if (!Array.isArray(lines) || lines.length === 0) throw new Error("La geometria del sentiero è vuota.");

        const coordinates = [];
        for (const line of lines) {
            if (!Array.isArray(line) || line.length < 2) throw new Error("Segmento del sentiero non valido.");
            for (const coordinate of line) {
                if (!Array.isArray(coordinate) || coordinate.length < 2 ||
                    !Number.isFinite(coordinate[0]) || !Number.isFinite(coordinate[1]) ||
                    coordinate[0] < -180 || coordinate[0] > 180 ||
                    coordinate[1] < -90 || coordinate[1] > 90) {
                    throw new Error("La geometria contiene coordinate non valide.");
                }
                coordinates.push(coordinate);
            }
        }
        return { lines, coordinates };
    }

    function boundsFor(coordinates) {
        const bounds = new maplibregl.LngLatBounds();
        coordinates.forEach((coordinate) => bounds.extend(coordinate));
        return bounds;
    }

    function trailLayerIds(id) {
        return {
            outline: `trail-outline-${id}`,
            line: `trail-line-${id}`
        };
    }

    function addTrailLayers(trail) {
        if (!styleReady) return;
        const ids = trailLayerIds(trail.metadata.id);
        if (map.getSource(trail.metadata.id)) return;

        map.addSource(trail.metadata.id, { type: "geojson", data: trail.geojson });
        const beforeId = map.getLayer(trailSelectionGlowLayerId) ? trailSelectionGlowLayerId : undefined;
        const commonLayout = {
            "line-cap": "round",
            "line-join": "round",
            visibility: visibility.sentieri ? "visible" : "none"
        };
        map.addLayer({
            id: ids.outline,
            type: "line",
            source: trail.metadata.id,
            layout: commonLayout,
            paint: {
                "line-color": "#ffffff",
                "line-width": 7,
                "line-opacity": 0.9,
                "line-opacity-transition": { duration: 180 }
            }
        }, beforeId);
        map.addLayer({
            id: ids.line,
            type: "line",
            source: trail.metadata.id,
            layout: commonLayout,
            paint: {
                "line-color": trail.color,
                "line-width": 4,
                "line-opacity": 1,
                "line-opacity-transition": { duration: 180 }
            }
        }, beforeId);

        interactiveLayerIds.push(ids.outline, ids.line);
    }

    function drawWaterGlyph(context) {
        context.beginPath();
        context.moveTo(0, -6.6);
        context.bezierCurveTo(2, -2.8, 5.6, 0.4, 5.6, 2.8);
        context.arc(0, 2.8, 5.6, 0, Math.PI, false);
        context.bezierCurveTo(-5.6, 0.4, -2, -2.8, 0, -6.6);
        context.closePath();
        context.fill();
    }

    function drawParkingGlyph(context) {
        context.font = "700 14px system-ui, -apple-system, 'Segoe UI', sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("P", 0, 0.5);
    }

    function drawStarGlyph(context) {
        const outer = 7;
        const inner = 3.1;
        context.beginPath();
        for (let index = 0; index < 10; index += 1) {
            const radius = index % 2 === 0 ? outer : inner;
            const angle = -Math.PI / 2 + (index * Math.PI) / 5;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            if (index === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
        }
        context.closePath();
        context.fill();
    }

    function drawLeafGlyph(context) {
        context.beginPath();
        context.moveTo(6, -6);
        context.bezierCurveTo(1, -7, -6, -3, -6, 3);
        context.bezierCurveTo(-1, 7, 6, 5, 6, -6);
        context.closePath();
        context.fill();
        context.strokeStyle = "rgba(255,255,255,0.9)";
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(-5, 5);
        context.lineTo(5, -5);
        context.stroke();
    }

    function drawVillageGlyph(context) {
        context.beginPath();
        context.moveTo(-7, -1);
        context.lineTo(0, -7);
        context.lineTo(7, -1);
        context.lineTo(5, -1);
        context.lineTo(5, 7);
        context.lineTo(-5, 7);
        context.lineTo(-5, -1);
        context.closePath();
        context.fill();
        context.fillRect(-1.5, 2, 3, 5);
    }

    function drawBarbecueGlyph(context) {
        context.beginPath();
        context.arc(0, -1, 6, Math.PI, 0);
        context.lineTo(5, 1);
        context.lineTo(-5, 1);
        context.closePath();
        context.fill();
        context.fillRect(-1, 2, 2, 5);
        context.beginPath();
        context.moveTo(-5, 7);
        context.lineTo(5, 7);
        context.strokeStyle = context.fillStyle;
        context.lineWidth = 1.5;
        context.stroke();
    }

    function drawRefreshmentGlyph(context) {
        context.beginPath();
        context.moveTo(-4, -7);
        context.lineTo(-4, 7);
        context.moveTo(-4, -3);
        context.quadraticCurveTo(-1, -3, -1, 0);
        context.quadraticCurveTo(-1, 3, -4, 3);
        context.moveTo(3, -7);
        context.lineTo(3, 7);
        context.moveTo(3, -7);
        context.quadraticCurveTo(6, -4, 3, -1);
        context.strokeStyle = context.fillStyle;
        context.lineWidth = 2;
        context.lineCap = "round";
        context.stroke();
    }

    function signalColor(quality) {
        if (quality === "buona") return "#267a4a";
        if (quality === "scarsa") return "#bd8d27";
        return "#7a4d4d";
    }

    function createSignalIcon(quality) {
        const { width, height, pixelRatio } = poiIconOptions;
        const canvas = document.createElement("canvas");
        canvas.width = width * pixelRatio;
        canvas.height = height * pixelRatio;
        const context = canvas.getContext("2d");
        if (!context) return null;
        context.scale(pixelRatio, pixelRatio);

        context.beginPath();
        context.moveTo(24, 2);
        context.bezierCurveTo(13.5, 2, 5, 10.5, 5, 21);
        context.bezierCurveTo(5, 35, 24, 52, 24, 52);
        context.bezierCurveTo(24, 52, 43, 35, 43, 21);
        context.bezierCurveTo(43, 10.5, 34.5, 2, 24, 2);
        context.closePath();
        context.fillStyle = signalColor(quality);
        context.strokeStyle = "#ffffff";
        context.lineWidth = 3;
        context.lineJoin = "round";
        context.fill();
        context.stroke();

        context.beginPath();
        context.fillStyle = "#ffffff";
        context.arc(24, 20, 9, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = signalColor(quality);
        const heights = quality === "assente"
            ? [2, 2, 2]
            : quality === "scarsa"
                ? [4, 7, 2]
                : [4, 7, 10];
        heights.forEach((barHeight, index) => {
            context.fillRect(18 + index * 5, 25 - barHeight, 3, barHeight);
        });
        return context.getImageData(0, 0, canvas.width, canvas.height);
    }

    function createPoiIcon(category) {
        const details = poiCategories[category];
        const glyph = poiGlyphs[category];
        if (!details || !glyph) return null;
        const { width, height, pixelRatio } = poiIconOptions;
        const canvas = document.createElement("canvas");
        canvas.width = width * pixelRatio;
        canvas.height = height * pixelRatio;
        const context = canvas.getContext("2d");
        if (!context) return null;
        context.scale(pixelRatio, pixelRatio);

        context.beginPath();
        context.moveTo(24, 2);
        context.bezierCurveTo(13.5, 2, 5, 10.5, 5, 21);
        context.bezierCurveTo(5, 35, 24, 52, 24, 52);
        context.bezierCurveTo(24, 52, 43, 35, 43, 21);
        context.bezierCurveTo(43, 10.5, 34.5, 2, 24, 2);
        context.closePath();

        context.save();
        context.shadowColor = "rgba(16, 36, 29, 0.35)";
        context.shadowBlur = 5;
        context.shadowOffsetY = 2;
        context.strokeStyle = "#ffffff";
        context.lineWidth = 3;
        context.lineJoin = "round";
        context.stroke();
        context.restore();

        context.fillStyle = details.color;
        context.fill();

        context.beginPath();
        context.fillStyle = "#ffffff";
        context.arc(24, 20, 9, 0, Math.PI * 2);
        context.fill();

        context.save();
        context.translate(24, 19);
        context.fillStyle = details.color;
        glyph(context);
        context.restore();

        return context.getImageData(0, 0, canvas.width, canvas.height);
    }

    function poiIconId(category) {
        return `poi-icon-${category}`;
    }

    function addPoiImages() {
        if (!styleReady) return;
        for (const category of Object.keys(poiCategories)) {
            const iconId = poiIconId(category);
            if (map.hasImage(iconId)) continue;
            const icon = createPoiIcon(category);
            if (icon) map.addImage(iconId, icon, { pixelRatio: poiIconOptions.pixelRatio });
        }
    }

    function addPoiLayers() {
        if (!styleReady) return;
        addPoiImages();
        if (!map.getSource("map-poi")) {
            map.addSource("map-poi", { type: "geojson", data: poiData });
        }

        for (const category of Object.keys(poiCategories)) {
            const layerId = `poi-${category}`;
            poiLayerIds[category] = layerId;
            if (map.getLayer(layerId)) continue;
            map.addLayer({
                id: layerId,
                type: "symbol",
                source: "map-poi",
                filter: ["==", ["get", "categoria"], category],
                layout: {
                    "icon-image": ["concat", "poi-icon-", ["get", "categoria"]],
                    "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 13, 0.72, 16, 0.84],
                    "icon-anchor": "bottom",
                    "icon-allow-overlap": true,
                    "icon-ignore-placement": true,
                    visibility: visibility[category] ? "visible" : "none"
                }
            });
            interactiveLayerIds.push(layerId);
        }
    }

    function addSignalLayer() {
        if (!styleReady) return;
        for (const quality of ["assente", "scarsa", "buona"]) {
            const iconId = `signal-icon-${quality}`;
            if (!map.hasImage(iconId)) {
                const icon = createSignalIcon(quality);
                if (icon) map.addImage(iconId, icon, { pixelRatio: poiIconOptions.pixelRatio });
            }
        }
        if (!map.getSource(signalSourceId)) {
            map.addSource(signalSourceId, { type: "geojson", data: signalData });
        }
        if (!map.getLayer(signalLayerId)) {
            map.addLayer({
                id: signalLayerId,
                type: "symbol",
                source: signalSourceId,
                layout: {
                    "icon-image": [
                        "match",
                        ["get", "qualita"],
                        "assente", "signal-icon-assente",
                        "scarsa", "signal-icon-scarsa",
                        "buona", "signal-icon-buona",
                        "signal-icon-assente"
                    ],
                    "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.52, 13, 0.68, 16, 0.82],
                    "icon-anchor": "bottom",
                    "icon-allow-overlap": true,
                    "icon-ignore-placement": true,
                    visibility: visibility.segnale ? "visible" : "none"
                }
            });
        }
        if (!interactiveLayerIds.includes(signalLayerId)) interactiveLayerIds.push(signalLayerId);
    }

    function ensureTrailSelectionLayers() {
        if (!styleReady) return;
        if (!map.getSource(trailSelectionSourceId)) {
            map.addSource(trailSelectionSourceId, { type: "geojson", data: emptyCollection });
        }
        const layout = { "line-cap": "round", "line-join": "round" };
        if (!map.getLayer(trailSelectionGlowLayerId)) {
            map.addLayer({
                id: trailSelectionGlowLayerId,
                type: "line",
                source: trailSelectionSourceId,
                layout,
                paint: {
                    "line-color": "#e8ab3c",
                    "line-width": 18,
                    "line-blur": 6,
                    "line-opacity": 0.32
                }
            });
        }
        if (!map.getLayer(trailSelectionCasingLayerId)) {
            map.addLayer({
                id: trailSelectionCasingLayerId,
                type: "line",
                source: trailSelectionSourceId,
                layout,
                paint: {
                    "line-color": "#ffffff",
                    "line-width": 9.5,
                    "line-opacity": 0.95
                }
            });
        }
        if (!map.getLayer(trailSelectionLineLayerId)) {
            map.addLayer({
                id: trailSelectionLineLayerId,
                type: "line",
                source: trailSelectionSourceId,
                layout,
                paint: {
                    "line-color": trailColors[0],
                    "line-width": 5.5,
                    "line-opacity": 1
                }
            });
        }
    }

    function selectionLayerIds() {
        return [trailSelectionGlowLayerId, trailSelectionCasingLayerId, trailSelectionLineLayerId]
            .filter((layerId) => map.getLayer(layerId));
    }

    function setTrailDimmed(trail, dimmed) {
        const ids = trailLayerIds(trail.metadata.id);
        const setOpacity = (layerId, property, value) => {
            if (map.getLayer(layerId)) map.setPaintProperty(layerId, property, value);
        };
        setOpacity(ids.outline, "line-opacity", dimmed ? 0.4 : 0.9);
        setOpacity(ids.line, "line-opacity", dimmed ? 0.3 : 1);
    }

    function stopSelectionPulse() {
        if (selectionPulseFrame !== null) {
            cancelAnimationFrame(selectionPulseFrame);
            selectionPulseFrame = null;
        }
        if (styleReady && map.getLayer(trailSelectionGlowLayerId)) {
            map.setPaintProperty(trailSelectionGlowLayerId, "line-opacity", 0.32);
        }
    }

    function startSelectionPulse() {
        stopSelectionPulse();
        if (terrain3dInput.checked || reduceMotion.matches || !map.getLayer(trailSelectionGlowLayerId)) return;
        selectionPulseStart = performance.now();
        const step = (now) => {
            if (!map.getLayer(trailSelectionGlowLayerId)) {
                selectionPulseFrame = null;
                return;
            }
            const phase = ((now - selectionPulseStart) % 2600) / 2600;
            const wave = (Math.sin(phase * Math.PI * 2 - Math.PI / 2) + 1) / 2;
            map.setPaintProperty(trailSelectionGlowLayerId, "line-opacity", 0.18 + wave * 0.26);
            selectionPulseFrame = requestAnimationFrame(step);
        };
        selectionPulseFrame = requestAnimationFrame(step);
    }

    function refreshSelectionPulse() {
        const canPulse = Boolean(selectedTrailId) && visibility.sentieri && !terrain3dInput.checked;
        if (canPulse) startSelectionPulse();
        else stopSelectionPulse();
    }

    function trailLength(line) {
        let total = 0;
        for (let index = 1; index < line.length; index += 1) {
            const from = line[index - 1];
            const to = line[index];
            const middleLatitude = ((from[1] + to[1]) / 2) * (Math.PI / 180);
            total += Math.hypot((to[0] - from[0]) * Math.cos(middleLatitude), to[1] - from[1]);
        }
        return total;
    }

    function trailLabelPoint(lines) {
        const mainLine = lines.reduce(
            (longest, line) => trailLength(line) > trailLength(longest) ? line : longest,
            lines[0]
        );
        const total = trailLength(mainLine);
        if (!total) return mainLine[0];
        let remaining = total / 2;
        for (let index = 1; index < mainLine.length; index += 1) {
            const from = mainLine[index - 1];
            const to = mainLine[index];
            const middleLatitude = ((from[1] + to[1]) / 2) * (Math.PI / 180);
            const segment = Math.hypot((to[0] - from[0]) * Math.cos(middleLatitude), to[1] - from[1]);
            if (remaining <= segment) {
                const ratio = segment ? remaining / segment : 0;
                return [from[0] + (to[0] - from[0]) * ratio, from[1] + (to[1] - from[1]) * ratio];
            }
            remaining -= segment;
        }
        return mainLine[mainLine.length - 1];
    }

    function ensureTrailLabelLayer() {
        if (!styleReady) return;
        if (!map.getSource(trailLabelSourceId)) {
            map.addSource(trailLabelSourceId, { type: "geojson", data: emptyCollection });
        }
        if (map.getLayer(trailLabelLayerId)) return;
        if (!map.getStyle()?.glyphs) return;
        try {
            map.addLayer({
                id: trailLabelLayerId,
                type: "symbol",
                source: trailLabelSourceId,
                layout: {
                    "text-field": ["get", "name"],
                    "text-font": ["Noto Sans Regular"],
                    "text-size": ["case", ["==", ["get", "selected"], true], 13, 11],
                    "text-max-width": 8,
                    "text-padding": 4,
                    "text-allow-overlap": false,
                    "symbol-sort-key": ["case", ["==", ["get", "selected"], true], 0, 1],
                    visibility: visibility.sentieri ? "visible" : "none"
                },
                paint: {
                    "text-color": ["case",
                        ["==", ["get", "selected"], true], "#183128",
                        ["==", ["get", "dimmed"], true], "#6f7f72",
                        "#3d5245"
                    ],
                    "text-halo-color": "#ffffff",
                    "text-halo-width": 2,
                    "text-halo-blur": 0.4
                }
            });
        } catch (error) {
            console.error("Impossibile aggiungere le etichette dei sentieri.", error);
            return;
        }
        if (!interactiveLayerIds.includes(trailLabelLayerId)) interactiveLayerIds.push(trailLabelLayerId);
    }

    function updateTrailLabels() {
        if (!styleReady) return;
        ensureTrailLabelLayer();
        const source = map.getSource(trailLabelSourceId);
        if (!source) return;
        source.setData({
            type: "FeatureCollection",
            features: trails.filter((trail) => trail.labelPoint).map((trail) => ({
                type: "Feature",
                properties: {
                    trailId: trail.metadata.id,
                    name: trail.metadata.name,
                    selected: trail.metadata.id === selectedTrailId,
                    dimmed: selectedTrailId !== null && trail.metadata.id !== selectedTrailId
                },
                geometry: { type: "Point", coordinates: trail.labelPoint }
            }))
        });
    }

    function applyTrailSelection() {
        if (!styleReady) return;
        ensureTrailSelectionLayers();
        const trail = selectedTrailId ?
            trails.find((item) => item.metadata.id === selectedTrailId) || null : null;
        if (!trail) selectedTrailId = null;
        const source = map.getSource(trailSelectionSourceId);
        if (source) source.setData(trail ? trail.geojson : emptyCollection);
        if (map.getLayer(trailSelectionLineLayerId)) {
            map.setPaintProperty(trailSelectionLineLayerId, "line-color", trail ? trail.color : trailColors[0]);
        }
        const selectionVisible = Boolean(trail) && visibility.sentieri;
        [trailSelectionGlowLayerId, trailSelectionCasingLayerId, trailSelectionLineLayerId].forEach((layerId) => {
            if (map.getLayer(layerId)) {
                map.setLayoutProperty(layerId, "visibility", selectionVisible ? "visible" : "none");
            }
        });
        trails.forEach((item) => setTrailDimmed(item, Boolean(trail) && item.metadata.id !== trail.metadata.id));
        updateTrailLabels();
        refreshSelectionPulse();
    }

    function selectTrail(trail) {
        if (!trail) {
            clearTrailSelection();
            return;
        }
        selectedTrailId = trail.metadata.id;
        applyTrailSelection();
    }

    function clearTrailSelection() {
        if (selectedTrailId === null) return;
        selectedTrailId = null;
        applyTrailSelection();
    }

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            stopSelectionPulse();
        } else {
            refreshSelectionPulse();
        }
    });

    function addTerrainSource() {
        map.addSource(terrainSourceId, {
            type: "raster-dem",
            tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
            bounds: terrainBounds,
            minzoom: 9,
            maxzoom: 13,
            tileSize: 256,
            encoding: "terrarium",
            attribution: `${t("Rilievo:")} <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener noreferrer">Terrain Tiles on AWS</a> (Mapzen)`
        });
    }

    function removeTerrainLayers() {
        if (map.getLayer(terrainHillshadeLayerId)) map.removeLayer(terrainHillshadeLayerId);
        if (map.getSource(terrainSourceId)) map.removeSource(terrainSourceId);
    }

    function applyMagonaStyle() {
        if (currentStyle !== "magona" || !styleReady) return;

        const paintOverrides = {
            "background": { "background-color": "#e9e2cf" },
            "park": { "fill-color": "#9fc27d", "fill-opacity": 0.62, "fill-outline-color": "#426a38" },
            "park_outline": { "line-color": "#527c47", "line-opacity": 0.5 },
            "landuse_residential": { "fill-color": "#d8d0bf", "fill-opacity": 0.72 },
            "landcover_wood": { "fill-color": "#719b5e", "fill-opacity": 0.68, "fill-outline-color": "#5c864d" },
            "landcover_grass": { "fill-color": "#b4c98d", "fill-opacity": 0.64, "fill-outline-color": "#99b273" },
            "landcover_wetland": { "fill-color": "#83ad93", "fill-opacity": 0.55, "fill-outline-color": "#56826b" },
            "landcover_sand": { "fill-color": "#d6ba72", "fill-opacity": 0.68 },
            "waterway_tunnel": { "line-color": "#4d91a0", "line-opacity": 0.55 },
            "waterway_river": { "line-color": "#3d8798" },
            "waterway_other": { "line-color": "#579bac" },
            "water": { "fill-color": "#76b2bd", "fill-opacity": 0.82 },
            "building": { "fill-color": "#927f68", "fill-opacity": 0.45 },
            "building-3d": { "fill-extrusion-color": "#927f68", "fill-extrusion-opacity": 0.72 },
            "road_area_pattern": { "fill-color": "#e5ddcd", "fill-opacity": 0.78 },
            "boundary_3": { "line-color": "#745b3f", "line-opacity": 0.46 },
            "boundary_2": { "line-color": "#745b3f", "line-opacity": 0.38 }
        };

        const colorGroups = [
            [["road_path_pedestrian", "tunnel_path_pedestrian", "bridge_path_pedestrian"],
                { "line-color": "#a94d1c", "line-opacity": 0.92, "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 0.85, 15, 2, 18, 3.6], "line-dasharray": [1.5, 1] }],
            [["bridge_path_pedestrian_casing", "road_service_track_casing", "tunnel_service_track_casing", "bridge_service_track_casing"],
                { "line-color": "#f7f1df", "line-opacity": 0.96 }],
            [["road_service_track", "tunnel_service_track", "bridge_service_track"],
                { "line-color": "#b97838", "line-opacity": 0.9, "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 0.75, 15.5, 1.5, 18, 3] }],
            [["road_minor", "tunnel_minor", "bridge_street"],
                { "line-color": "#f3eee2", "line-opacity": 0.88 }],
            [["road_link", "road_secondary_tertiary", "road_trunk_primary", "tunnel_link", "tunnel_secondary_tertiary", "tunnel_trunk_primary", "bridge_link", "bridge_secondary_tertiary", "bridge_trunk_primary"],
                { "line-color": "#d8a250" }],
            [["road_motorway", "road_motorway_link", "tunnel_motorway", "tunnel_motorway_link", "bridge_motorway", "bridge_motorway_link"],
                { "line-color": "#ba7040" }],
            [["road_minor_casing", "road_link_casing", "road_secondary_tertiary_casing", "road_trunk_primary_casing", "tunnel_link_casing", "tunnel_street_casing", "tunnel_secondary_tertiary_casing", "tunnel_trunk_primary_casing", "bridge_link_casing", "bridge_street_casing", "bridge_secondary_tertiary_casing", "bridge_trunk_primary_casing"],
                { "line-color": "#80705d", "line-opacity": 0.72 }]
        ];

        for (const [layerId, paint] of Object.entries(paintOverrides)) {
            if (!map.getLayer(layerId)) continue;
            for (const [property, value] of Object.entries(paint)) {
                map.setPaintProperty(layerId, property, value);
            }
        }
        for (const [layerIds, paint] of colorGroups) {
            for (const layerId of layerIds) {
                if (!map.getLayer(layerId)) continue;
                for (const [property, value] of Object.entries(paint)) {
                    map.setPaintProperty(layerId, property, value);
                }
            }
        }

        for (const layerId of ["road_path_pedestrian", "tunnel_path_pedestrian", "bridge_path_pedestrian"]) {
            if (map.getLayer(layerId)) map.setLayerZoomRange(layerId, 12.5, 24);
        }
        for (const layerId of ["highway-name-path", "highway-name-minor"]) {
            if (map.getLayer(layerId)) map.setLayerZoomRange(layerId, layerId.endsWith("-path") ? 14 : 14.5, 24);
        }

        const detailBefore = map.getLayer("road_path_pedestrian") ? "road_path_pedestrian" : undefined;
        if (!map.getLayer("magona-bike-access-casing")) {
            const common = {
                source: "openmaptiles",
                "source-layer": "transportation",
                minzoom: 12.5,
                filter: [
                    "all",
                    ["match", ["get", "class"], ["path", "track"], true, false],
                    ["match", ["get", "bicycle"], ["yes", "designated", "permissive"], true, false]
                ],
                layout: { "line-cap": "round", "line-join": "round" }
            };
            map.addLayer({
                ...common,
                id: "magona-bike-access-casing",
                type: "line",
                paint: {
                    "line-color": "#fff9e9",
                    "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 2, 15, 3.4, 18, 6],
                    "line-opacity": 0.82
                }
            }, detailBefore);
            map.addLayer({
                ...common,
                id: "magona-bike-access",
                type: "line",
                paint: {
                    "line-color": "#d78624",
                    "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 1, 15, 2, 18, 3.6],
                    "line-opacity": 0.9,
                    "line-dasharray": [4, 1.4]
                }
            }, detailBefore);
        }

        if (!map.getLayer("magona-mtb-scale-casing")) {
            const mtbFilter = [
                "all",
                ["match", ["get", "class"], ["path", "track"], true, false],
                ["has", "mtb_scale"]
            ];
            map.addLayer({
                id: "magona-mtb-scale-casing",
                type: "line",
                source: "openmaptiles",
                "source-layer": "transportation",
                minzoom: 12.5,
                filter: mtbFilter,
                layout: { "line-cap": "round", "line-join": "round" },
                paint: {
                    "line-color": "#fff9e9",
                    "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 2.8, 15, 4.2, 18, 7],
                    "line-opacity": 0.9
                }
            }, detailBefore);
            map.addLayer({
                id: "magona-mtb-scale",
                type: "line",
                source: "openmaptiles",
                "source-layer": "transportation",
                minzoom: 12.5,
                filter: mtbFilter,
                layout: { "line-cap": "round", "line-join": "round" },
                paint: {
                    "line-color": [
                        "match", ["get", "mtb_scale"],
                        "0", "#4f8a3f",
                        "1", "#397a9c",
                        "2", "#b84a35",
                        "3", "#4a3b46",
                        "4", "#342d31",
                        "5", "#221f20",
                        "#8a632f"
                    ],
                    "line-width": ["interpolate", ["linear"], ["zoom"], 12.5, 1.3, 15, 2.4, 18, 4.2],
                    "line-opacity": 0.98
                }
            }, detailBefore);
        }

        if (!map.getLayer("magona-mountain-details") && map.getStyle()?.glyphs) {
            map.addLayer({
                id: "magona-mountain-details",
                type: "symbol",
                source: "openmaptiles",
                "source-layer": "mountain_peak",
                minzoom: 11.5,
                filter: ["any", [">=", ["get", "rank"], 4], ["has", "name"]],
                layout: {
                    "text-field": [
                        "format",
                        ["coalesce", ["get", "name:it"], ["get", "name"], ""],
                        { "font-scale": 1, "text-font": ["literal", ["Noto Sans Bold"]] },
                        ["case", ["has", "ele"], ["concat", "\n", ["to-string", ["get", "ele"]], " m"], ""],
                        { "font-scale": 0.82, "text-font": ["literal", ["Noto Sans Regular"]] }
                    ],
                    "text-size": ["interpolate", ["linear"], ["zoom"], 11.5, 10, 14, 12],
                    "text-max-width": 8,
                    "text-padding": 4,
                    "text-allow-overlap": false,
                    "symbol-sort-key": ["-", ["get", "rank"]]
                },
                paint: {
                    "text-color": "#503f2f",
                    "text-halo-color": "#fff7e2",
                    "text-halo-width": 1.5,
                    "text-halo-blur": 0.3
                }
            });
        }

        for (const layer of map.getStyle().layers) {
            if (layer.type !== "symbol") continue;
            if (layer.id.startsWith("poi_")) {
                map.setPaintProperty(layer.id, "icon-opacity", 0.58);
                map.setPaintProperty(layer.id, "text-opacity", 0.7);
            } else if (layer.id.startsWith("label_") || layer.id.startsWith("highway-name")) {
                map.setPaintProperty(layer.id, "text-color", layer.id.startsWith("highway-name") ? "#493d2f" : "#273b31");
                map.setPaintProperty(layer.id, "text-halo-color", "#fff9e9");
                map.setPaintProperty(layer.id, "text-halo-width", 1.8);
            }
        }
    }

    function disableTerrain(full = false) {
        map.setTerrain(null);
        if (map.getLayer(terrainHillshadeLayerId)) {
            map.setLayoutProperty(terrainHillshadeLayerId, "visibility", "none");
        }
        if (full) removeTerrainLayers();
    }

    function applyTerrain3d(updateCamera = true) {
        if (!styleReady) return;
        try {
            const checked = terrain3dInput.checked;
            if (checked) {
                if (!map.getSource(terrainSourceId)) addTerrainSource();
                if (!map.getLayer(terrainHillshadeLayerId) && currentStyle !== "satellite") {
                    const firstSymbolLayer = map.getStyle().layers.find((layer) => layer.type === "symbol");
                    const hillshade = {
                        id: terrainHillshadeLayerId,
                        type: "hillshade",
                        source: terrainSourceId,
                        paint: {
                            "hillshade-exaggeration": 0.35,
                            "hillshade-shadow-color": "#53645d",
                            "hillshade-highlight-color": "#fffdf3"
                        }
                    };
                    if (firstSymbolLayer) {
                        map.addLayer(hillshade, firstSymbolLayer.id);
                    } else {
                        map.addLayer(hillshade);
                    }
                }
                if (map.getLayer(terrainHillshadeLayerId)) {
                    map.setLayoutProperty(terrainHillshadeLayerId, "visibility", "visible");
                }
                map.setTerrain({
                    source: terrainSourceId,
                    exaggeration: Number(terrainExaggerationInput.value)
                });
            } else {
                disableTerrain(true);
            }
            terrain3dSettings.hidden = !checked;
            refreshSelectionPulse();
            if (updateCamera) {
                map.easeTo({ pitch: checked ? 60 : 0, duration: 500 });
            }
            if (mapStatus.classList.contains("error")) {
                mapStatus.classList.remove("error");
                mapStatus.textContent = t("Mappa pronta.");
            }
            updateMenuSummary();
        } catch (error) {
            console.error("Impossibile attivare il terreno 3D.", error);
            terrain3dInput.checked = false;
            terrain3dSettings.hidden = true;
            disableTerrain(true);
            refreshSelectionPulse();
            mapStatus.textContent = t("Terreno 3D non disponibile. Controlla la connessione e riprova.");
            mapStatus.classList.add("error");
            updateMenuSummary();
        }
    }

    function updateVisibility(category) {
        if (!styleReady) return;
        const isVisible = visibility[category];
        const visible = isVisible ? "visible" : "none";
        const layerIds = category === "segnale"
            ? [signalLayerId]
            : category === "sentieri" ?
            trails.flatMap((trail) => {
                const ids = trailLayerIds(trail.metadata.id);
                return [ids.outline, ids.line];
            }) :
            [poiLayerIds[category]];
        layerIds.forEach((id) => {
            if (id && map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible);
        });
        if (category !== "sentieri") return;
        [trailSelectionGlowLayerId, trailSelectionCasingLayerId, trailSelectionLineLayerId, trailLabelLayerId].forEach((layerId) => {
            if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", visible);
        });
        refreshSelectionPulse();
    }

    function updateCounts() {
        document.getElementById("count-sentieri").textContent = String(trails.length);
        for (const category of Object.keys(poiCategories)) {
            const count = poiData.features.filter((feature) => feature.properties.categoria === category).length;
            document.getElementById(`count-${category}`).textContent = String(count);
        }
        const signalCountElement = document.getElementById("count-segnale");
        if (signalCountElement) signalCountElement.textContent = String(signalData.features.length);
    }

    function styleMapPopup(popup) {
        popup.addClassName("map-place-popup");
        const closeButton = popup.getElement()?.querySelector(".maplibregl-popup-close-button");
        closeButton?.setAttribute("aria-label", t("Chiudi"));
    }

    function createMapPopup(lngLat, content, key = null) {
        if (searchPopup) {
            if (activePopup === searchPopup) {
                activePopup = null;
                activePopupKey = null;
            }
            searchPopup.remove();
            if (searchMarker) {
                searchMarker.remove();
                searchMarker = null;
            }
            searchPopup = null;
        }
        if (userPopup) userPopup.remove();
        userPopupOpen = false;
        if (activePopup) {
            if (key !== null && key === activePopupKey) {
                activePopup.setLngLat(lngLat);
                return activePopup;
            }
            activePopup.setLngLat(lngLat).setDOMContent(content);
            activePopupKey = key;
            return activePopup;
        }
        const popup = new maplibregl.Popup({ offset: 16, maxWidth: "320px", closeButton: true, closeOnClick: false })
            .setLngLat(lngLat)
            .setDOMContent(content)
            .addTo(map);
        styleMapPopup(popup);
        popup.on("close", () => {
            if (activePopup === popup) {
                activePopup = null;
                activePopupKey = null;
                clearTrailSelection();
            }
        });
        activePopup = popup;
        activePopupKey = key;
        return popup;
    }

    function popupElement(title, summary, href, linkText, typeText) {
        const content = document.createElement("div");
        const heading = document.createElement("strong");
        heading.textContent = title;
        content.append(heading);
        if (typeText) {
            const type = document.createElement("div");
            type.className = "map-place-popup-type";
            type.textContent = typeText;
            content.append(type);
        }
        const description = document.createElement("p");
        description.className = "map-place-popup-description";
        description.textContent = summary;
        content.append(description);
        if (href) {
            const actions = document.createElement("div");
            actions.className = "map-place-popup-actions";
            const link = document.createElement("a");
            link.className = "btn btn-primary map-place-popup-button";
            link.href = href;
            link.textContent = linkText;
            actions.append(link);
            content.append(actions);
        }
        return content;
    }

    function signalQualityLabel(quality) {
        if (quality === "buona") return t("Buona");
        if (quality === "scarsa") return t("Scarsa");
        return t("Assente");
    }

    function signalPopup(feature) {
        const properties = feature?.properties || {};
        const content = document.createElement("div");
        content.className = "map-place-popup-poi";

        const heading = document.createElement("strong");
        heading.textContent = t("Copertura mobile");
        content.append(heading);

        const type = document.createElement("div");
        type.className = "map-place-popup-type";
        type.textContent = signalQualityLabel(properties.qualita);
        content.append(type);

        const operator = document.createElement("small");
        operator.className = "map-place-popup-meta";
        operator.textContent = `${t("Operatore")}: ${t(properties.operatore === "altro" ? "Altro" : properties.operatore)}`;
        content.append(operator);

        const date = document.createElement("small");
        date.className = "map-place-popup-meta";
        date.textContent = `${t("Data del test")}: ${typeof properties.data_test === "string" ? properties.data_test : t("DA VERIFICARE")}`;
        content.append(date);

        if (typeof properties.note === "string" && properties.note.trim()) {
            const note = document.createElement("p");
            note.className = "map-place-popup-description";
            note.textContent = properties.note;
            content.append(note);
        }

        const disclaimer = document.createElement("small");
        disclaimer.className = "map-place-popup-meta";
        disclaimer.textContent = t("Indicativo, può variare");
        content.append(disclaimer);
        return content;
    }

    function poiPopup(feature) {
        const properties = feature?.properties || {};
        const category = properties.categoria;
        const details = poiCategories[category];
        const title = typeof properties.nome === "string" ? properties.nome : "";
        const description = typeof properties.descrizione === "string"
            ? properties.descrizione
            : (details ? t(details.label) : "");
        const content = popupElement(title, description, null, null, details ? t(details.label) : null);
        content.classList.add("map-place-popup-poi");
        content.style.setProperty("--poi-color", details?.color || "#315d3b");

        if (category === "acqua" && properties.potabile !== undefined) {
            const potability = document.createElement("small");
            potability.className = "map-place-popup-meta";
            potability.textContent = properties.potabile === true
                ? t("Acqua potabile")
                : properties.potabile === false
                    ? t("Acqua non potabile")
                    : t("DA VERIFICARE");
            content.append(potability);
        }
        if (typeof properties.orari === "string" && properties.orari.trim()) {
            const hours = document.createElement("small");
            hours.className = "map-place-popup-meta";
            hours.textContent = t("Orari: {orari}", { orari: properties.orari });
            content.append(hours);
        }
        if (typeof properties.ultima_verifica === "string" && properties.ultima_verifica.trim()) {
            const verified = document.createElement("small");
            verified.className = "map-place-popup-meta";
            verified.textContent = t("Ultima verifica: {data}", { data: properties.ultima_verifica });
            content.append(verified);
        }
        if (typeof properties.url === "string" && /^https?:\/\//i.test(properties.url)) {
            const actions = document.createElement("div");
            actions.className = "map-place-popup-actions";
            const link = document.createElement("a");
            link.className = "btn btn-primary map-place-popup-button";
            link.href = properties.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = t("Sito ufficiale");
            actions.append(link);
            content.append(actions);
        }
        return content;
    }

    function trailElevationProfile(lines) {
        const mainLine = lines.reduce(
            (longest, line) => trailLength(line) > trailLength(longest) ? line : longest,
            lines[0]
        );
        const points = Array.isArray(mainLine) ? mainLine.filter((point) =>
            Array.isArray(point) && point.length >= 3 && Number.isFinite(point[2])
        ) : [];
        if (points.length < 2) return null;

        const width = 260;
        const height = 74;
        const left = 4;
        const right = 4;
        const top = 8;
        const bottom = 20;
        const elevations = points.map((point) => point[2]);
        const minimum = Math.min(...elevations);
        const maximum = Math.max(...elevations);
        const span = maximum - minimum;

        const distances = [0];
        for (let index = 1; index < points.length; index += 1) {
            const from = points[index - 1];
            const to = points[index];
            const earthRadius = 6371000;
            const latitude1 = from[1] * Math.PI / 180;
            const latitude2 = to[1] * Math.PI / 180;
            const latitudeDelta = (to[1] - from[1]) * Math.PI / 180;
            const longitudeDelta = (to[0] - from[0]) * Math.PI / 180;
            const a = Math.sin(latitudeDelta / 2) ** 2 +
                Math.cos(latitude1) * Math.cos(latitude2) * Math.sin(longitudeDelta / 2) ** 2;
            distances.push(distances[index - 1] + earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
        }
        const totalDistance = distances[distances.length - 1];
        if (!Number.isFinite(totalDistance) || totalDistance <= 0) return null;

        const plotWidth = width - left - right;
        const plotHeight = height - top - bottom;
        const x = (distance) => left + (distance / totalDistance) * plotWidth;
        const y = (elevation) => top + plotHeight -
            (span > 0 ? ((elevation - minimum) / span) * plotHeight : plotHeight / 2);

        const profile = document.createElement("div");
        profile.className = "map-place-popup-elevation";

        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");

        const grid = document.createElementNS("http://www.w3.org/2000/svg", "line");
        grid.setAttribute("x1", String(left));
        grid.setAttribute("x2", String(width - right));
        grid.setAttribute("y1", String(height - bottom));
        grid.setAttribute("y2", String(height - bottom));
        grid.setAttribute("class", "map-place-popup-elevation-grid");
        svg.append(grid);

        const coordinates = points.map((point, index) =>
            `${x(distances[index]).toFixed(1)},${y(point[2]).toFixed(1)}`
        ).join(" ");
        const area = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
        area.setAttribute("points",
            `${left},${height - bottom} ${coordinates} ${width - right},${height - bottom}`);
        area.setAttribute("class", "map-place-popup-elevation-area");
        svg.append(area);

        const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        line.setAttribute("points", coordinates);
        line.setAttribute("class", "map-place-popup-elevation-line");
        svg.append(line);

        const labels = document.createElement("div");
        labels.className = "map-place-popup-elevation-labels";
        const minimumLabel = document.createElement("span");
        minimumLabel.textContent = i18n
            ? i18n.t("{quota} m", { quota: i18n.number(minimum, { maximumFractionDigits: 0 }) })
            : `${Math.round(minimum)} m`;
        const maximumLabel = document.createElement("span");
        maximumLabel.textContent = i18n
            ? i18n.t("{quota} m", { quota: i18n.number(maximum, { maximumFractionDigits: 0 }) })
            : `${Math.round(maximum)} m`;
        labels.append(minimumLabel, maximumLabel);
        profile.append(svg, labels);
        return profile;
    }

    function trailPopup(trail) {
        const { metadata } = trail;
        const content = document.createElement("div");
        content.className = "map-place-popup-trail";
        content.style.setProperty("--trail-color", trail.color);
        const heading = document.createElement("strong");
        heading.textContent = t(metadata.name);
        const type = document.createElement("div");
        type.className = "map-place-popup-type";
        type.textContent = t("Sentiero · {area}", {
            area: (metadata.area || "Macchia della Magona").split(",")[0]
        });
        const difficulty = metadata.sourceMetrics.difficulty;
        const difficultyLabel = /^non indicata$/i.test(difficulty) ?
            t("Difficoltà non indicata") :
            t("Difficoltà {difficolta}", { difficolta: t(difficulty) });
        const difficultyBadge = document.createElement("span");
        difficultyBadge.className = "map-place-popup-difficulty";
        difficultyBadge.textContent = difficultyLabel;

        const profile = trailElevationProfile(trail.lines);
        if (profile) content.append(heading, type, difficultyBadge, profile);
        else content.append(heading, type, difficultyBadge);

        const stats = document.createElement("div");
        stats.className = "map-place-popup-stats";
        const addStat = (value, label) => {
            const stat = document.createElement("div");
            stat.className = "map-place-popup-stat";
            const statValue = document.createElement("strong");
            statValue.textContent = value;
            const statLabel = document.createElement("span");
            statLabel.textContent = label;
            stat.append(statValue, statLabel);
            stats.append(stat);
        };
        addStat(
            i18n
                ? i18n.number(Number(metadata.computed.lengthKm), { maximumFractionDigits: 2 })
                : Number(metadata.computed.lengthKm).toLocaleString("it-IT", { maximumFractionDigits: 2 }),
            "km"
        );

        const ascent = Number.isFinite(metadata.sourceMetrics.ascentM)
            ? metadata.sourceMetrics.ascentM
            : Number(metadata.computed.ascentM);
        const descent = Number.isFinite(metadata.sourceMetrics.descentM)
            ? metadata.sourceMetrics.descentM
            : Number(metadata.computed.descentM);
        if (Number.isFinite(ascent)) {
            addStat(`+${i18n ? i18n.number(ascent, { maximumFractionDigits: 0 }) : Math.round(ascent)} m`, t("Dislivello"));
        }
        if (Number.isFinite(descent)) {
            addStat(`−${i18n ? i18n.number(descent, { maximumFractionDigits: 0 }) : Math.round(descent)} m`, t("Discesa"));
        }

        const actions = document.createElement("div");
        actions.className = "map-place-popup-actions";
        const link = document.createElement("a");
        link.className = "btn btn-primary map-place-popup-button";
        link.href = conLingua(`sentieri/${encodeURIComponent(metadata.id)}.html`);
        link.textContent = t("Apri scheda percorso");
        link.setAttribute("aria-label", t("Dettagli di {nome}", { nome: t(metadata.name) }));
        actions.append(link);
        const meta = document.createElement("small");
        const typeLabel = [metadata.sourceMetrics.type, metadata.sourceMetrics.bikeType]
            .filter((value) => typeof value === "string" && value)
            .map((value) => t(value))
            .join(" · ");
        meta.textContent = `${typeLabel} · ${t(metadata.sourceMetrics.status)}`;
        content.append(stats, actions, meta);
        return content;
    }

    function poiHitFeature(point) {
        const scale = Math.min(Math.max(0.6 + (map.getZoom() - 10) * 0.04, 0.6), 0.84);
        const halfWidth = 12 * scale + 6;
        const height = 27 * scale + 6;
        let best = null;
        for (const feature of poiData.features) {
            const category = feature.properties?.categoria;
            if (!visibility[category]) continue;
            const coordinates = feature.geometry?.coordinates;
            if (!Array.isArray(coordinates)) continue;
            const anchor = map.project(coordinates);
            if (point.x < anchor.x - halfWidth || point.x > anchor.x + halfWidth ||
                point.y < anchor.y - height || point.y > anchor.y + 6) continue;
            const distance = Math.hypot(point.x - anchor.x, point.y - (anchor.y - height / 2));
            if (!best || distance < best.distance) best = { feature, distance };
        }
        return best ? best.feature : null;
    }

    function featureDistance(feature, point) {
        const coordinates = feature?.geometry?.coordinates;
        if (!Array.isArray(coordinates)) return Infinity;
        const projected = map.project(coordinates);
        return Math.hypot(projected.x - point.x, projected.y - point.y);
    }

    function pickClickFeature(features, point) {
        const poiFeatures = features.filter((feature) => feature.layer.id.startsWith("poi-"));
        if (poiFeatures.length === 0) return features[0] || null;
        return poiFeatures.reduce((closest, feature) =>
            featureDistance(feature, point) < featureDistance(closest, point) ? feature : closest
        );
    }

    function showPopup(event, feature) {
        const trailId = feature.properties?.trailId;
        const layerId = feature.layer?.id;
        const isSelectionFeature = layerId ? selectionLayerIds().includes(layerId) : false;
        const trail = trails.find((item) => item.metadata.id === trailId) ||
            (layerId ? trails.find((item) => Object.values(trailLayerIds(item.metadata.id)).includes(layerId)) : null) ||
            (isSelectionFeature && selectedTrailId ?
                trails.find((item) => item.metadata.id === selectedTrailId) || null : null);

        let content;
        let key = null;
        let anchor = event.lngLat;
        if (layerId === signalLayerId) {
            content = signalPopup(feature);
            key = `signal:${feature.properties?.id || "unknown"}`;
            const coordinates = feature.geometry?.coordinates;
            if (Array.isArray(coordinates) && coordinates.length >= 2) {
                anchor = [coordinates[0], coordinates[1]];
            }
        } else if (trail) {
            content = trailPopup(trail);
            key = `trail:${trail.metadata.id}`;
        } else {
            const category = feature.properties?.categoria;
            const details = poiCategories[category];
            const title = feature.properties?.nome;
            if (!details || typeof title !== "string" || title.length === 0) return;
            content = poiPopup(feature);
            key = `poi:${category}:${title}`;
            const coordinates = feature.geometry?.coordinates;
            if (Array.isArray(coordinates) && coordinates.length >= 2) {
                anchor = [coordinates[0], coordinates[1]];
            }
        }

        if (activePopup && key !== null && key === activePopupKey) {
            activePopup.remove();
            return;
        }

        createMapPopup(anchor, content, key);
        if (trail) selectTrail(trail);
        else clearTrailSelection();
    }

    function setInitialView(bounds) {
        if (!bounds || bounds.isEmpty()) return;
        initialBounds = bounds;
        resetButton.disabled = false;
        map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
    }

    async function loadTrails() {
        try {
            const indexResult = await fetchJSON("data/trails/index.json");
            const entries = indexResult.data?.trails;
            if (!Array.isArray(entries) || entries.length === 0) {
                throw new Error("L'indice dei sentieri è vuoto o non valido.");
            }

            const requestedTrail = new URLSearchParams(window.location.search).get("trail");
            const failures = [];

            for (const [index, entry] of entries.entries()) {
                try {
                    if (!entry || !validId(entry.id) ||
                        typeof entry.geojson !== "string" || !/^[a-z0-9][a-z0-9-]*\.geojson$/.test(entry.geojson) ||
                        typeof entry.metadata !== "string" || !/^[a-z0-9][a-z0-9-]*\.json$/.test(entry.metadata)) {
                        throw new Error("Voce non valida nell'indice dei sentieri.");
                    }

                    const metadataResult = await fetchJSON(new URL(entry.metadata, indexResult.url));
                    const metadata = metadataResult.data;
                    if (metadata?.id !== entry.id || typeof metadata.name !== "string" ||
                        !metadata.computed || !Number.isFinite(metadata.computed.lengthKm) ||
                        !metadata.sourceMetrics || typeof metadata.sourceMetrics.difficulty !== "string" ||
                        typeof metadata.sourceMetrics.type !== "string") {
                        throw new Error(`Metadati non validi per ${entry.id}.`);
                    }

                    const geojsonResult = await fetchJSON(new URL(entry.geojson, indexResult.url));
                    const geojson = geojsonResult.data;
                    if (geojson?.type !== "FeatureCollection" || !Array.isArray(geojson.features) || geojson.features.length !== 1) {
                        throw new Error(`GeoJSON non valido per ${entry.id}.`);
                    }
                    const geometry = geojson.features[0]?.geometry;
                    const { lines, coordinates } = coordinatesFor(geometry);
                    const trail = {
                        metadata,
                        geojson,
                        lines,
                        bounds: boundsFor(coordinates),
                        labelPoint: trailLabelPoint(lines),
                        color: trailColors[index % trailColors.length]
                    };
                    trails.push(trail);
                    if (styleReady) addTrailLayers(trail);
                } catch (error) {
                    console.error(`Impossibile caricare ${entry?.id || "un sentiero"}.`, error);
                    failures.push(entry?.id || "sentiero");
                }
            }

            if (trails.length === 0) throw new Error("Nessuna traccia valida è stata caricata.");
            updateCounts();
            updateTrailLabels();
            trailsStatus.textContent = failures.length ?
                t("Sentieri caricati con errori nei dati: {elenco}.", { elenco: failures.join(", ") }) :
                trails.length === 1 ? t("È stato caricato 1 sentiero.") :
                    t("Sono stati caricati {numero} sentieri.", { numero: trails.length });
            if (failures.length) trailsStatus.classList.add("error");

            const allBounds = new maplibregl.LngLatBounds();
            trails.forEach((trail) => allBounds.extend(trail.bounds));
            const requested = requestedTrail ?
                trails.find((trail) => trail.metadata.id === requestedTrail) || null : null;
            setInitialView(requested ? requested.bounds : allBounds);
            if (requested) {
                selectTrail(requested);
                trailsStatus.textContent += t(" Percorso evidenziato: {nome}.", {
                    nome: t(requested.metadata.name)
                });
            }
        } catch (error) {
            showError(trailsStatus, t("Impossibile caricare i sentieri."), error);
        }
    }

    function slugifyPoiName(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "luogo";
    }

    function poiFeatureId(feature) {
        const properties = feature?.properties || {};
        return typeof properties.id === "string" && properties.id
            ? properties.id
            : slugifyPoiName(properties.nome);
    }

    function focusRequestedPoi() {
        const requested = new URLSearchParams(window.location.search).get("poi");
        if (!requested) return;
        const feature = poiData.features.find((item) =>
            poiFeatureId(item) === requested
        );
        if (!feature) return;
        const category = feature.properties?.categoria;
        const coordinates = feature.geometry?.coordinates;
        if (!category || !Array.isArray(coordinates) || coordinates.length < 2) return;

        enableSearchLayer(category);
        map.easeTo({ center: coordinates, zoom: 15, duration: 500 });
        map.once("idle", () => {
            clearTrailSelection();
            createMapPopup(
                coordinates,
                poiPopup(feature),
                `poi:${category}:${feature.properties.nome}`
            );
        });
    }

    async function loadMobileCoverage() {
        try {
            const result = await fetchJSON("data/segnale.geojson");
            const collection = result.data;
            if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
                throw new Error("Il GeoJSON della copertura mobile non è una FeatureCollection valida.");
            }

            const visibleFeatures = [];
            for (const feature of collection.features) {
                const properties = feature?.properties || {};
                const coordinates = feature?.geometry?.coordinates;
                if (feature?.type !== "Feature" || feature.geometry?.type !== "Point" ||
                    !Array.isArray(coordinates) || coordinates.length < 2 ||
                    !Number.isFinite(coordinates[0]) || !Number.isFinite(coordinates[1])) {
                    throw new Error("Il GeoJSON contiene un punto copertura non valido.");
                }
                if (!["assente", "scarsa", "buona"].includes(properties.qualita)) {
                    throw new Error("Qualità copertura mobile non valida.");
                }
                if (!["TIM", "Vodafone", "WindTre", "Iliad", "altro"].includes(properties.operatore)) {
                    throw new Error("Operatore copertura mobile non valido.");
                }
                if (typeof properties.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(properties.id)) {
                    throw new Error("Id copertura mobile non valido.");
                }
                if (typeof properties.data_test !== "string" ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(properties.data_test)) {
                    throw new Error("Data test copertura mobile non valida.");
                }
                if (properties.note !== undefined && typeof properties.note !== "string") {
                    throw new Error("Note copertura mobile non valide.");
                }
                visibleFeatures.push(feature);
            }

            signalData = {
                type: "FeatureCollection",
                features: visibleFeatures
            };
            const source = map.getSource(signalSourceId);
            if (source) source.setData(signalData);
            updateCounts();
        } catch (error) {
            console.error("Impossibile caricare la copertura mobile:", error);
            signalData = { type: "FeatureCollection", features: [] };
            updateCounts();
            if (mapStatus) mapStatus.textContent = t("Copertura mobile non disponibile.");
        }
    }

    async function loadPointsOfInterest() {
        try {
            const result = await fetchJSON("data/poi.geojson");
            const collection = result.data;
            if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
                throw new Error("Il GeoJSON dei punti d’interesse non è una FeatureCollection valida.");
            }

            const visibleFeatures = [];
            for (const feature of collection.features) {
                const coordinates = feature?.geometry?.coordinates;
                if (feature?.type !== "Feature" || feature.geometry?.type !== "Point" ||
                    !Array.isArray(coordinates) || coordinates.length < 2 ||
                    !Number.isFinite(coordinates[0]) || !Number.isFinite(coordinates[1]) ||
                    !poiCategories[feature.properties?.categoria] ||
                    typeof feature.properties.nome !== "string" || feature.properties.nome.length === 0) {
                    throw new Error("Il GeoJSON contiene un punto d’interesse non valido.");
                }
                const properties = feature.properties;
                if (properties.sezione !== undefined &&
                    properties.sezione !== "luoghi" && properties.sezione !== "servizi") {
                    throw new Error("Il GeoJSON contiene una sezione POI non valida.");
                }
                if (properties.id !== undefined &&
                    (typeof properties.id !== "string" ||
                        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(properties.id))) {
                    throw new Error("Il GeoJSON contiene un id POI non valido.");
                }
                if (properties.url !== undefined &&
                    (typeof properties.url !== "string" || !/^https?:\/\/[^/\s]+/i.test(properties.url))) {
                    throw new Error("Il GeoJSON contiene un url POI non valido.");
                }
                if (properties.ultima_verifica !== undefined &&
                    (typeof properties.ultima_verifica !== "string" ||
                        !/^\d{4}-\d{2}-\d{2}$/.test(properties.ultima_verifica))) {
                    throw new Error("Il GeoJSON contiene una data di verifica non valida.");
                }
                if (properties.orari !== undefined && typeof properties.orari !== "string") {
                    throw new Error("Il campo orari deve essere un testo.");
                }
                if (properties.categoria === "acqua" && properties.potabile !== undefined &&
                    properties.potabile !== null && typeof properties.potabile !== "boolean") {
                    throw new Error("Il campo potabile deve essere vero, falso o null.");
                }
                if (properties.categoria !== "acqua" && properties.potabile !== undefined) {
                    throw new Error("Il campo potabile è ammesso solo con categoria 'acqua'.");
                }
                if (properties.categoria !== "ristoro" && properties.consenso_titolare !== undefined) {
                    throw new Error("Il campo consenso_titolare è ammesso solo con categoria 'ristoro'.");
                }
                if (properties.categoria === "ristoro" &&
                    properties.consenso_titolare !== undefined &&
                    typeof properties.consenso_titolare !== "boolean") {
                    throw new Error("Il campo consenso_titolare deve essere true oppure false.");
                }
                if (properties.categoria === "ristoro" && properties.consenso_titolare !== true) {
                    continue;
                }
                visibleFeatures.push(feature);
            }

            poiData = {
                type: "FeatureCollection",
                features: visibleFeatures
            };
            const source = map.getSource("map-poi");
            if (source) source.setData(poiData);
            updateCounts();
            poiStatus.textContent = poiData.features.length === 0 ?
                t("Nessun punto d’interesse è ancora disponibile.") :
                t("Sono stati caricati {numero} punti d’interesse.", { numero: poiData.features.length });
        } catch (error) {
            showError(poiStatus, t("Impossibile caricare i punti d’interesse."), error);
        }
    }

    map = new maplibregl.Map({
        container: mapElement,
        style: styles.magona,
        center: [10.584, 43.235],
        zoom: 12,
        minZoom: 10,
        maxBounds: mapBounds,
        renderWorldCopies: false,
        attributionControl: { compact: false },
        cooperativeGestures: true,
        locale: {
            "AttributionControl.ToggleAttribution": t("Mostra le attribuzioni"),
            "NavigationControl.ZoomIn": t("Ingrandisci"),
            "NavigationControl.ZoomOut": t("Riduci"),
            "NavigationControl.ResetBearing": t("Ripristina l’orientamento a nord")
        }
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");
    map.once("idle", hideMapLoading);
    mapLoadingTimer = setTimeout(hideMapLoading, 12000);
    map.on("cooperativegestureprevented", showGestureHint);

    map.on("error", (event) => {
        console.error("Errore di caricamento della mappa.", event.error || event);
        if (!styleReady) {
            mapStatus.textContent = t("Errore nel caricamento dello stile o dei dati cartografici.");
            mapStatus.classList.add("error");
            styleSelect.disabled = false;
            hideMapLoading();
        } else if (!tilesStatus.textContent) {
            tilesStatus.textContent = t("Alcuni dati cartografici non sono stati caricati.");
            tilesStatus.hidden = false;
            tilesStatus.classList.add("error");
        }
    });

    map.on("style.load", () => {
        map.once("idle", hideMapLoading);
        styleReady = true;
        mapStatus.textContent = t("Mappa pronta.");
        mapStatus.classList.remove("error");
        styleSelect.disabled = false;
        filters.disabled = false;
        terrainControls.disabled = false;
        terrain3dInput.disabled = false;
        terrainExaggerationInput.disabled = false;
        if (offlineButton && mapsOfflineCapable) offlineButton.disabled = false;
        interactiveLayerIds.length = 0;
        Object.keys(poiLayerIds).forEach((category) => delete poiLayerIds[category]);

        applyMagonaStyle();
        trails.forEach(addTrailLayers);
        ensureTrailSelectionLayers();
        ensureTrailLabelLayer();
        addPoiLayers();
        addSignalLayer();
        if (selectedTrailId) applyTrailSelection();
        else if (trails.length) updateTrailLabels();
        if (terrain3dInput.checked) applyTerrain3d();
        if (!dataLoadingStarted) {
            dataLoadingStarted = true;
            Promise.all([loadTrails(), loadPointsOfInterest(), loadMobileCoverage()]).then(() => {
                searchButton.disabled = false;
                focusRequestedPoi();
                const requestedLayer = new URLSearchParams(window.location.search).get("layer");
                if (requestedLayer === "segnale") {
                    visibility.segnale = true;
                    const signalFilter = filters.querySelector('input[data-layer="segnale"]');
                    if (signalFilter) signalFilter.checked = true;
                    updateVisibility("segnale");
                    updateMenuSummary();
                }
            });
        }
        if (initialBounds) map.fitBounds(initialBounds, { padding: 48, maxZoom: 15, duration: 0 });
    });

    function numeroLocale(valore) {
        return i18n ? i18n.number(Number(valore)) : Number(valore).toLocaleString("it-IT");
    }

    function updateTerrainExaggerationLabel() {
        terrainExaggerationValue.value = `${numeroLocale(terrainExaggerationInput.value)}×`;
    }

    function scheduleTerrainUpdate() {
        if (terrainApplyTimer !== null) clearTimeout(terrainApplyTimer);
        terrainApplyTimer = setTimeout(() => {
            terrainApplyTimer = null;
            if (terrain3dInput.checked) applyTerrain3d(false);
        }, 120);
    }

    function updateMenuSummary() {
        const activeCount = Object.values(visibility).filter(Boolean).length;
        const styleName = styleNames[currentStyle] || currentStyle;
        const terrainLabel = terrain3dInput.checked
            ? t(" · 3D {valore}×", { valore: numeroLocale(terrainExaggerationInput.value) })
            : "";
        menuCurrent.textContent = t("{stile}{rilievo} · {conteggio} {livelli}", {
            stile: styleName,
            rilievo: terrainLabel,
            conteggio: activeCount,
            livelli: activeCount === 1 ? t("livello attivo") : t("livelli attivi")
        });
        for (const [category, visible] of Object.entries(visibility)) {
            mapLegend.querySelector(`[data-legend="${category}"]`).hidden = !visible;
        }
        legendEmpty.hidden = activeCount > 0;
    }

    function normalizeSearch(text) {
        return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase(i18n ? i18n.locale : "it-IT");
    }

    function insideMapBounds(coordinates) {
        return Array.isArray(coordinates) && coordinates.length >= 2 &&
            Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1]) &&
            coordinates[0] >= mapBounds[0] && coordinates[0] <= mapBounds[2] &&
            coordinates[1] >= mapBounds[1] && coordinates[1] <= mapBounds[3];
    }

    function clearSearchSelection() {
        if (searchMarker) searchMarker.remove();
        if (searchPopup) searchPopup.remove();
        if (activePopup && activePopup !== searchPopup) activePopup.remove();
        searchMarker = null;
        searchPopup = null;
        activePopup = null;
        activePopupKey = null;
        locationButton.classList.remove("is-active");
    }

    function clearUserLocation() {
        if (userPopup) userPopup.remove();
        if (userMarker) userMarker.remove();
        userPopup = null;
        userMarker = null;
        userPopupOpen = false;
    }

    function setSearchResultsVisible(visible) {
        searchResults.hidden = !visible;
        searchInput.setAttribute("aria-expanded", String(visible));
    }

    function renderGuideStep() {
        guideCount.textContent = t("Passo {passo} di {totale}", {
            passo: guideStep + 1,
            totale: guideSteps.length
        });
        guideProgress.max = guideSteps.length;
        guideProgress.value = guideStep + 1;
        guideStepText.textContent = t(guideSteps[guideStep]);
        guideBackButton.hidden = guideStep === 0;
        guideNextButton.textContent = guideStep === guideSteps.length - 1 ? t("Esplora") : t("Avanti");
    }

    function openGuide() {
        guideStep = 0;
        renderGuideStep();
        if (!guideDialog.open) guideDialog.showModal();
        guideNextButton.focus();
    }

    function finishGuide() {
        if (guideDialog.open) guideDialog.close();
    }

    guideOpenButton.addEventListener("click", openGuide);
    document.getElementById("map-guide-skip").addEventListener("click", finishGuide);
    guideBackButton.addEventListener("click", () => {
        if (guideStep > 0) guideStep -= 1;
        renderGuideStep();
    });
    guideNextButton.addEventListener("click", () => {
        if (guideStep === guideSteps.length - 1) {
            finishGuide();
            return;
        }
        guideStep += 1;
        renderGuideStep();
    });
    guideDialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finishGuide();
    });
    guideDialog.addEventListener("close", () => {
        guideOpenButton.focus();
    });

    function enableSearchLayer(category) {
        if (visibility[category]) return;
        visibility[category] = true;
        filters.querySelector(`input[data-layer="${category}"]`).checked = true;
        updateVisibility(category);
        updateMenuSummary();
    }

    function selectSearchResult(result) {
        searchVersion += 1;
        if (searchController) searchController.abort();
        searchController = null;
        setSearchResultsVisible(false);
        searchStatus.textContent = "";
        clearSearchSelection();
        if (result.trail) {
            enableSearchLayer("sentieri");
            map.fitBounds(result.trail.bounds, { padding: 48, maxZoom: 15 });
            searchPopup = null;
            createMapPopup(result.trail.lines[0][0], trailPopup(result.trail), `trail:${result.trail.metadata.id}`);
            selectTrail(result.trail);
        } else {
            clearTrailSelection();
            if (result.category) enableSearchLayer(result.category);
            map.easeTo({ center: result.coordinates, zoom: 15 });
            const content = result.feature
                ? poiPopup(result.feature)
                : popupElement(result.name, result.detail);
            searchPopup = new maplibregl.Popup({ offset: 12, maxWidth: "320px" }).setDOMContent(content);
            if (result.category) {
                searchPopup.setLngLat(result.coordinates).addTo(map);
                styleMapPopup(searchPopup);
            } else {
                searchMarker = new maplibregl.Marker({ color: "#315d3b" })
                    .setLngLat(result.coordinates).setPopup(searchPopup).addTo(map).togglePopup();
                styleMapPopup(searchPopup);
            }
        }
    }

    function renderSearchResults(results) {
        searchResults.replaceChildren();
        for (const result of results) {
            const item = document.createElement("li");
            const button = document.createElement("button");
            const name = document.createElement("strong");
            const detail = document.createElement("small");
            button.type = "button";
            button.setAttribute("role", "option");
            name.textContent = result.name;
            detail.textContent = result.detail;
            button.append(name, detail);
            button.addEventListener("click", () => selectSearchResult(result));
            item.append(button);
            searchResults.append(item);
        }
        setSearchResultsVisible(results.length > 0);
    }

    function localSearchResults(query) {
        const matches = (name) => normalizeSearch(name).includes(query);
        const trailResults = trails.filter((trail) => matches(trail.metadata.name)).map((trail) => ({
            name: t(trail.metadata.name),
            detail: t("Sentiero · dati del sito"),
            trail
        }));
        const poiResults = poiData.features.filter((feature) => matches(feature.properties.nome)).map((feature) => ({
            name: feature.properties.nome,
            detail: t("{categoria} · dati del sito", {
                categoria: t(poiCategories[feature.properties.categoria].label)
            }),
            category: feature.properties.categoria,
            coordinates: feature.geometry.coordinates,
            feature
        }));
        return [...trailResults, ...poiResults];
    }

    async function searchPlaces(query, signal) {
        if (placeCache.has(query)) return placeCache.get(query);
        const url = new URL("https://photon.komoot.io/api/");
        url.search = new URLSearchParams({
            q: query, lat: "43.25", lon: "10.60", limit: "5", lang: "default"
        }).toString();
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error(`Photon HTTP ${response.status}`);
        const data = await response.json();
        if (data?.type !== "FeatureCollection" || !Array.isArray(data.features)) {
            throw new Error("Risposta Photon non valida.");
        }
        const results = data.features.filter((feature) => {
            const coords = feature?.geometry?.coordinates;
            return feature?.geometry?.type === "Point" && Array.isArray(coords) &&
                insideMapBounds(coords) &&
                typeof feature.properties?.name === "string" && feature.properties.name.trim();
        }).map((feature) => {
            const properties = feature.properties;
            const area = [properties.city, properties.county, properties.state, properties.country]
                .filter((part, index, parts) => typeof part === "string" && part !== properties.name && parts.indexOf(part) === index)
                .join(", ");
            return {
                name: properties.name,
                detail: t("Luogo · {area}OpenStreetMap / Photon", {
                    area: area ? `${area} · ` : ""
                }),
                coordinates: feature.geometry.coordinates.slice(0, 2)
            };
        });
        placeCache.set(query, results);
        return results;
    }

    searchForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        mapMenu.open = false;
        const query = searchInput.value.trim();
        searchVersion += 1;
        const version = searchVersion;
        if (searchController) searchController.abort();
        searchController = null;
        searchStatus.classList.remove("error");
        if (query.length < 2) {
            renderSearchResults([]);
            searchStatus.textContent = t("Inserisci almeno 2 caratteri.");
            return;
        }
        const local = localSearchResults(normalizeSearch(query));
        renderSearchResults(local);
        searchStatus.textContent = t("Ricerca dei luoghi in corso…");
        const controller = new AbortController();
        searchController = controller;
        try {
            const places = await searchPlaces(query, controller.signal);
            if (version !== searchVersion) return;
            const results = [...local, ...places];
            renderSearchResults(results);
            searchStatus.textContent = results.length === 1
                ? t("1 risultato. Seleziona un risultato per vederlo sulla mappa.")
                : results.length
                    ? t("{numero} risultati. Seleziona un risultato per vederlo sulla mappa.", { numero: results.length })
                    : t("Nessun risultato trovato.");
        } catch (error) {
            if (version !== searchVersion) return;
            console.error("Ricerca dei luoghi non disponibile.", error);
            searchStatus.textContent = local.length
                ? t("Ricerca dei luoghi non disponibile. Sono mostrati solo i risultati locali.")
                : t("Ricerca dei luoghi non disponibile. Riprova più tardi.");
            searchStatus.classList.add("error");
        } finally {
            if (searchController === controller) searchController = null;
        }
    });

    searchInput.addEventListener("input", () => {
        searchVersion += 1;
        if (searchController) searchController.abort();
        searchController = null;
        setSearchResultsVisible(false);
        searchStatus.textContent = "";
        searchStatus.classList.remove("error");
    });

    searchInput.addEventListener("focus", () => {
        mapMenu.open = false;
    });

    mapMenu.addEventListener("toggle", () => {
        if (!mapMenu.open) return;
        searchVersion += 1;
        if (searchController) searchController.abort();
        searchController = null;
        setSearchResultsVisible(false);
        searchStatus.textContent = "";
    });

    document.addEventListener("click", (event) => {
        if (searchForm.contains(event.target)) return;
        if (searchResults.hidden && !searchController) return;
        searchVersion += 1;
        if (searchController) searchController.abort();
        searchController = null;
        setSearchResultsVisible(false);
        searchStatus.textContent = "";
    });

    let satellitePrefetchKey = "";

    function prefetchSatelliteTiles() {
        if (!styleReady || currentStyle === "satellite") return;
        const bounds = map.getBounds();
        if (!bounds) return;
        const zoom = Math.round(map.getZoom() + Math.log2(512 / satelliteTileSize));
        const center = map.getCenter();
        const key = `${zoom}:${center.lng.toFixed(3)}:${center.lat.toFixed(3)}`;
        if (key === satellitePrefetchKey) return;
        satellitePrefetchKey = key;
        const scale = 2 ** zoom;
        const toTileX = (longitude) =>
            Math.min(scale - 1, Math.max(0, Math.floor(((longitude + 180) / 360) * scale)));
        const toTileY = (latitude) => {
            const radians = (Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 180;
            return Math.min(scale - 1, Math.max(0, Math.floor(
                (1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2 * scale
            )));
        };
        const minX = toTileX(bounds.getWest());
        const maxX = toTileX(bounds.getEast());
        const minY = toTileY(bounds.getNorth());
        const maxY = toTileY(bounds.getSouth());
        const centerX = toTileX(center.lng);
        const centerY = toTileY(center.lat);
        const tiles = [];
        for (let x = minX; x <= maxX; x += 1) {
            for (let y = minY; y <= maxY; y += 1) {
                tiles.push({ x, y, distance: Math.hypot(x - centerX, y - centerY) });
            }
        }
        tiles.sort((a, b) => a.distance - b.distance);
        tiles.slice(0, 16).forEach(({ x, y }) => {
            const image = new Image();
            image.crossOrigin = "anonymous";
            image.decoding = "async";
            image.src = satelliteImageryTile
                .replace("{z}", zoom)
                .replace("{x}", x)
                .replace("{y}", y);
        });
    }

    mapMenu.addEventListener("toggle", () => {
        if (mapMenu.open) prefetchSatelliteTiles();
    });
    const satelliteStyleInput = styleSelect.querySelector('input[value="satellite"]');
    satelliteStyleInput?.addEventListener("pointerenter", prefetchSatelliteTiles);
    satelliteStyleInput?.addEventListener("focus", prefetchSatelliteTiles);

    styleSelect.addEventListener("change", (event) => {
        const styleName = event.target.value;
        const style = styles[styleName];
        if (!style) return;
        currentStyle = styleName;
        updateMenuSummary();
        styleReady = false;
        styleSelect.disabled = true;
        terrainControls.disabled = true;
        terrain3dInput.disabled = true;
        terrainExaggerationInput.disabled = true;
        mapStatus.textContent = t("Caricamento dello stile della mappa…");
        mapStatus.classList.remove("error");
        tilesStatus.hidden = true;
        tilesStatus.textContent = "";
        if (terrainApplyTimer !== null) {
            clearTimeout(terrainApplyTimer);
            terrainApplyTimer = null;
        }
        if (terrain3dInput.checked) {
            disableTerrain(true);
        }
        stopSelectionPulse();
        showMapLoading();
        map.setStyle(typeof style === "string" ? style : structuredClone(style));
    });

    filters.addEventListener("change", (event) => {
        const input = event.target;
        const category = input.dataset.layer;
        if (!Object.hasOwn(visibility, category)) return;
        visibility[category] = input.checked;
        updateVisibility(category);
        updateMenuSummary();
    });

    terrain3dInput.addEventListener("change", () => {
        if (terrainApplyTimer !== null) {
            clearTimeout(terrainApplyTimer);
            terrainApplyTimer = null;
        }
        applyTerrain3d();
    });
    terrainExaggerationInput.addEventListener("input", () => {
        updateTerrainExaggerationLabel();
        if (terrain3dInput.checked) scheduleTerrainUpdate();
    });
    updateTerrainExaggerationLabel();

    resetButton.addEventListener("click", () => {
        clearSearchSelection();
        clearUserLocation();
        clearTrailSelection();
        if (initialBounds) map.fitBounds(initialBounds, { padding: 48, maxZoom: 15 });
    });

    function reportLocationMessage(message, isError = false, soloMappa = false) {
        mapStatus.textContent = message;
        mapStatus.classList.toggle("error", isError);
        if (!soloMappa && mapFrame.classList.contains("is-expanded")) {
            searchStatus.textContent = message;
            searchStatus.classList.toggle("error", isError);
        }
    }

    locationButton.addEventListener("click", () => {
        if (!navigator.geolocation) {
            reportLocationMessage(t("Questo browser non supporta la geolocalizzazione."), true);
            return;
        }
        locationButton.disabled = true;
        locationButton.classList.add("is-loading");
        locationButton.setAttribute("aria-busy", "true");
        reportLocationMessage(t("Richiesta della posizione…"));
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const center = [position.coords.longitude, position.coords.latitude];
                clearSearchSelection();
                clearUserLocation();

                const markerElement = document.createElement("div");
                markerElement.className = "map-user-marker";
                markerElement.setAttribute("aria-hidden", "true");
                markerElement.addEventListener("dblclick", (event) => event.stopPropagation());
                markerElement.addEventListener("click", (event) => {
                    event.stopPropagation();
                    if (!userPopup) return;
                    if (userPopupOpen) {
                        userPopup.remove();
                    } else {
                        userPopup.addTo(map);
                        styleMapPopup(userPopup);
                        userPopupOpen = true;
                    }
                });

                const accuracy = Number(position.coords.accuracy);
                const accuracyText = Number.isFinite(accuracy) && accuracy > 0
                    ? t("Precisione ±{metri} m", { metri: numeroLocale(Math.round(accuracy)) })
                    : t("Rilevata su richiesta");
                const content = popupElement(
                    t("La tua posizione"),
                    t("La posizione non viene salvata e potrebbe non essere precisa al 100%."),
                    null,
                    null,
                    accuracyText
                );

                userPopup = new maplibregl.Popup({
                    offset: 26,
                    maxWidth: "300px",
                    closeButton: true,
                    focusAfterOpen: false
                })
                    .setLngLat(center)
                    .setDOMContent(content);
                userPopup.on("close", () => {
                    userPopupOpen = false;
                });
                userMarker = new maplibregl.Marker({ element: markerElement, anchor: "center" })
                    .setLngLat(center)
                    .addTo(map);
                userPopup.addTo(map);
                userPopupOpen = true;
                styleMapPopup(userPopup);
                map.flyTo({ center, zoom: 14, duration: 700 });
                locationButton.classList.remove("is-loading");
                locationButton.classList.add("is-active");
                locationButton.removeAttribute("aria-busy");
                locationButton.disabled = false;
                reportLocationMessage(t("Mappa centrata sulla tua posizione; potrebbe non essere precisa al 100%. La posizione non viene salvata."));
            },
            (error) => {
                const message = error.code === error.PERMISSION_DENIED
                    ? t("Posizione non condivisa: autorizza la geolocalizzazione se vuoi usare questa funzione.")
                    : error.code === error.POSITION_UNAVAILABLE
                        ? t("Posizione non disponibile in questo momento.")
                        : t("Richiesta della posizione scaduta. Riprova.");
                reportLocationMessage(message, true);
                locationButton.classList.remove("is-loading");
                locationButton.removeAttribute("aria-busy");
                locationButton.disabled = false;
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
    });

    // --- Mappa in cache per l'uso offline -----------------------------------
    function markerCacheOffline() {
        return new URL(mapCacheMarker, new URL("./", document.baseURI)).href;
    }

    function impostaStatoOffline(attivo) {
        if (!offlineButton) return;
        const etichetta = attivo
            ? t("Mappa offline attiva: premi per svuotare la cache")
            : t("Mappa offline: salva la mappa visibile e usala senza connessione");
        offlineButton.classList.toggle("is-active", attivo);
        offlineButton.setAttribute("aria-pressed", String(attivo));
        offlineButton.title = etichetta;
        offlineButton.setAttribute("aria-label", etichetta);
    }

    function impostaOfflineOccupato(occupato) {
        offlineBusy = occupato;
        if (!offlineButton) return;
        offlineButton.classList.toggle("is-busy", occupato);
        offlineButton.setAttribute("aria-busy", String(occupato));
    }

    function registraServiceWorkerMappa() {
        if (!mapsOfflineCapable) return Promise.resolve(null);
        if (!mapWorkerPromise) {
            mapWorkerPromise = navigator.serviceWorker.register("sw.js", { scope: "./" })
                .then(async (registration) => {
                    await navigator.serviceWorker.ready;
                    return registration.active || registration.waiting || registration.installing || null;
                })
                .catch((error) => {
                    console.error("Impossibile attivare la cache offline della mappa.", error);
                    mapWorkerPromise = null;
                    return null;
                });
        }
        return mapWorkerPromise;
    }

    async function sincronizzaStatoOffline() {
        if (!mapsOfflineCapable) return false;
        try {
            const cache = await caches.open(mapCacheName);
            const marker = await cache.match(markerCacheOffline());
            const chiavi = await cache.keys();
            const attivo = Boolean(marker) && chiavi.length > 1;
            impostaStatoOffline(attivo);
            return attivo;
        } catch (error) {
            console.warn("Impossibile leggere la cache offline della mappa.", error);
            return false;
        }
    }

    function coordinateTessera(longitudine, latitudine, zoom) {
        const numero = 2 ** zoom;
        const lat = Math.max(-85.05112878, Math.min(85.05112878, latitudine));
        const x = Math.floor(((longitudine + 180) / 360) * numero);
        const seno = Math.sin((lat * Math.PI) / 180);
        const y = Math.floor((0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI)) * numero);
        return [
            Math.max(0, Math.min(numero - 1, x)),
            Math.max(0, Math.min(numero - 1, y))
        ];
    }

    function intervalloTessere(bounds, zoom) {
        const [xMin, yMin] = coordinateTessera(bounds.getWest(), bounds.getNorth(), zoom);
        const [xMax, yMax] = coordinateTessera(bounds.getEast(), bounds.getSouth(), zoom);
        if (xMax < xMin || yMax < yMin) return null;
        return { xMin, xMax, yMin, yMax };
    }

    function espandiTessera(template, zoom, x, y) {
        return template
            .replace(/\{z\}/g, String(zoom))
            .replace(/\{x\}/g, String(x))
            .replace(/\{y\}/g, String(y))
            .replace(/\{s\}/g, ["a", "b", "c"][(x + y) % 3])
            .replace(/\{r\}/g, "");
    }

    function aggiungiTessereFonte(fonte, urls, limite) {
        const template = Array.isArray(fonte.tiles)
            ? fonte.tiles.find((voce) => typeof voce === "string" && !voce.includes("{quadkey}"))
            : null;
        if (!template) return 0;
        const bounds = map.getBounds();
        const zoom = map.getZoom();
        const minZoom = Number.isFinite(fonte.minzoom) ? fonte.minzoom : 0;
        const maxZoom = Number.isFinite(fonte.maxzoom) ? fonte.maxzoom : 22;
        const inizio = Math.max(0, Math.floor(minZoom), Math.floor(zoom) - 1);
        const fine = Math.min(22, Math.floor(maxZoom), Math.ceil(zoom) + 2);
        let usate = 0;
        for (let z = inizio; z <= fine; z += 1) {
            const intervallo = intervalloTessere(bounds, z);
            if (!intervallo) continue;
            const conteggio = (intervallo.xMax - intervallo.xMin + 1) * (intervallo.yMax - intervallo.yMin + 1);
            if (usate + conteggio > limite) break;
            for (let x = intervallo.xMin; x <= intervallo.xMax; x += 1) {
                for (let y = intervallo.yMin; y <= intervallo.yMax; y += 1) {
                    urls.add(espandiTessera(template, z, x, y));
                }
            }
            usate += conteggio;
        }
        return usate;
    }

    async function raccogliUrlOffline() {
        const pagina = new URL(location.href);
        const radice = new URL("./", pagina);
        const urls = new Set();
        const aggiungi = (valore, base = pagina) => {
            if (typeof valore !== "string" || !valore) return;
            try {
                const url = new URL(valore, base);
                if (url.protocol !== "http:" && url.protocol !== "https:") return;
                url.hash = "";
                urls.add(url.href);
            } catch (error) {
                // URL non valido: la voce viene ignorata.
            }
        };

        aggiungi(pagina.href);
        for (const elemento of document.querySelectorAll('script[src], link[rel="stylesheet"][href]')) {
            aggiungi(elemento.getAttribute("src") || elemento.getAttribute("href"));
        }
        for (const percorso of [
            "mappa.html", "css/home.css", "css/mappa.css", "js/site.js", "js/i18n.js",
            "js/map-engine.js", "i18n/en.js", "data/poi.geojson", "data/trails/index.json",
            maplibreModuleUrl
        ]) {
            aggiungi(percorso, radice);
        }

        try {
            const indice = await fetchJSON(new URL("data/trails/index.json", pagina).href);
            const sentieri = Array.isArray(indice.data?.trails) ? indice.data.trails : [];
            for (const voce of sentieri) {
                aggiungi(voce?.metadata, indice.url);
                aggiungi(voce?.geojson, indice.url);
            }
        } catch (error) {
            console.warn("Impossibile elencare i dati dei sentieri per la cache offline.", error);
        }

        if (!map || !styleReady) return [...urls];
        const stile = map.getStyle();
        const baseStile = typeof styles[currentStyle] === "string" ? styles[currentStyle] : pagina.href;
        if (typeof styles[currentStyle] === "string") aggiungi(styles[currentStyle]);

        const fonti = [];
        for (const fonte of Object.values(stile.sources || {})) {
            if (!fonte || typeof fonte !== "object") continue;
            if (Array.isArray(fonte.tiles)) {
                fonti.push({ tiles: fonte.tiles, minzoom: fonte.minzoom, maxzoom: fonte.maxzoom });
                continue;
            }
            if (typeof fonte.url === "string") {
                const tilejsonUrl = new URL(fonte.url, baseStile).href;
                aggiungi(tilejsonUrl);
                try {
                    const tilejson = await fetchJSON(tilejsonUrl);
                    if (Array.isArray(tilejson.data?.tiles)) {
                        fonti.push({
                            tiles: tilejson.data.tiles,
                            minzoom: tilejson.data.minzoom,
                            maxzoom: tilejson.data.maxzoom
                        });
                    }
                } catch (error) {
                    console.warn(`Impossibile leggere le tessere di ${tilejsonUrl}.`, error);
                }
            }
        }
        const limite = Math.max(48, Math.floor(offlineMaxTiles / Math.max(1, fonti.length)));
        let tessereAggiunte = 0;
        for (const fonte of fonti) tessereAggiunte += aggiungiTessereFonte(fonte, urls, limite);
        if (tessereAggiunte === 0) throw new Error("Nessuna tessera cartografica disponibile.");

        if (typeof stile.glyphs === "string") {
            const fontstack = new Set();
            for (const layer of Array.isArray(stile.layers) ? stile.layers : []) {
                const font = layer?.layout?.["text-font"];
                if (Array.isArray(font) && font.length) {
                    fontstack.add(font.map((nome) => encodeURIComponent(String(nome))).join(","));
                }
            }
            if (fontstack.size === 0) fontstack.add("Noto%20Sans%20Regular");
            for (const stack of [...fontstack].slice(0, 4)) {
                for (const intervallo of ["0-255", "256-511"]) {
                    aggiungi(stile.glyphs.replace("{fontstack}", stack).replace("{range}", intervallo), baseStile);
                }
            }
        }

        const sprites = Array.isArray(stile.sprite)
            ? stile.sprite.map((voce) => voce?.url).filter(Boolean)
            : [stile.sprite];
        for (const sprite of sprites) {
            if (typeof sprite !== "string") continue;
            for (const suffisso of [".json", ".png", "@2x.json", "@2x.png"]) {
                aggiungi(`${sprite}${suffisso}`, baseStile);
            }
        }

        return [...urls];
    }

    function hideOfflineHint() {
        clearTimeout(offlineHintTimeout);
        if (!offlineHint) return;
        offlineHint.classList.remove("is-visible");
        offlineHint.setAttribute("aria-hidden", "true");
        const progress = offlineHint.querySelector(".map-hint-progress");
        if (progress) progress.replaceWith(progress.cloneNode(false));
    }

    function showOfflineHint(messaggio, { azione = true } = {}) {
        if (!offlineHint || !offlineHintText) return;
        hideGestureHint();
        hideWakeLockHint();
        offlineHintText.textContent = messaggio;
        const progress = offlineHint.querySelector(".map-hint-progress");
        if (progress) progress.replaceWith(progress.cloneNode(false));
        void offlineHint.offsetWidth;
        offlineHint.classList.add("is-visible");
        offlineHint.setAttribute("aria-hidden", "false");
        clearTimeout(offlineHintTimeout);
        offlineHintTimeout = setTimeout(hideOfflineHint, 5000);
    }

    function svuotaStatoRicerca() {
        searchStatus.textContent = "";
        searchStatus.classList.remove("error");
    }

    async function attivaMappaOffline() {
        if (!mapsOfflineCapable) {
            reportLocationMessage(t("La mappa offline richiede HTTPS (o localhost) e un browser con service worker."), true);
            return;
        }
        if (!styleReady) {
            reportLocationMessage(t("Attendi il caricamento della mappa e riprova."), true);
            return;
        }
        hideOfflineHint();
        impostaOfflineOccupato(true);
        showOfflineHint(t("Salvataggio mappa offline…"));
        const worker = await registraServiceWorkerMappa();
        if (!worker) {
            impostaOfflineOccupato(false);
            reportLocationMessage(t("Impossibile preparare la mappa offline."), true);
            return;
        }
        let urls = [];
        try {
            urls = await raccogliUrlOffline();
        } catch (error) {
            console.error("Impossibile preparare la mappa offline.", error);
        }
        if (!urls.length) {
            impostaOfflineOccupato(false);
            reportLocationMessage(t("Impossibile preparare la mappa offline."), true);
            return;
        }
        worker.postMessage({ type: "MAGONA_MAP_CACHE", urls });
    }

    async function disattivaMappaOffline() {
        hideOfflineHint();
        impostaOfflineOccupato(true);
        try {
            await caches.delete(mapCacheName);
        } catch (error) {
            console.warn("Impossibile svuotare la cache offline della mappa.", error);
        }
        const worker = await registraServiceWorkerMappa();
        worker?.postMessage({ type: "MAGONA_MAP_DISABLE" });
        impostaStatoOffline(false);
        impostaOfflineOccupato(false);
        const messaggio = t("Mappa offline disattivata.");
        svuotaStatoRicerca();
        showOfflineHint(messaggio, { azione: false });
    }

    function gestisciMessaggioCache(event) {
        const dati = event.data;
        if (!dati || typeof dati !== "object") return;
        if (dati.type === "MAGONA_MAP_CACHE_PROGRESS") {
            const totale = Number(dati.total) || 0;
            const fatte = Number(dati.done) || 0;
            const percentuale = totale ? Math.min(100, Math.round((fatte / totale) * 100)) : 0;
            showOfflineHint(t("Salvataggio offline: {percentuale}%", {
                percentuale: numeroLocale(percentuale)
            }));
            return;
        }
        if (dati.type !== "MAGONA_MAP_CACHE_DONE") return;
        impostaOfflineOccupato(false);
        const salvate = Number(dati.saved) || 0;
        const fallite = Number(dati.failed) || 0;
        if (salvate > 0) {
            impostaStatoOffline(true);
            const messaggio = fallite > 0
                ? t("Mappa offline salvata in parte.")
                : t("Mappa offline salvata.");
            svuotaStatoRicerca();
            showOfflineHint(messaggio);
        } else {
            hideOfflineHint();
            impostaStatoOffline(false);
            reportLocationMessage(t("Impossibile salvare la mappa offline. Controlla la connessione e riprova."), true);
        }
    }

    function aggiornaMessaggioRete() {
        if (!offlineButton || !mapsOfflineCapable) return;
        const attivo = offlineButton.getAttribute("aria-pressed") === "true";
        if (navigator.onLine) {
            if (networkWasOffline) reportLocationMessage(t("Connessione di rete ripristinata."));
        } else {
            reportLocationMessage(
                attivo
                    ? t("Sei offline: la mappa usa i dati salvati in questo browser.")
                    : t("Sei offline e non ci sono dati salvati: la mappa potrebbe non caricarsi."),
                !attivo
            );
        }
        networkWasOffline = !navigator.onLine;
    }

    if (offlineButton) {
        if (!mapsOfflineCapable) {
            offlineButton.title = t("La mappa offline richiede HTTPS (o localhost) e un browser con service worker.");
            offlineButton.setAttribute("aria-label", offlineButton.title);
        } else {
            sincronizzaStatoOffline();
            offlineButton.addEventListener("click", () => {
                if (offlineBusy) return;
                if (offlineButton.getAttribute("aria-pressed") === "true") disattivaMappaOffline();
                else attivaMappaOffline();
            });
            if (offlineHintOff) {
                offlineHintOff.addEventListener("click", () => {
                    hideOfflineHint();
                    if (offlineButton.getAttribute("aria-pressed") === "true") disattivaMappaOffline();
                });
            }
            if (offlineHintClose) {
                offlineHintClose.addEventListener("click", () => {
                    hideOfflineHint();
                    offlineButton.focus();
                });
            }
            if (offlineHint) {
                offlineHint.addEventListener("focusin", () => clearTimeout(offlineHintTimeout));
                offlineHint.addEventListener("focusout", () => {
                    if (offlineHint.classList.contains("is-visible")) {
                        offlineHintTimeout = setTimeout(hideOfflineHint, 1200);
                    }
                });
            }
            navigator.serviceWorker.addEventListener("message", gestisciMessaggioCache);
        }
    }
    window.addEventListener("offline", aggiornaMessaggioRete);
    window.addEventListener("online", aggiornaMessaggioRete);

    function impostaStatoSveglia(attivo) {
        if (!wakeLockButton) return;
        wakeLockButton.classList.toggle("is-active", attivo);
        wakeLockButton.setAttribute("aria-pressed", String(attivo));
    }

    function hideWakeLockHint() {
        clearTimeout(wakeLockHintTimeout);
        if (!wakeLockHint) return;
        wakeLockHint.classList.remove("is-visible");
        wakeLockHint.setAttribute("aria-hidden", "true");
        const progress = wakeLockHint.querySelector(".map-hint-progress");
        if (progress) progress.classList.remove("is-running");
    }

    function showWakeLockHint(messaggio = "Schermo sempre acceso attivo.") {
        if (!wakeLockHint || !wakeLockHintText) return;
        hideGestureHint();
        hideOfflineHint();
        wakeLockHintText.textContent = t(messaggio);
        const progress = wakeLockHint.querySelector(".map-hint-progress");
        if (progress) {
            progress.replaceWith(progress.cloneNode(false));
        }
        void wakeLockHint.offsetWidth;
        wakeLockHint.classList.add("is-visible");
        wakeLockHint.setAttribute("aria-hidden", "false");
        clearTimeout(wakeLockHintTimeout);
        wakeLockHintTimeout = setTimeout(hideWakeLockHint, 5000);
    }

    async function richiediSveglia(mostraAnnuncio = false) {
        if (!wakeLockCapable || !wakeLockWanted || wakeLockSentinel) return;
        try {
            const sentinel = await navigator.wakeLock.request("screen");
            if (!wakeLockWanted) {
                await sentinel.release();
                return;
            }
            wakeLockSentinel = sentinel;
            sentinel.addEventListener("release", () => {
                if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
            });
            impostaStatoSveglia(true);
            if (mostraAnnuncio) showWakeLockHint();
            else hideWakeLockHint();
        } catch (error) {
            console.error("Impossibile mantenere lo schermo acceso.", error);
            wakeLockSentinel = null;
            wakeLockWanted = false;
            hideWakeLockHint();
            impostaStatoSveglia(false);
            reportLocationMessage(t("Impossibile mantenere lo schermo acceso."), true);
        }
    }

    async function rilasciaSveglia(mostraAnnuncio = false) {
        wakeLockWanted = false;
        hideWakeLockHint();
        if (wakeLockSentinel) {
            try {
                await wakeLockSentinel.release();
            } catch (error) {
                console.warn("Impossibile rilasciare il blocco dello schermo.", error);
            }
            wakeLockSentinel = null;
        }
        impostaStatoSveglia(false);
        if (mostraAnnuncio) showWakeLockHint("Schermo sempre acceso disattivato.");
    }

    if (wakeLockButton) {
        if (!wakeLockCapable) {
            wakeLockButton.disabled = true;
            wakeLockButton.title = t("Questo browser non supporta il blocco dello schermo acceso.");
            wakeLockButton.setAttribute("aria-label", wakeLockButton.title);
        } else {
            wakeLockButton.addEventListener("click", () => {
                if (wakeLockWanted) {
                    rilasciaSveglia(true);
                } else {
                    wakeLockWanted = true;
                    richiediSveglia(true);
                }
            });
            if (wakeLockHintOff) {
                wakeLockHintOff.addEventListener("click", () => {
                    if (wakeLockWanted) {
                        rilasciaSveglia(true);
                    } else {
                        hideWakeLockHint();
                    }
                });
            }
            if (wakeLockHintClose) {
                wakeLockHintClose.addEventListener("click", () => {
                    hideWakeLockHint();
                    wakeLockButton.focus();
                });
            }
            if (wakeLockHint) {
                wakeLockHint.addEventListener("focusin", () => clearTimeout(wakeLockHintTimeout));
                wakeLockHint.addEventListener("focusout", () => {
                    if (wakeLockHint.classList.contains("is-visible")) {
                        wakeLockHintTimeout = setTimeout(hideWakeLockHint, 1200);
                    }
                });
            }
        }
    }

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
            hideWakeLockHint();
            hideOfflineHint();
        } else if (wakeLockWanted) {
            richiediSveglia();
        }
    });
    window.addEventListener("pageshow", (event) => {
        if (event.persisted && wakeLockWanted) richiediSveglia();
    });
    window.addEventListener("pagehide", () => {
        if (wakeLockSentinel) wakeLockSentinel.release().catch(() => {});
    });

    function updateGestureHintText() {
        gestureHintText.textContent = coarsePointer.matches
            ? t("Usa due dita per spostare e ingrandire la mappa")
            : t("Usa {tasto} e la rotellina per ingrandire la mappa", {
                tasto: isMacPlatform ? "⌘" : "Ctrl"
            });
    }

    function hideGestureHint() {
        clearTimeout(gestureHintTimeout);
        gestureHint.classList.remove("is-visible");
        gestureHint.setAttribute("aria-hidden", "true");
    }

    function showGestureHint() {
        if (mapFrame.classList.contains("is-expanded")) return;
        hideWakeLockHint();
        hideOfflineHint();
        updateGestureHintText();
        gestureHint.classList.add("is-visible");
        gestureHint.setAttribute("aria-hidden", "false");
        clearTimeout(gestureHintTimeout);
        gestureHintTimeout = setTimeout(hideGestureHint, 2600);
    }

    function setMapExpanded(expanded) {
        mapFrame.classList.toggle("is-expanded", expanded);
        document.body.classList.toggle("map-expanded", expanded);
        expandButton.hidden = expanded;
        closeButton.hidden = !expanded;
        if (map?.cooperativeGestures) {
            if (expanded) {
                map.cooperativeGestures.disable();
                map.scrollZoom.enable();
            } else {
                map.cooperativeGestures.enable();
            }
        }
        if (expanded) {
            hideGestureHint();
            hideWakeLockHint();
            hideOfflineHint();
        }
        expandButton.setAttribute("aria-expanded", String(expanded));
        expandButton.setAttribute("aria-pressed", String(expanded));
        expandLabel.textContent = expanded ? t("Riduci mappa") : t("Espandi mappa");
        expandButton.setAttribute("aria-label", expandLabel.textContent);
        expandButton.title = expanded ? t("Torna alle dimensioni normali della mappa") :
            t("Espandi la mappa senza nascondere la barra del browser");
        window.requestAnimationFrame(() => map?.resize());
        if (expanded) {
            closeButton.focus();
        } else {
            expandButton.focus();
        }
    }

    gestureHint.addEventListener("focusin", () => clearTimeout(gestureHintTimeout));
    gestureHint.addEventListener("focusout", () => {
        if (gestureHint.classList.contains("is-visible")) {
            gestureHintTimeout = setTimeout(hideGestureHint, 800);
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Control" || event.key === "Meta") hideGestureHint();
    }, { passive: true });
    gestureHintExpandButton.addEventListener("click", () => {
        hideGestureHint();
        expandButton.click();
    });
    coarsePointer.addEventListener("change", updateGestureHintText);

    expandButton.addEventListener("click", () => {
        setMapExpanded(expandButton.getAttribute("aria-expanded") !== "true");
    });
    closeButton.addEventListener("click", () => setMapExpanded(false));
    document.addEventListener("keydown", (event) => {
        if (document.getElementById("site-menu").classList.contains("open")) return;
        if (mapFrame.classList.contains("is-expanded") && event.key === "Tab") {
            const focusable = [...mapFrame.querySelectorAll('a[href], button:not([disabled]):not([hidden]), input:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')]
                .filter((element) => element.getClientRects().length > 0);
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
            return;
        }
        if (event.key !== "Escape") return;
        if (!searchResults.hidden || searchController) {
            searchVersion += 1;
            if (searchController) searchController.abort();
            searchController = null;
            setSearchResultsVisible(false);
            searchStatus.textContent = "";
            searchInput.focus();
            return;
        }
        if (mapMenu.open) {
            mapMenu.open = false;
            mapMenu.querySelector("summary").focus();
            return;
        }
        if (selectedTrailId) {
            if (activePopup) activePopup.remove();
            activePopup = null;
            activePopupKey = null;
            clearTrailSelection();
            return;
        }
        if (!mapFrame.classList.contains("is-expanded")) return;
        setMapExpanded(false);
    });

    map.on("click", (event) => {
        if (event.originalEvent?.target?.closest?.(".maplibregl-marker")) return;
        const poiFeature = poiHitFeature(event.point);
        if (poiFeature) {
            showPopup(event, poiFeature);
            return;
        }
        const visibleLayers = [...interactiveLayerIds, ...selectionLayerIds()].filter((id) => map.getLayer(id));
        const tolerance = 12;
        const { x, y } = event.point;
        const features = visibleLayers.length ?
            map.queryRenderedFeatures(
                [[x - tolerance, y - tolerance], [x + tolerance, y + tolerance]],
                { layers: visibleLayers }
            ) : [];
        if (features.length) {
            const feature = pickClickFeature(features, event.point);
            if (feature) showPopup(event, feature);
            return;
        }
        if (activePopup) {
            activePopup.remove();
            activePopup = null;
            activePopupKey = null;
        }
        if (userPopup) userPopup.remove();
        userPopupOpen = false;
        clearTrailSelection();
    });
    map.on("mousemove", (event) => {
        if (poiHitFeature(event.point)) {
            map.getCanvas().style.cursor = "pointer";
            return;
        }
        const visibleLayers = [...interactiveLayerIds, ...selectionLayerIds()].filter((id) => map.getLayer(id));
        const features = visibleLayers.length ?
            map.queryRenderedFeatures(event.point, { layers: visibleLayers }) : [];
        map.getCanvas().style.cursor = features.length ? "pointer" : "";
    });
})();
