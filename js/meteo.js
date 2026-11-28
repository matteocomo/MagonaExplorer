"use strict";

(() => {
    const t = (testo, variabili) => window.MagonaI18n
        ? window.MagonaI18n.t(testo, variabili)
        : testo;
    const i18n = window.MagonaI18n;
    const LOCALE = i18n ? i18n.locale : "it-IT";
    const SVG_NS = "http://www.w3.org/2000/svg";
    const CIRCONFERENZA_GAUGE = 2 * Math.PI * 52;

    function nomiGiorni(stile) {
        const formatter = new Intl.DateTimeFormat(LOCALE, { weekday: stile, timeZone: "UTC" });
        return Array.from({ length: 7 }, (_, indice) =>
            formatter.format(new Date(Date.UTC(2024, 0, 7 + indice))));
    }

    function nomiMesi() {
        const formatter = new Intl.DateTimeFormat(LOCALE, { month: "short", timeZone: "UTC" });
        return Array.from({ length: 12 }, (_, indice) =>
            formatter.format(new Date(Date.UTC(2024, indice, 15))));
    }

    const GIORNI = nomiGiorni("long");
    const GIORNI_BREVI = nomiGiorni("short");
    const MESI = nomiMesi();

    const NUMERO_0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
    const NUMERO_1 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
    const NUMERO_2 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
    const FORMATO_AGGIORNAMENTO = new Intl.DateTimeFormat(LOCALE, {
        timeZone: "Europe/Rome",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
    });

    const ICONE = {
        sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>',
        partly: '<circle cx="8" cy="8" r="3"></circle><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"></path><path d="M9 20h8a3.5 3.5 0 0 0 .3-7A5.2 5.2 0 0 0 8 12.3 3.7 3.7 0 0 0 9 20Z"></path>',
        cloud: '<path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18Z"></path>',
        fog: '<path d="M7 15h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"></path><path d="M5 19h14M7 22h10"></path>',
        drizzle: '<path d="M7 16h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 7.5 4.3 4.3 0 0 0 7 16Z"></path><path d="M8 20v1M12 20v1M16 20v1"></path>',
        rain: '<path d="M7 15h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"></path><path d="m8 19-1 3M12 19l-1 3M16 19l-1 3"></path>',
        snow: '<path d="M7 15h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"></path><path d="M8 20h.01M12 20h.01M16 20h.01M10 23h.01M14 23h.01"></path>',
        storm: '<path d="M7 15h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15Z"></path><path d="m13 17-2 4h3l-1 3 4-5h-3l1-2"></path>'
    };

    const CODICI_METEO = {
        0: { label: "Sereno", icon: "sun" },
        1: { label: "Prevalentemente sereno", icon: "sun" },
        2: { label: "Parzialmente nuvoloso", icon: "partly" },
        3: { label: "Nuvoloso", icon: "cloud" },
        45: { label: "Nebbia", icon: "fog" },
        48: { label: "Nebbia con brina", icon: "fog" },
        51: { label: "Pioviggine debole", icon: "drizzle" },
        53: { label: "Pioviggine", icon: "drizzle" },
        55: { label: "Pioviggine intensa", icon: "drizzle" },
        56: { label: "Pioviggine gelata", icon: "drizzle" },
        57: { label: "Pioviggine gelata intensa", icon: "drizzle" },
        61: { label: "Pioggia debole", icon: "rain" },
        63: { label: "Pioggia", icon: "rain" },
        65: { label: "Pioggia forte", icon: "rain" },
        66: { label: "Pioggia gelata", icon: "rain" },
        67: { label: "Pioggia gelata intensa", icon: "rain" },
        71: { label: "Neve debole", icon: "snow" },
        73: { label: "Neve", icon: "snow" },
        75: { label: "Neve forte", icon: "snow" },
        77: { label: "Granelli di neve", icon: "snow" },
        80: { label: "Rovesci deboli", icon: "rain" },
        81: { label: "Rovesci", icon: "rain" },
        82: { label: "Rovesci forti", icon: "rain" },
        85: { label: "Rovesci di neve", icon: "snow" },
        86: { label: "Rovesci di neve forti", icon: "snow" },
        95: { label: "Temporale", icon: "storm" },
        96: { label: "Temporale con grandine", icon: "storm" },
        99: { label: "Temporale forte con grandine", icon: "storm" }
    };

    const TESTI_LIVELLO = {
        "Asciutto": "Il fondo appare asciutto o quasi. Restano possibili zone umide in ombra e dopo i lavori.",
        "Leggermente umido": "Fondo leggermente umido: qualche tratto può essere scivoloso, soprattutto su foglie, radici e curve.",
        "Fangoso": "Sono probabili tratti fangosi e maggiore resistenza alla pedalata. Riduci la velocità nelle discese.",
        "Molto fangoso": "Fondo molto compromesso: fango diffuso, solchi e scarsa aderenza. Valuta percorsi alternativi.",
        "Rischio ghiaccio": "Possibile ghiaccio su radici, assi, ponti e tratti in ombra. Estrema prudenza nelle ore più fredde."
    };

    const elementi = {
        dashboard: document.getElementById("meteo-dashboard"),
        status: document.getElementById("meteo-status"),
        current: document.getElementById("meteo-current"),
        hourly: document.getElementById("meteo-hourly"),
        daily: document.getElementById("meteo-daily"),
        updated: document.getElementById("meteo-updated"),
        refresh: document.getElementById("meteo-refresh"),
        refreshLabel: document.getElementById("meteo-refresh-label")
    };

    if (!elementi.dashboard || !elementi.status || !elementi.refresh) return;
    let caricamento = false;

    function crea(tag, classe, testo) {
        const elemento = document.createElement(tag);
        if (classe) elemento.className = classe;
        if (testo !== undefined) elemento.textContent = testo;
        return elemento;
    }

    function numero(valore) {
        return typeof valore === "number" && Number.isFinite(valore) ? valore : null;
    }

    function formattaNumero(valore, formatter = NUMERO_1) {
        return numero(valore) === null ? "—" : formatter.format(valore);
    }

    function formattaTemperatura(valore) {
        const testo = formattaNumero(valore, NUMERO_0);
        return testo === "—" ? testo : `${testo} °C`;
    }

    function formattaMm(valore, formatter = NUMERO_1) {
        const testo = formattaNumero(valore, formatter);
        return testo === "—" ? testo : `${testo} mm`;
    }

    function formattaPercentuale(valore) {
        const testo = formattaNumero(valore, NUMERO_0);
        return testo === "—" ? testo : `${testo} %`;
    }

    function formattaVento(valore) {
        const testo = formattaNumero(valore, NUMERO_0);
        return testo === "—" ? testo : `${testo} km/h`;
    }

    function formattaSuolo(valore) {
        const testo = formattaNumero(valore, NUMERO_2);
        return testo === "—" ? testo : `${testo} m³/m³`;
    }

    function formattaRadiazione(valore) {
        const testo = formattaNumero(valore, NUMERO_0);
        return testo === "—" ? testo : `${testo} W/m²`;
    }

    function creaIcona(nome) {
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.7");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");
        svg.innerHTML = ICONE[nome] ?? ICONE.cloud;
        return svg;
    }

    function descrizioneMeteo(codice) {
        const numeroCodice = numero(codice);
        const base = numeroCodice === null
            ? { label: "Dato non disponibile", icon: "cloud" }
            : CODICI_METEO[Math.round(numeroCodice)] ?? { label: "Condizioni variabili", icon: "cloud" };
        return { label: t(base.label), icon: base.icon };
    }

    function classeLivello(livello) {
        switch (livello) {
            case "Asciutto": return "meteo-level-dry";
            case "Leggermente umido": return "meteo-level-damp";
            case "Fangoso": return "meteo-level-muddy";
            case "Molto fangoso": return "meteo-level-very-muddy";
            case "Rischio ghiaccio": return "meteo-level-ice";
            default: return "meteo-level-damp";
        }
    }

    function dataDaStringa(dataIso) {
        const data = new Date(`${dataIso}T12:00:00Z`);
        return Number.isNaN(data.getTime()) ? null : data;
    }

    function capitalizza(testo) {
        return testo.charAt(0).toUpperCase() + testo.slice(1);
    }

    function etichettaData(dataIso) {
        const data = dataDaStringa(dataIso);
        if (!data) return dataIso;
        return `${GIORNI_BREVI[data.getUTCDay()]} ${data.getUTCDate()} ${MESI[data.getUTCMonth()]}`;
    }

    function etichettaDataOra(iso) {
        if (typeof iso !== "string" || iso.length < 16) return iso ?? "—";
        return `${etichettaData(iso.slice(0, 10))}, ${iso.slice(11, 16)}`;
    }

    function aggiungiGiorni(dataIso, giorni) {
        const data = dataDaStringa(dataIso);
        if (!data) return dataIso;
        data.setUTCDate(data.getUTCDate() + giorni);
        return data.toISOString().slice(0, 10);
    }

    function etichettaOra(oraIso, oraCorrente, dataCorrente) {
        if (oraIso === oraCorrente) return t("Adesso");
        const ora = oraIso.slice(11, 16);
        if (oraIso.slice(0, 10) === dataCorrente) return ora;
        const data = dataDaStringa(oraIso.slice(0, 10));
        return data ? `${GIORNI_BREVI[data.getUTCDay()]} ${ora}` : ora;
    }

    function mediaSuolo(voce) {
        const umidita0_1 = numero(voce?.umiditaSuolo0_1cm);
        const umidita1_3 = numero(voce?.umiditaSuolo1_3cm);
        if (umidita0_1 === null && umidita1_3 === null) return null;
        return umidita0_1 !== null && umidita1_3 !== null ? (umidita0_1 + umidita1_3) / 2 : (umidita0_1 ?? umidita1_3);
    }

    function formattaAggiornamento(iso) {
        if (typeof iso !== "string") return "—";
        const data = new Date(iso);
        return Number.isNaN(data.getTime()) ? "—" : FORMATO_AGGIORNAMENTO.format(data);
    }

    function creaGauge(punteggio, livello, livelloFango) {
        const valore = Math.max(0, Math.min(100, Math.round(numero(punteggio) ?? 0)));
        const gauge = crea("div", `terrain-gauge ${classeLivello(livelloFango)}`);
        gauge.setAttribute("role", "img");
        gauge.setAttribute("aria-label", t("Punteggio fango {valore} su 100. Livello: {livello}.", {
            valore,
            livello: t(livello)
        }));

        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("viewBox", "0 0 120 120");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");

        const traccia = document.createElementNS(SVG_NS, "circle");
        traccia.setAttribute("cx", "60");
        traccia.setAttribute("cy", "60");
        traccia.setAttribute("r", "52");
        traccia.setAttribute("class", "gauge-track");

        const arco = document.createElementNS(SVG_NS, "circle");
        arco.setAttribute("cx", "60");
        arco.setAttribute("cy", "60");
        arco.setAttribute("r", "52");
        arco.setAttribute("class", "gauge-value");
        arco.setAttribute("stroke-dasharray", `${(valore / 100) * CIRCONFERENZA_GAUGE} ${CIRCONFERENZA_GAUGE}`);
        svg.append(traccia, arco);

        const centro = crea("div", "terrain-gauge-center");
        centro.append(
            crea("span", "gauge-number", String(valore)),
            crea("span", "gauge-caption", t("Punteggio fango"))
        );
        gauge.append(svg, centro);
        return gauge;
    }

    function creaDettaglio(etichetta, valore) {
        const dettaglio = crea("div", "terrain-detail");
        dettaglio.append(crea("dt", null, t(etichetta)), crea("dd", null, valore));
        return dettaglio;
    }


    function creaDettagli(indice) {
        const dettagli = indice.dettagli ?? {};
        const pioggia = dettagli.pioggia ?? {};
        const asciugatura = dettagli.asciugatura ?? {};
        const suolo = dettagli.suolo ?? {};
        const temperatura = dettagli.temperatura ?? {};
        const dl = crea("dl", "terrain-details-grid");
        const aggiungi = (etichetta, valore) => dl.append(creaDettaglio(etichetta, valore));

        aggiungi("Pioggia 0–24h", formattaMm(pioggia.ultime24hMm));
        aggiungi("Pioggia 24–48h", formattaMm(pioggia.tra24e48hMm));
        aggiungi("Pioggia 48–72h", formattaMm(pioggia.tra48e72hMm));
        aggiungi("Pioggia 3–7 giorni", formattaMm(pioggia.tra3e7GiorniMm));
        aggiungi("Pioggia pesata", formattaMm(pioggia.pesataMm));
        const puntiAsciugatura = numero(asciugatura.puntiSottratti);
        aggiungi(
            "Asciugatura stimata",
            puntiAsciugatura === null
                ? formattaMm(asciugatura.mm)
                : t("{mm} (−{punti} punti)", {
                    mm: formattaMm(asciugatura.mm),
                    punti: formattaNumero(puntiAsciugatura, NUMERO_1)
                })
        );
        aggiungi("Suolo 0–1 cm", formattaSuolo(suolo.umidita0_1cm));
        aggiungi("Suolo 1–3 cm", formattaSuolo(suolo.umidita1_3cm));
        const sogliaSuolo = numero(suolo.sogliaMinima);
        aggiungi(
            "Soglia suolo",
            sogliaSuolo !== null && sogliaSuolo > 0
                ? t("{valore} · {stato}", {
                    valore: formattaNumero(sogliaSuolo, NUMERO_0),
                    stato: t(suolo.sogliaApplicata ? "applicata" : "non necessaria")
                })
                : t("Nessuna")
        );
        const fonteTemperatura = temperatura.fonte === "oraria" ? "oraria" :
            temperatura.fonte === "giornaliera" ? "giornaliera" : null;
        aggiungi(
            "Minima prevista",
            temperatura.minimaPrevista === null || temperatura.minimaPrevista === undefined
                ? "—"
                : `${formattaTemperatura(temperatura.minimaPrevista)}${fonteTemperatura ? ` (${t(fonteTemperatura)})` : ""}`
        );
        if (asciugatura.ultimaPioggia) {
            aggiungi("Ultima pioggia", `${etichettaDataOra(asciugatura.ultimaPioggia.ora)} · ${formattaMm(asciugatura.ultimaPioggia.mm)}`);
            aggiungi("Ore dopo la pioggia", t("{numero} ore", {
                numero: formattaNumero(asciugatura.oreDopoPioggia, NUMERO_0)
            }));
        } else {
            aggiungi("Ultima pioggia", t("Nessuna nelle ultime 168 ore"));
        }
        aggiungi(
            "Copertura dati",
            t("{ore} ore · {senza} senza pioggia", {
                ore: formattaNumero(dettagli.oreValutate, NUMERO_0),
                senza: formattaNumero(dettagli.oreSenzaPioggia, NUMERO_0)
            })
        );

        const contenitore = crea("div");
        contenitore.append(dl);
        contenitore.append(crea(
            "p",
            "terrain-details-note",
            t("Percorso del punteggio: pioggia {pioggia} → dopo asciugatura {asciugatura} → dopo suolo {suolo}.", {
                pioggia: formattaNumero(dettagli.punteggioPioggia, NUMERO_1),
                asciugatura: formattaNumero(dettagli.punteggioDopoAsciugatura, NUMERO_1),
                suolo: formattaNumero(dettagli.punteggioDopoSuolo, NUMERO_1)
            })
        ));
        return contenitore;
    }

    function renderTerreno(indice) {
        if (!indice || typeof indice !== "object") {
            elementi.status.replaceChildren(crea("p", "meteo-loading", t("Indice del terreno non disponibile.")));
            return;
        }

        const livelloFango = indice.dettagli?.livelloFango ?? indice.livello;
        const card = crea("article", `meteo-panel terrain-card ${classeLivello(indice.livello)}`);
        card.setAttribute("aria-labelledby", "terrain-card-title");

        const testata = crea("div", "terrain-head");
        const titolo = crea("div");
        const titoloCard = crea("h3", null, t("Com’è messo il terreno"));
        titoloCard.id = "terrain-card-title";
        titolo.append(titoloCard);
        const badge = crea("span", "meteo-badge meteo-level-badge", t(indice.livello ?? "Stima"));
        testata.append(titolo, badge);

        const corpo = crea("div", "terrain-main");
        const info = crea("div");
        info.append(crea("p", "terrain-summary",
            t(TESTI_LIVELLO[indice.livello] ?? "Stima indicativa delle condizioni del fondo.")));
        const motivi = crea("ul", "terrain-reasons");
        const elencoMotivi = Array.isArray(indice.motivi) ? indice.motivi : [];
        for (const motivo of elencoMotivi) motivi.append(crea("li", null, String(motivo)));
        if (elencoMotivi.length === 0) motivi.append(crea("li", null, t("Nessun motivo disponibile.")));
        info.append(motivi);
        corpo.append(creaGauge(indice.punteggio, indice.livello, livelloFango), info);

        card.append(testata, corpo);
        if (indice.dettagli?.datiSufficienti === false) {
            card.append(crea("p", "terrain-warning", t("Copertura dati ridotta: la stima può essere meno affidabile.")));
        }

        const dettagli = crea("details", "terrain-details");
        dettagli.append(crea("summary", null, t("Dettagli del calcolo")));
        dettagli.append(creaDettagli(indice));
        card.append(dettagli);

        elementi.status.replaceChildren(card);
    }


    function creaMetrica(etichetta, valore) {
        const metrica = crea("div", "meteo-metric");
        metrica.append(crea("dt", null, t(etichetta)), crea("dd", null, valore));
        return metrica;
    }

    function renderCorrente(dati) {
        const orari = dati.orari ?? {};
        const previsione = Array.isArray(orari.previsione) ? orari.previsione : [];
        const passato = Array.isArray(orari.passato) ? orari.passato : [];
        const corrente = previsione[0] ?? passato[passato.length - 1];
        if (!corrente) {
            elementi.current.replaceChildren(
                crea("div", "meteo-current-card meteo-loading-card", t("Dati orari non disponibili."))
            );
            return;
        }

        const descrizione = descrizioneMeteo(corrente.codiceMeteo);
        const card = crea("article", "meteo-current-card");
        card.setAttribute("aria-label", t("Condizioni attuali: {descrizione}, {temperatura}", {
            descrizione: descrizione.label,
            temperatura: formattaTemperatura(corrente.temperatura)
        }));

        const testata = crea("div", "meteo-current-head");
        const icona = crea("div", "meteo-current-icon");
        icona.append(creaIcona(descrizione.icon));
        const temperatura = crea("div");
        temperatura.append(
            crea("div", "meteo-current-temp", formattaTemperatura(corrente.temperatura)),
            crea("div", "meteo-current-desc", descrizione.label),
            crea("div", "meteo-current-time",
                corrente.ora === dati.oraCorrente
                    ? t("Adesso · {data}", { data: etichettaDataOra(corrente.ora) })
                    : etichettaDataOra(corrente.ora))
        );
        testata.append(icona, temperatura);

        const metriche = crea("dl", "meteo-metrics");
        metriche.append(
            creaMetrica("Pioggia", formattaMm(corrente.precipitazioni)),
            creaMetrica("Umidità", formattaPercentuale(corrente.umiditaRelativa)),
            creaMetrica("Vento", formattaVento(corrente.vento)),
            creaMetrica("Suolo 0–3 cm", formattaSuolo(mediaSuolo(corrente))),
            creaMetrica("Temp. suolo", formattaTemperatura(corrente.temperaturaSuolo)),
            creaMetrica("Radiazione", formattaRadiazione(corrente.radiazioneSolare))
        );

        card.append(testata, metriche);
        card.append(crea(
            "p",
            "meteo-current-note",
            t("Dati aggiornati {data}{cache}.", {
                data: formattaAggiornamento(dati.scaricatoIl),
                cache: notaCache(dati)
            })
        ));
        elementi.current.replaceChildren(card);
    }


    function renderOrarie(dati) {
        const previsione = Array.isArray(dati.orari?.previsione) ? dati.orari.previsione : [];
        const ore = previsione.slice(0, 24);
        if (ore.length === 0) {
            elementi.hourly.replaceChildren(crea("p", "meteo-loading", t("Previsioni orarie non disponibili.")));
            return;
        }

        const dataCorrente = (dati.oraCorrente ?? ore[0]?.ora ?? "").slice(0, 10);
        const massimaPioggia = Math.max(0, ...ore.map((voce) => numero(voce?.precipitazioni) ?? 0));
        const frammento = document.createDocumentFragment();

        for (const voce of ore) {
            const descrizione = descrizioneMeteo(voce?.codiceMeteo);
            const pioggia = numero(voce?.precipitazioni);
            const card = crea("article", `meteo-hour${voce?.ora === dati.oraCorrente ? " is-now" : ""}`);
            const tempo = crea("time", null, etichettaOra(voce?.ora ?? "", dati.oraCorrente, dataCorrente));
            if (typeof voce?.ora === "string") tempo.setAttribute("datetime", voce.ora);
            card.append(tempo);

            const icona = crea("div", "meteo-hour-icon");
            icona.append(creaIcona(descrizione.icon));
            card.append(icona, crea("div", "meteo-hour-temp", formattaTemperatura(voce?.temperatura)));
            card.append(crea("div", "meteo-hour-rain", formattaMm(pioggia)));

            const barra = crea("div", "meteo-rain-bar");
            barra.setAttribute("aria-hidden", "true");
            const pieno = crea("span");
            pieno.style.width = `${massimaPioggia > 0 ? ((pioggia ?? 0) / massimaPioggia) * 100 : 0}%`;
            barra.append(pieno);
            card.append(barra, crea("div", "meteo-hour-wind",
                t("Vento {vento}", { vento: formattaVento(voce?.vento) })));

            card.setAttribute("aria-label",
                t("{ora}: {descrizione}, {temperatura}, pioggia {pioggia}, vento {vento}", {
                    ora: tempo.textContent,
                    descrizione: descrizione.label,
                    temperatura: formattaTemperatura(voce?.temperatura),
                    pioggia: formattaMm(pioggia),
                    vento: formattaVento(voce?.vento)
                })
            );
            frammento.append(card);
        }

        elementi.hourly.setAttribute("tabindex", "0");
        elementi.hourly.setAttribute("aria-label",
            t("Previsioni orarie delle prossime 24 ore; scorri orizzontalmente per vederle tutte."));
        elementi.hourly.replaceChildren(frammento);
    }


    function renderGiornaliero(dati) {
        const giornaliero = Array.isArray(dati.giornaliero) ? dati.giornaliero : [];
        const oggi = (dati.oraCorrente ?? giornaliero[0]?.data ?? "").slice(0, 10);
        const giorni = giornaliero
            .filter((giorno) => giorno && typeof giorno.data === "string" && giorno.data >= oggi)
            .slice(0, 4);
        if (giorni.length === 0) {
            elementi.daily.replaceChildren(crea("p", "meteo-loading", t("Previsioni giornaliere non disponibili.")));
            return;
        }

        const domani = aggiungiGiorni(oggi, 1);
        const frammento = document.createDocumentFragment();

        for (const giorno of giorni) {
            const data = dataDaStringa(giorno.data);
            const titolo = giorno.data === oggi
                ? t("Oggi")
                : giorno.data === domani
                    ? t("Domani")
                    : data ? capitalizza(GIORNI[data.getUTCDay()]) : giorno.data;
            const descrizione = descrizioneMeteo(giorno.codiceMeteo);

            const card = crea("article", "meteo-day");
            card.setAttribute(
                "aria-label",
                t("{titolo}, {data}: {descrizione}, massima {massima}, minima {minima}, pioggia {pioggia}", {
                    titolo,
                    data: etichettaData(giorno.data),
                    descrizione: descrizione.label,
                    massima: formattaTemperatura(giorno.temperaturaMax),
                    minima: formattaTemperatura(giorno.temperaturaMin),
                    pioggia: formattaMm(giorno.precipitazioni)
                })
            );

            const testata = crea("div", "meteo-day-head");
            const titoloWrap = crea("div");
            titoloWrap.append(
                crea("h3", null, titolo),
                crea("span", "meteo-day-date", etichettaData(giorno.data))
            );
            const icona = crea("div", "meteo-day-icon");
            icona.append(creaIcona(descrizione.icon));
            testata.append(titoloWrap, icona);

            const temperature = crea("div", "meteo-day-temps");
            temperature.append(
                crea("span", "meteo-day-max", formattaTemperatura(giorno.temperaturaMax)),
                crea("span", "meteo-day-min", formattaTemperatura(giorno.temperaturaMin))
            );

            const metriche = crea("div", "meteo-day-metrics");
            for (const [etichetta, valore] of [
                ["Pioggia", formattaMm(giorno.precipitazioni)],
                ["Vento max", formattaVento(giorno.ventoMax)]
            ]) {
                const riga = crea("span");
                riga.append(crea("span", null, t(etichetta)), crea("strong", null, valore));
                metriche.append(riga);
            }

            card.append(testata, temperature, crea("p", "meteo-day-desc", descrizione.label), metriche);
            frammento.append(card);
        }

        elementi.daily.replaceChildren(frammento);
    }


    function notaCache(dati) {
        if (!dati.daCache) return "";
        return dati.richiestaRinviata
            ? t(" · dati in cache (aggiornamento rinviato)")
            : t(" · dati in cache");
    }

    function renderAggiornamento(dati) {
        elementi.updated.textContent = t("Aggiornato {data}{cache}.", {
            data: formattaAggiornamento(dati.scaricatoIl),
            cache: notaCache(dati)
        });
    }

    function renderErrore(messaggio) {
        elementi.dashboard.classList.add("has-error");
        elementi.dashboard.setAttribute("aria-busy", "false");
        elementi.updated.textContent = t("Dati meteo non disponibili.");

        const card = crea("article", "meteo-error-card");
        card.setAttribute("role", "alert");
        card.append(
            crea("h3", null, t("Meteo non disponibile")),
            crea("p", null, messaggio || t("Impossibile caricare i dati meteo.")),
            crea("p", "meteo-error-detail", t("Controlla la connessione e riprova. I dati arrivano da Open-Meteo."))
        );
        const retry = crea("button", "btn", t("Riprova"));
        retry.type = "button";
        retry.addEventListener("click", () => aggiorna(true));
        card.append(retry);

        elementi.status.replaceChildren(card);
        elementi.current.replaceChildren();
        elementi.hourly.replaceChildren(crea("p", "meteo-loading", t("Previsioni orarie non disponibili.")));
        elementi.daily.replaceChildren(crea("p", "meteo-loading", t("Previsioni giornaliere non disponibili.")));
    }

    function setCaricamento(attivo) {
        elementi.refresh.disabled = attivo;
        elementi.refresh.classList.toggle("is-loading", attivo);
        if (elementi.refreshLabel) elementi.refreshLabel.textContent = attivo ? t("Aggiorno…") : t("Aggiorna");
        elementi.dashboard.setAttribute("aria-busy", String(attivo));
    }

    async function aggiorna(forza = false) {
        if (caricamento) return;
        caricamento = true;
        setCaricamento(true);

        try {
            const dati = await caricaMeteo(forza);
            if (!dati || dati.ok === false) {
                renderErrore(dati?.errore ?? t("Impossibile caricare i dati meteo."));
                return;
            }

            const indice = calcolaIndiceTerreno(dati);
            elementi.dashboard.classList.remove("has-error");
            renderAggiornamento(dati);
            renderTerreno(indice);
            renderCorrente(dati);
            renderOrarie(dati);
            renderGiornaliero(dati);
        } catch (error) {
            renderErrore(t("Errore imprevisto durante il caricamento: {errore}.", {
                errore: error?.message ?? t("errore sconosciuto")
            }));
        } finally {
            caricamento = false;
            setCaricamento(false);
        }
    }

    elementi.refresh.addEventListener("click", () => aggiorna(true));

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => aggiorna(false), { once: true });
    } else {
        aggiorna(false);
    }
})();


