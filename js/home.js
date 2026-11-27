"use strict";

const weatherResult = document.getElementById("weather-result");

function mostraErrore() {
    const message = document.createElement("p");
    message.className = "weather-error";
    message.textContent = "Meteo temporaneamente non disponibile. Consulta le previsioni prima di partire.";
    weatherResult.replaceChildren(message);
}

function renderWeather(dati) {
    const passato = dati?.orari?.passato;
    const previsione = dati?.orari?.previsione;
    const corrente = Array.isArray(previsione)
        ? previsione.find((voce) => voce.ora === dati.oraCorrente) ??
            previsione.find((voce) => Number.isFinite(voce.temperatura)) ??
            previsione[0]
        : null;
    const temperatura = corrente?.temperatura;
    const recenti = Array.isArray(passato) ? passato.slice(-48) : [];
    if (!Number.isFinite(temperatura) || recenti.length !== 48 ||
        recenti.some((voce) => !Number.isFinite(voce.precipitazioni) || voce.precipitazioni < 0)) {
        throw new Error("Dati meteo recenti incompleti");
    }

    // Si considerano solo le 48 ore complete precedenti all'ora corrente.
    const rain = recenti.reduce((totale, voce) => totale + voce.precipitazioni, 0);
    // Soglie orientative: non misurano il fango né garantiscono la percorribilità.
    const ground = rain >= 20 ? "Possibile terreno molto fangoso" :
        rain >= 5 ? "Possibile terreno fangoso" : "Minore rischio di fango";
    const aggiornato = new Date(dati.scaricatoIl);
    if (!Number.isFinite(aggiornato.getTime())) throw new Error("Data di aggiornamento non valida");
    const updated = new Intl.DateTimeFormat("it-IT", {
        timeZone: "Europe/Rome", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
    }).format(aggiornato);
    const cacheNota = dati.daCache ? " · dati in cache" : "";

    const dataLine = document.createElement("div");
    dataLine.className = "weather-data";
    const temp = document.createElement("span");
    temp.className = "weather-temperature";
    temp.textContent = `${Math.round(temperatura)} °C`;
    const status = document.createElement("span");
    status.className = "weather-ground";
    status.textContent = ground;
    const details = document.createElement("p");
    details.className = "weather-update";
    details.textContent = `Pioggia nelle 48 ore complete precedenti: ${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }).format(rain)} mm. Aggiornamento: ${updated}${cacheNota}.`;
    dataLine.append(temp, status);
    weatherResult.replaceChildren(dataLine, details);
}

async function loadWeather() {
    try {
        const dati = await caricaMeteo();
        if (!dati || dati.ok === false) {
            throw new Error(dati?.errore ?? "Dati meteo non disponibili");
        }
        renderWeather(dati);
    } catch (error) {
        console.error("Impossibile caricare il meteo:", error);
        mostraErrore();
    }
}

loadWeather();
