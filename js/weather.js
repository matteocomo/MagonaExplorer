"use strict";

const weatherT = (testo, variabili) => window.MagonaI18n
    ? window.MagonaI18n.t(testo, variabili)
    : testo;

// Coordinate indicative della Macchia della Magona (Bibbona, LI).
// Sono le uniche costanti da modificare: sostituiscile con quelle definitive.
const LAT = 43.27;
const LON = 10.60;

// Open-Meteo riceve l'indirizzo IP: attende il consenso raccolto da site.js.
async function attendiConsenso() {
    if (!window.MagonaConsent) {
        await new Promise((resolve) => window.addEventListener("magona-consent-ready", resolve, { once: true }));
    }
    await window.MagonaConsent?.ready;
}

const METEO_API = "https://api.open-meteo.com/v1/forecast";
const CACHE_PREFIX = "magona-meteo-v1";
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minuti
const RICHIESTA_MIN_INTERVALLO_MS = 60 * 1000; // massimo 1 richiesta di rete al minuto
const RICHIESTA_IN_CORSO_MS = 15 * 1000; // blocco breve se una pagina viene abbandonata durante la richiesta
const RICHIESTA_BACKOFF_MS = 5 * 60 * 1000; // dopo un errore, attesa di 5 minuti
const STATO_RICHIESTA_KEY = `${CACHE_PREFIX}:stato-richiesta`;
const RICHIESTA_TIMEOUT_MS = 10000; // 10 secondi

let richiestaInCorso = null;

const CAMPI_ORARI = [
    "temperature_2m",
    "relative_humidity_2m",
    "precipitation",
    "weather_code",
    "wind_speed_10m",
    "et0_fao_evapotranspiration",
    "shortwave_radiation",
    "soil_moisture_0_to_1cm",
    "soil_moisture_1_to_3cm",
    "soil_temperature_0cm"
];

const CAMPI_GIORNALIERI = [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
    "wind_speed_10m_max"
];

// Errore "morbido": la funzione restituisce sempre un oggetto, mai un'eccezione.
function erroreMeteo(messaggio) {
    console.error("Meteo:", messaggio);
    return { ok: false, fonte: "Open-Meteo", errore: messaggio };
}

function numero(valore) {
    return typeof valore === "number" && Number.isFinite(valore) ? valore : null;
}

// Legge la cache ignorando storage assente, JSON corrotto o dati scaduti.
function leggiCache(chiave, ignoraScadenza = false) {
    try {
        const salvato = window.localStorage.getItem(chiave);
        if (!salvato) return null;
        const cache = JSON.parse(salvato);
        if (!cache || !Number.isFinite(cache.salvatoIl) ||
            !cache.risposta || typeof cache.risposta !== "object") {
            return null;
        }
        if (ignoraScadenza) return cache;
        const eta = Date.now() - cache.salvatoIl;
        if (eta < 0 || eta > CACHE_TTL_MS) return null;
        return cache;
    } catch (error) {
        console.warn("Meteo: cache non disponibile, proseguo senza.", error);
        return null;
    }
}

function scriviCache(chiave, risposta) {
    try {
        window.localStorage.setItem(chiave, JSON.stringify({
            salvatoIl: Date.now(),
            risposta
        }));
    } catch (error) {
        // Storage pieno o bloccato: i dati restano comunque utilizzabili.
        console.warn("Meteo: impossibile salvare la cache.", error);
    }
}

function cancellaCache(chiave) {
    try {
        window.localStorage.removeItem(chiave);
    } catch (error) {
        console.warn("Meteo: impossibile cancellare la cache.", error);
    }
}

// Registra l'ultimo tentativo di rete per evitare raffiche di richieste,
// anche tra più schede dello stesso browser.
function leggiStatoRichiesta() {
    try {
        const salvato = window.localStorage.getItem(STATO_RICHIESTA_KEY);
        if (!salvato) return { ultimoTentativo: 0, esito: "ok" };
        const stato = JSON.parse(salvato);
        if (!stato || !Number.isFinite(stato.ultimoTentativo)) {
            return { ultimoTentativo: 0, esito: "ok" };
        }
        return {
            ultimoTentativo: stato.ultimoTentativo,
            esito: stato.esito === "errore" ? "errore" :
                stato.esito === "in-corso" ? "in-corso" : "ok"
        };
    } catch (error) {
        return { ultimoTentativo: 0, esito: "ok" };
    }
}

function scriviStatoRichiesta(esito) {
    try {
        window.localStorage.setItem(STATO_RICHIESTA_KEY, JSON.stringify({
            ultimoTentativo: Date.now(),
            esito
        }));
    } catch (error) {
        // Storage non disponibile: la protezione resta attiva solo nella scheda corrente.
    }
}

function costruisciUrl() {
    const parametri = new URLSearchParams({
        latitude: String(LAT),
        longitude: String(LON),
        timezone: "Europe/Rome",
        past_days: "7",
        forecast_days: "3",
        hourly: CAMPI_ORARI.join(","),
        daily: CAMPI_GIORNALIERI.join(",")
    });
    return `${METEO_API}?${parametri}`;
}

async function scaricaMeteo() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), RICHIESTA_TIMEOUT_MS);
    try {
        const risposta = await fetch(costruisciUrl(), { signal: controller.signal });
        if (!risposta.ok) throw new Error(`HTTP ${risposta.status}`);
        try {
            return await risposta.json();
        } catch (error) {
            throw new Error("risposta JSON non leggibile");
        }
    } finally {
        clearTimeout(timeout);
    }
}

// Controlla che la risposta contenga tutti gli array richiesti, della stessa lunghezza.
function validaRisposta(risposta) {
    if (!risposta || typeof risposta !== "object") throw new Error("risposta vuota");

    const orari = risposta.hourly;
    if (!orari || !Array.isArray(orari.time) || orari.time.length === 0) {
        throw new Error("elenco orario mancante");
    }
    for (const campo of CAMPI_ORARI) {
        if (!Array.isArray(orari[campo]) || orari[campo].length !== orari.time.length) {
            throw new Error(`dati orari non validi per ${campo}`);
        }
    }
    if (orari.time.some((ora) => typeof ora !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(ora))) {
        throw new Error("formato degli orari non riconosciuto");
    }

    const giorni = risposta.daily;
    if (!giorni || !Array.isArray(giorni.time) || giorni.time.length === 0) {
        throw new Error("elenco giornaliero mancante");
    }
    for (const campo of CAMPI_GIORNALIERI) {
        if (!Array.isArray(giorni[campo]) || giorni[campo].length !== giorni.time.length) {
            throw new Error(`dati giornalieri non validi per ${campo}`);
        }
    }
    if (giorni.time.some((giorno) => typeof giorno !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(giorno))) {
        throw new Error("formato delle date non riconosciuto");
    }
}

// Inizio dell'ora corrente a Roma, nello stesso formato di Open-Meteo
// (es. "2026-11-24T14:00"), così il confronto fra stringhe regge anche col cambio ora.
function inizioOraCorrente() {
    const parti = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Europe/Rome",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());
    const valore = (tipo) => parti.find((parte) => parte.type === tipo)?.value ?? "";
    return `${valore("year")}-${valore("month")}-${valore("day")}T${valore("hour")}:00`;
}

function costruisciUnita(risposta) {
    const unita = risposta.hourly_units ?? {};
    return {
        temperatura: unita.temperature_2m ?? "°C",
        umiditaRelativa: unita.relative_humidity_2m ?? "%",
        precipitazioni: unita.precipitation ?? "mm",
        codiceMeteo: "codice WMO",
        vento: unita.wind_speed_10m ?? "km/h",
        evapotraspirazione: unita.et0_fao_evapotranspiration ?? "mm",
        radiazioneSolare: unita.shortwave_radiation ?? "W/m²",
        umiditaSuolo: unita.soil_moisture_0_to_1cm ?? "m³/m³",
        temperaturaSuolo: unita.soil_temperature_0cm ?? "°C"
    };
}

// Trasforma la risposta Open-Meteo in un oggetto pulito, separando passato e previsione.
function normalizzaMeteo(risposta, limite) {
    const orari = risposta.hourly;
    const passato = [];
    const previsione = [];

    orari.time.forEach((ora, indice) => {
        const voce = {
            ora,
            temperatura: numero(orari.temperature_2m[indice]),
            umiditaRelativa: numero(orari.relative_humidity_2m[indice]),
            precipitazioni: numero(orari.precipitation[indice]),
            codiceMeteo: numero(orari.weather_code[indice]),
            vento: numero(orari.wind_speed_10m[indice]),
            evapotraspirazione: numero(orari.et0_fao_evapotranspiration[indice]),
            radiazioneSolare: numero(orari.shortwave_radiation[indice]),
            umiditaSuolo0_1cm: numero(orari.soil_moisture_0_to_1cm[indice]),
            umiditaSuolo1_3cm: numero(orari.soil_moisture_1_to_3cm[indice]),
            temperaturaSuolo: numero(orari.soil_temperature_0cm[indice])
        };
        // L'ora corrente è considerata previsione; il passato sono le ore già concluse.
        (ora < limite ? passato : previsione).push(voce);
    });

    const giorni = risposta.daily;
    const giornaliero = giorni.time.map((data, indice) => ({
        data,
        codiceMeteo: numero(giorni.weather_code[indice]),
        temperaturaMax: numero(giorni.temperature_2m_max[indice]),
        temperaturaMin: numero(giorni.temperature_2m_min[indice]),
        precipitazioni: numero(giorni.precipitation_sum[indice]),
        ventoMax: numero(giorni.wind_speed_10m_max[indice])
    }));

    return {
        passato,
        previsione,
        giornaliero,
        unita: costruisciUnita(risposta)
    };
}

/**
 * Scarica (o legge dalla cache di 30 minuti) i dati meteo Open-Meteo per la Magona.
 * Restituisce sempre un oggetto: { ok: true, ... } oppure { ok: false, errore: "..." }.
 * Nessun elemento della pagina viene creato o modificato: è solo il livello dati.
 * @param {boolean} forzaAggiornamento Se true ignora la cache e richiede dati nuovi.
 */
async function caricaMeteoInterno(forzaAggiornamento = false) {
    if (!Number.isFinite(LAT) || !Number.isFinite(LON)) {
        return erroreMeteo(weatherT("Coordinate non configurate: imposta LAT e LON in js/weather.js."));
    }

    const chiaveCache = `${CACHE_PREFIX}:${LAT},${LON}`;
    const cache = forzaAggiornamento ? null : leggiCache(chiaveCache);
    let risposta = cache?.risposta ?? null;
    let daCache = Boolean(cache);
    let scaricatoIl = cache?.salvatoIl ?? null;
    let richiestaRinviata = false;

    // Una cache malformata viene scartata e si riprova con una richiesta nuova.
    if (risposta) {
        try {
            validaRisposta(risposta);
        } catch (error) {
            console.warn("Meteo: cache non valida, la ignoro.", error);
            cancellaCache(chiaveCache);
            risposta = null;
            daCache = false;
            scaricatoIl = null;
        }
    }

    if (!risposta) {
        const stato = leggiStatoRichiesta();
        const attesa = stato.esito === "errore"
            ? RICHIESTA_BACKOFF_MS
            : stato.esito === "in-corso"
                ? RICHIESTA_IN_CORSO_MS
                : RICHIESTA_MIN_INTERVALLO_MS;
        const trascorso = Date.now() - stato.ultimoTentativo;
        if (stato.ultimoTentativo > 0 && trascorso >= 0 && trascorso < attesa) {
            const cacheVecchia = leggiCache(chiaveCache) ?? leggiCache(chiaveCache, true);
            if (!cacheVecchia?.risposta) {
                const secondi = Math.max(1, Math.ceil((attesa - trascorso) / 1000));
                return erroreMeteo(stato.esito === "in-corso"
                    ? weatherT("Aggiornamento meteo in corso. Riprova tra {secondi} secondi.", { secondi })
                    : weatherT("Troppe richieste meteo ravvicinate. Riprova tra {secondi} secondi.", { secondi }));
            }
            risposta = cacheVecchia.risposta;
            daCache = true;
            scaricatoIl = cacheVecchia.salvatoIl;
            richiestaRinviata = true;
            try {
                validaRisposta(risposta);
            } catch (error) {
                return erroreMeteo(weatherT("I dati meteo in cache non sono validi. Riprova tra qualche minuto."));
            }
        } else {
            scriviStatoRichiesta("in-corso");
            try {
                risposta = await scaricaMeteo();
            } catch (error) {
                scriviStatoRichiesta("errore");
                const motivo = error?.name === "AbortError"
                    ? weatherT("richiesta scaduta")
                    : (error?.message || weatherT("errore di rete"));
                return erroreMeteo(weatherT("Impossibile scaricare i dati meteo da Open-Meteo ({motivo}). Riprova più tardi.", { motivo }));
            }

            try {
                validaRisposta(risposta);
            } catch (error) {
                scriviStatoRichiesta("errore");
                return erroreMeteo(weatherT("Open-Meteo ha restituito dati non validi ({errore}). Riprova più tardi.", {
                    errore: error.message
                }));
            }

            scriviStatoRichiesta("ok");
            scaricatoIl = Date.now();
            scriviCache(chiaveCache, risposta);
        }
    }

    const limite = inizioOraCorrente();
    const dati = normalizzaMeteo(risposta, limite);

    return {
        ok: true,
        fonte: "Open-Meteo",
        coordinate: { lat: LAT, lon: LON },
        timezone: risposta.timezone ?? "Europe/Rome",
        scaricatoIl: new Date(scaricatoIl).toISOString(),
        elaboratoIl: new Date().toISOString(),
        daCache,
        richiestaRinviata,
        oraCorrente: limite,
        unita: dati.unita,
        orari: {
            passato: dati.passato,
            previsione: dati.previsione
        },
        giornaliero: dati.giornaliero
    };
}

// Deduplica le richieste simultanee e applica il limite di rete:
// massimo una richiesta al minuto, attesa breve se una pagina viene abbandonata
// durante il caricamento e 5 minuti di pausa dopo un errore.
async function caricaMeteo(forzaAggiornamento = false) {
    await attendiConsenso();
    if (richiestaInCorso) return richiestaInCorso;
    const promessa = caricaMeteoInterno(forzaAggiornamento);
    richiestaInCorso = promessa;
    try {
        return await promessa;
    } finally {
        if (richiestaInCorso === promessa) richiestaInCorso = null;
    }
}
