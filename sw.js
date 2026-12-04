"use strict";

// Cache dei servizi cartografici per la modalità “Mappa offline”.
// Il service worker conserva solo risorse della mappa e i file necessari alla
// pagina; non intercetta né memorizza la ricerca luoghi o i dati meteo.

const CACHE_VERSION = "magona-map-v2"; // Deve coincidere con mapCacheName in js/map-engine.js.
const CACHE_PREFIX = "magona-map-";
const OFFLINE_MARKER = "__magona_map_offline__";
const APP_SHELL = [
    "./mappa.html",
    "./luoghi.html",
    "./servizi.html",
    "./css/home.css",
    "./css/mappa.css",
    "./js/site.js",
    "./js/i18n.js",
    "./js/luoghi.js",
    "./js/servizi.js",
    "./js/map-engine.js",
    "./i18n/en.js",
    "./data/poi.geojson",
    "./data/segnale.geojson",
    "./data/trails/index.json"
];
const MAP_HOSTS = new Set([
    "tiles.openfreemap.org",
    "server.arcgisonline.com",
    "s3.amazonaws.com",
    "unpkg.com"
]);
const OFFLINE_MARKER_URL = new URL(OFFLINE_MARKER, self.registration.scope).href;
const MAP_PAGE_URL = new URL("mappa.html", self.registration.scope).href;
let offlineMode = false;

function isMapRequest(url) {
    if (!MAP_HOSTS.has(url.hostname)) return false;
    if (url.hostname === "s3.amazonaws.com") return url.pathname.startsWith("/elevation-tiles-prod/");
    if (url.hostname === "unpkg.com") return url.pathname.startsWith("/maplibre-gl@");
    return true;
}

function isAppAsset(url) {
    if (url.origin !== self.location.origin) return false;
    if (url.pathname.endsWith("/mappa.html")) return true;
    return /\/css\/|\/js\/|\/i18n\/|\/data\//.test(url.pathname);
}

async function offlineModeEnabled(cache) {
    if (offlineMode) return true;
    const marker = await cache.match(OFFLINE_MARKER_URL);
    offlineMode = Boolean(marker);
    return offlineMode;
}

async function handleMapRequest(request) {
    const cache = await caches.open(CACHE_VERSION);
    if (!(await offlineModeEnabled(cache))) return fetch(request);

    const cached = await cache.match(request);
    if (cached) return cached;
    try {
        const response = await fetch(request);
        if (response.ok || response.type === "opaque") {
            cache.put(request, response.clone()).catch(() => {});
        }
        return response;
    } catch (error) {
        return cached || Response.error();
    }
}

async function handleNavigation(request) {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request, { ignoreSearch: true }) ||
        await cache.match(MAP_PAGE_URL, { ignoreSearch: true });
    const network = fetch(request).then((response) => {
        if (response.ok) cache.put(request, response.clone()).catch(() => {});
        return response;
    }).catch(() => null);

    if (!cached) return (await network) || Response.error();

    // Se la rete è lenta o assente, la pagina salvata è disponibile subito.
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 2500));
    return (await Promise.race([network, timeout])) || cached;
}

async function handleAsset(request) {
    const cache = await caches.open(CACHE_VERSION);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone()).catch(() => {});
        return response;
    } catch (error) {
        const cached = await cache.match(request, { ignoreSearch: true });
        return cached || Response.error();
    }
}

self.addEventListener("install", (event) => {
    event.waitUntil((async () => {
        await precacheAppShell();
        await self.skipWaiting();
    })());
});

async function precacheAppShell() {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.allSettled(APP_SHELL.map(async (percorso) => {
        const url = new URL(percorso, self.registration.scope).href;
        try {
            const response = await fetch(url, { cache: "reload" });
            if (response.ok) await cache.put(url, response);
        } catch (error) {
            // Una risorsa mancante non deve bloccare l'attivazione del worker.
        }
    }));
}

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const nomi = await caches.keys();
        await Promise.all(
            nomi
                .filter((nome) => nome.startsWith(CACHE_PREFIX) && nome !== CACHE_VERSION)
                .map((nome) => caches.delete(nome))
        );
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin === self.location.origin && url.pathname.endsWith("/sw.js")) return;

    if (isMapRequest(url)) {
        event.respondWith(handleMapRequest(request));
        return;
    }
    if (url.origin !== self.location.origin) return;

    if (request.mode === "navigate") {
        if (url.pathname.endsWith("/mappa.html")) event.respondWith(handleNavigation(request));
        return;
    }
    if (isAppAsset(url)) event.respondWith(handleAsset(request));
});

self.addEventListener("message", (event) => {
    const dati = event.data;
    if (!dati || typeof dati !== "object") return;
    if (dati.type === "MAGONA_MAP_CACHE") {
        event.waitUntil(cacheMapResources(dati.urls, event.source));
    } else if (dati.type === "MAGONA_MAP_DISABLE") {
        event.waitUntil(disableOfflineCache());
    }
});

function inviaMessaggio(destinatario, messaggio) {
    try {
        destinatario?.postMessage(messaggio);
    } catch (error) {
        // La pagina potrebbe essere già stata chiusa.
    }
}

async function cacheMapResources(urls, destinatario) {
    const cache = await caches.open(CACHE_VERSION);
    await cache.put(OFFLINE_MARKER_URL, new Response("1"));
    offlineMode = true;

    const elenco = [...new Set(
        (Array.isArray(urls) ? urls : []).filter((url) => typeof url === "string" && /^https?:/i.test(url))
    )];
    const totale = elenco.length;
    if (!totale) {
        await cache.delete(OFFLINE_MARKER_URL);
        offlineMode = false;
        inviaMessaggio(destinatario, {
            type: "MAGONA_MAP_CACHE_DONE", total: 0, saved: 0, failed: 0, cached: 0
        });
        return;
    }

    const coda = elenco.slice();
    let fatte = 0;
    let salvate = 0;
    let fallite = 0;
    let ultimoAvviso = 0;

    const operaie = Array.from({ length: Math.min(6, totale) }, async () => {
        while (coda.length) {
            const url = coda.shift();
            try {
                if (await cache.match(url)) {
                    salvate += 1;
                } else {
                    const response = await fetch(url, {
                        mode: "cors",
                        credentials: "omit",
                        cache: "no-store"
                    });
                    if (response.ok || response.type === "opaque") {
                        await cache.put(url, response.clone());
                        salvate += 1;
                    } else {
                        fallite += 1;
                    }
                }
            } catch (error) {
                fallite += 1;
            }
            fatte += 1;
            if (fatte === totale || fatte - ultimoAvviso >= 8) {
                ultimoAvviso = fatte;
                inviaMessaggio(destinatario, {
                    type: "MAGONA_MAP_CACHE_PROGRESS",
                    done: fatte,
                    total: totale,
                    saved: salvate,
                    failed: fallite
                });
            }
        }
    });
    await Promise.all(operaie);

    const cached = (await cache.keys()).length;
    if (salvate === 0) {
        await cache.delete(OFFLINE_MARKER_URL);
        offlineMode = false;
    }
    inviaMessaggio(destinatario, {
        type: "MAGONA_MAP_CACHE_DONE",
        total: totale,
        saved: salvate,
        failed: fallite,
        cached
    });
}

async function disableOfflineCache() {
    offlineMode = false;
    try {
        await caches.delete(CACHE_VERSION);
    } catch (error) {
        // La cache può essere già stata rimossa dalla pagina.
    }
}
