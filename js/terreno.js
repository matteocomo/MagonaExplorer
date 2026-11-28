"use strict";

const i18nTerreno = typeof window !== "undefined" ? window.MagonaI18n : null;
const terrainT = (testo, variabili) => i18nTerreno ? i18nTerreno.t(testo, variabili) : testo;

/*
 * Indice del terreno per la Macchia della Magona (mountain bike).
 * Funzione pura: non usa DOM, fetch, localStorage o Date.now().
 *
 * Uso:
 *   const meteo = await caricaMeteo();          // js/weather.js
 *   const terreno = calcolaIndiceTerreno(meteo);
 *
 * Tutti i pesi, le soglie e i fattori sono in CONFIG: modifica qui la calibrazione.
 */
const CONFIG = {
    // Finestre di pioggia e pesi: la pioggia recente conta molto più di quella vecchia.
    rain: {
        last24hHours: 24,
        last48hHours: 48,
        last72hHours: 72,
        last7DaysHours: 168,
        weights: {
            last24h: 1,
            from24To48h: 0.6,
            from48To72h: 0.35,
            from3To7Days: 0.15
        },
        // Saturazione esponenziale: 12 mm equivalenti danno circa 63/100,
        // 24 mm circa 86/100. Evita che 5 mm e 50 mm valgano entrambi 100.
        saturationMm: 12,
        // Un'ora oltre 5 mm/h vale 1,5 volte: la stessa acqua concentrata
        // scorre e compatta di più di quella distribuita in più ore.
        heavyThresholdMmPerHour: 5,
        heavyMultiplier: 1.5
    },
    // Asciugatura dopo l'ultima pioggia. I contributi extra sono in mm/h.
    drying: {
        forestFactor: 0.5,                 // il bosco asciuga circa metà di un prato aperto
        et0Multiplier: 1,                  // l'ET0 è già in mm, la uso come base
        radiationMmPerHourAtReference: 0.3, // evaporazione diretta del suolo con molto sole
        windMmPerHourAtReference: 0.15,     // contributo del vento
        humidityMmPerHourAtDryAir: 0.15,    // contributo dell'aria secca
        radiationReferenceWm2: 800,         // radiazione che vale 1 nel contributo extra
        windReferenceKmh: 20,               // vento che vale 1
        minRainMm: 0.2,                     // sotto questa soglia l'ora non è "pioggia"
        maxHoursAfterRain: 168,             // non guardo oltre 7 giorni
        maxMm: 20,                          // tetto all'asciugatura stimata
        pointsPerMm: 3,                     // punti tolti per ogni mm di asciugatura
        maxPoints: 60,                      // tetto ai punti tolti
        lowSunWm2: 100                      // sotto questa media il sole è "poco"
    },
    // Controllo incrociato con l'umidità volumetrica del suolo (m³/m³).
    // 0,35 è già umido per un suolo boschivo; 0,42 è vicino alla saturazione.
    soil: {
        highThreshold: 0.35,
        veryHighThreshold: 0.42,
        highMinimumScore: 45,
        veryHighMinimumScore: 65,
        lookbackHours: 6                    // cerco l'ultimo dato disponibile nelle ultime 6 ore
    },
    // Rischio ghiaccio sulla minima prevista.
    // 2 °C è un margine prudenziale: il ghiaccio può formarsi anche su radici e assi.
    ice: {
        thresholdC: 2,
        forecastHours: 48,                  // guardo le prossime 48 ore
        fallbackForecastDays: 1             // se manca l'orario: oggi + domani
    },
    // Soglie dei livelli (punteggio 0-100).
    levels: {
        dryMax: 24,
        slightlyWetMax: 49,
        muddyMax: 74
    },
    reasons: {
        max: 3,
        minHoursForSunMention: 3            // sotto queste ore dopo la pioggia non parlo di sole
    },
    // Soglie per dire se la stima ha una copertura dati sufficiente.
    dataQuality: {
        minimumHoursForEstimate: 24,
        maximumMissingHoursForEstimate: 6
    }
};

// --- Piccoli aiuti puri -----------------------------------------------------

function valoreNumerico(valore) {
    return typeof valore === "number" && Number.isFinite(valore) ? valore : null;
}

function limita(valore, minimo, massimo) {
    return Math.min(massimo, Math.max(minimo, valore));
}

function arrotonda(valore, decimali = 1) {
    if (!Number.isFinite(valore)) return null;
    const fattore = 10 ** decimali;
    return Math.round(valore * fattore) / fattore;
}

// Numeri nel formato della lingua attiva, senza zeri finali inutili.
function formattaNumero(valore, decimali = 1) {
    if (!Number.isFinite(valore)) return "0";
    if (i18nTerreno) {
        return i18nTerreno.number(valore, { maximumFractionDigits: decimali });
    }
    const testo = valore.toFixed(decimali).replace(".", ",");
    return testo.includes(",") ? testo.replace(/0+$/, "").replace(/,$/, "") : testo;
}

// Accordo singolare/plurale per i motivi: 1 ora, 2 ore.
function oreTesto(quantita) {
    const numero = formattaNumero(quantita, 0);
    return quantita === 1
        ? terrainT("{numero} ora", { numero })
        : terrainT("{numero} ore", { numero });
}

// Le ore Open-Meteo sono locali senza fuso. Le tratto come UTC solo per
// calcolare differenze e finestre: così il risultato non dipende dal fuso del browser.
function timestampOra(ora) {
    if (typeof ora !== "string") return null;
    let iso = ora;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(ora)) iso = `${ora}:00Z`;
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(ora)) iso = `${ora}Z`;
    const timestamp = Date.parse(iso);
    return Number.isFinite(timestamp) ? timestamp : null;
}

function oraPiuOre(ora, ore) {
    const timestamp = timestampOra(ora);
    if (timestamp === null) return null;
    return new Date(timestamp + ore * 3600000).toISOString().slice(0, 16);
}

function leggiOrari(dati) {
    const orari = dati?.orari ?? {};
    return {
        passato: Array.isArray(orari.passato) ? orari.passato : [],
        previsione: Array.isArray(orari.previsione) ? orari.previsione : [],
        giornaliero: Array.isArray(dati?.giornaliero) ? dati.giornaliero : []
    };
}

// Usa l'ora corrente dell'oggetto meteo; se manca, ricava un riferimento dagli array.
function trovaRiferimento(dati, passato, previsione) {
    for (const candidato of [dati?.oraCorrente, previsione[0]?.ora]) {
        if (timestampOra(candidato) !== null) return candidato;
    }
    let ultima = null;
    for (const voce of passato) {
        if (timestampOra(voce?.ora) !== null && (ultima === null || voce.ora > ultima)) {
            ultima = voce.ora;
        }
    }
    return ultima === null ? null : oraPiuOre(ultima, 1);
}

// --- Pioggia pesata e intensità --------------------------------------------

function analizzaPioggia(passato, riferimentoTs) {
    const bucket = {
        last24h: { raw: 0, weighted: 0 },
        from24To48h: { raw: 0, weighted: 0 },
        from48To72h: { raw: 0, weighted: 0 },
        from3To7Days: { raw: 0, weighted: 0 }
    };
    let pesataMm = 0;
    let oreOltreSoglia = 0;
    let oreOltreSoglia48h = 0;
    let massimoOrarioMm = 0;
    let massimoOrario48hMm = 0;
    let ultimaPioggia = null;
    let oreValutate = 0;
    let oreSenzaPioggia = 0;
    let oreFuoriFinestra = 0;

    for (const voce of passato) {
        const ts = timestampOra(voce?.ora);
        if (ts === null) continue;
        const oreFa = (riferimentoTs - ts) / 3600000;
        if (oreFa < 0) continue;
        if (oreFa > CONFIG.rain.last7DaysHours) {
            oreFuoriFinestra += 1;
            continue;
        }
        oreValutate += 1;

        const mm = valoreNumerico(voce?.precipitazioni);
        if (mm === null) {
            // Buco nei dati: non invento pioggia, ma segnalo la copertura parziale.
            oreSenzaPioggia += 1;
            continue;
        }
        const pioggia = Math.max(0, mm);

        let finestra;
        if (oreFa <= CONFIG.rain.last24hHours) finestra = "last24h";
        else if (oreFa <= CONFIG.rain.last48hHours) finestra = "from24To48h";
        else if (oreFa <= CONFIG.rain.last72hHours) finestra = "from48To72h";
        else finestra = "from3To7Days";

        let contributo = pioggia * CONFIG.rain.weights[finestra];
        if (pioggia > CONFIG.rain.heavyThresholdMmPerHour) {
            contributo *= CONFIG.rain.heavyMultiplier;
            oreOltreSoglia += 1;
            massimoOrarioMm = Math.max(massimoOrarioMm, pioggia);
            if (oreFa <= CONFIG.rain.last48hHours) {
                oreOltreSoglia48h += 1;
                massimoOrario48hMm = Math.max(massimoOrario48hMm, pioggia);
            }
        }
        bucket[finestra].raw += pioggia;
        bucket[finestra].weighted += contributo;
        pesataMm += contributo;

        if (pioggia >= CONFIG.drying.minRainMm &&
            (ultimaPioggia === null || ts > ultimaPioggia.ts)) {
            ultimaPioggia = { ts, ora: voce.ora, mm: pioggia, oreFa };
        }
    }

    return {
        ultime24hMm: bucket.last24h.raw,
        tra24e48hMm: bucket.from24To48h.raw,
        tra48e72hMm: bucket.from48To72h.raw,
        tra3e7GiorniMm: bucket.from3To7Days.raw,
        ultime48hMm: bucket.last24h.raw + bucket.from24To48h.raw,
        ultime72hMm: bucket.last24h.raw + bucket.from24To48h.raw + bucket.from48To72h.raw,
        pesataMm,
        punteggioPioggia: 100 * (1 - Math.exp(-pesataMm / CONFIG.rain.saturationMm)),
        oreOltreSoglia,
        oreOltreSoglia48h,
        massimoOrarioMm,
        massimoOrario48hMm,
        ultimaPioggia,
        oreValutate,
        oreSenzaPioggia,
        oreFuoriFinestra
    };
}

// --- Asciugatura -----------------------------------------------------------

function analizzaAsciugatura(passato, riferimentoTs, ultimaPioggia) {
    if (!ultimaPioggia) {
        return {
            mm: 0,
            puntiSottratti: 0,
            oreDopoPioggia: 0,
            oreConDati: 0,
            oreSenzaDati: 0,
            et0TotaleMm: null,
            radiazioneMediaWm2: null,
            ventoMedioKmh: null,
            umiditaMediaPercent: null
        };
    }

    let sommaMm = 0;
    let oreDopoPioggia = 0;
    let oreConDati = 0;
    let oreSenzaDati = 0;
    let et0Totale = 0;
    let et0Conteggio = 0;
    let radiazioneTotale = 0;
    let radiazioneConteggio = 0;
    let ventoTotale = 0;
    let ventoConteggio = 0;
    let umiditaTotale = 0;
    let umiditaConteggio = 0;

    for (const voce of passato) {
        const ts = timestampOra(voce?.ora);
        if (ts === null || ts <= ultimaPioggia.ts || ts > riferimentoTs) continue;
        const oreFa = (riferimentoTs - ts) / 3600000;
        if (oreFa > CONFIG.drying.maxHoursAfterRain) continue;
        oreDopoPioggia += 1;

        const et0 = valoreNumerico(voce?.evapotraspirazione);
        const radiazione = valoreNumerico(voce?.radiazioneSolare);
        const vento = valoreNumerico(voce?.vento);
        const umidita = valoreNumerico(voce?.umiditaRelativa);
        if (et0 !== null) { et0Totale += et0; et0Conteggio += 1; }
        if (radiazione !== null) { radiazioneTotale += radiazione; radiazioneConteggio += 1; }
        if (vento !== null) { ventoTotale += vento; ventoConteggio += 1; }
        if (umidita !== null) { umiditaTotale += umidita; umiditaConteggio += 1; }

        if (et0 === null && radiazione === null && vento === null && umidita === null) {
            oreSenzaDati += 1;
            continue;
        }
        oreConDati += 1;

        // L'ET0 (FAO, prato aperto) è la base fisica dell'asciugatura.
        // Radiazione, vento e aria secca sono contributi correttivi per l'evaporazione
        // diretta del suolo; se un dato manca, il suo contributo vale 0.
        const et0Mm = et0 === null ? 0 : Math.max(0, et0) * CONFIG.drying.et0Multiplier;
        const radiazioneMm = radiazione === null ? 0 :
            limita(radiazione, 0, CONFIG.drying.radiationReferenceWm2) /
            CONFIG.drying.radiationReferenceWm2 * CONFIG.drying.radiationMmPerHourAtReference;
        const ventoMm = vento === null ? 0 :
            limita(vento, 0, CONFIG.drying.windReferenceKmh) /
            CONFIG.drying.windReferenceKmh * CONFIG.drying.windMmPerHourAtReference;
        const umiditaMm = umidita === null ? 0 :
            limita((100 - umidita) / 100, 0, 1) * CONFIG.drying.humidityMmPerHourAtDryAir;

        // Il bosco trattiene umidità: applico il fattore di riduzione forestale.
        sommaMm += (et0Mm + radiazioneMm + ventoMm + umiditaMm) * CONFIG.drying.forestFactor;
    }

    const mm = Math.min(sommaMm, CONFIG.drying.maxMm);
    return {
        mm,
        // Ogni mm di asciugatura toglie punti al fango, con un tetto:
        // è una relazione lineare semplice da ricalibrare.
        puntiSottratti: Math.min(mm * CONFIG.drying.pointsPerMm, CONFIG.drying.maxPoints),
        oreDopoPioggia,
        oreConDati,
        oreSenzaDati,
        et0TotaleMm: et0Conteggio > 0 ? et0Totale : null,
        radiazioneMediaWm2: radiazioneConteggio > 0 ? radiazioneTotale / radiazioneConteggio : null,
        ventoMedioKmh: ventoConteggio > 0 ? ventoTotale / ventoConteggio : null,
        umiditaMediaPercent: umiditaConteggio > 0 ? umiditaTotale / umiditaConteggio : null
    };
}

// --- Umidità del suolo -----------------------------------------------------

function analizzaSuolo(passato, riferimentoTs) {
    let ultima = null;

    for (const voce of passato) {
        const ts = timestampOra(voce?.ora);
        if (ts === null || ts > riferimentoTs) continue;
        if ((riferimentoTs - ts) / 3600000 > CONFIG.soil.lookbackHours) continue;

        const umidita0_1 = valoreNumerico(voce?.umiditaSuolo0_1cm);
        const umidita1_3 = valoreNumerico(voce?.umiditaSuolo1_3cm);
        if (umidita0_1 === null && umidita1_3 === null) continue;
        if (ultima === null || ts > ultima.ts) {
            const media = umidita0_1 !== null && umidita1_3 !== null
                ? (umidita0_1 + umidita1_3) / 2
                : (umidita0_1 ?? umidita1_3);
            ultima = {
                ts,
                ora: voce.ora,
                umidita0_1cm: umidita0_1,
                umidita1_3cm: umidita1_3,
                media: limita(media, 0, 1)
            };
        }
    }

    if (!ultima) {
        return {
            umidita0_1cm: null,
            umidita1_3cm: null,
            media: null,
            ora: null,
            sogliaMinima: null,
            sogliaApplicata: false
        };
    }

    // Se il suolo è già molto umido, il fango non può "sparire" solo perché
    // la pioggia recente è scarsa: impongo un pavimento al punteggio.
    let sogliaMinima = 0;
    if (ultima.media >= CONFIG.soil.veryHighThreshold) {
        sogliaMinima = CONFIG.soil.veryHighMinimumScore;
    } else if (ultima.media >= CONFIG.soil.highThreshold) {
        sogliaMinima = CONFIG.soil.highMinimumScore;
    }

    return { ...ultima, sogliaMinima, sogliaApplicata: false };
}

// --- Rischio ghiaccio ------------------------------------------------------

function analizzaGhiaccio(previsione, giornaliero, riferimentoTs) {
    let minima = null;
    let fonte = null;
    const limiteOrario = riferimentoTs + CONFIG.ice.forecastHours * 3600000;

    for (const voce of previsione) {
        const ts = timestampOra(voce?.ora);
        if (ts === null || ts < riferimentoTs || ts > limiteOrario) continue;
        const temperatura = valoreNumerico(voce?.temperatura);
        if (temperatura === null) continue;
        if (minima === null || temperatura < minima) {
            minima = temperatura;
            fonte = "oraria";
        }
    }

    // Se le ore di previsione non bastano, ripiego sulle minime giornaliere.
    if (minima === null) {
        const dataRiferimento = new Date(riferimentoTs).toISOString().slice(0, 10);
        const dataLimite = new Date(riferimentoTs + CONFIG.ice.fallbackForecastDays * 86400000)
            .toISOString().slice(0, 10);
        for (const giorno of giornaliero) {
            if (typeof giorno?.data !== "string" ||
                giorno.data < dataRiferimento || giorno.data > dataLimite) continue;
            const temperatura = valoreNumerico(giorno?.temperaturaMin);
            if (temperatura === null) continue;
            if (minima === null || temperatura < minima) {
                minima = temperatura;
                fonte = "giornaliera";
            }
        }
    }

    return {
        minima,
        fonte,
        soglia: CONFIG.ice.thresholdC,
        rischio: minima !== null && minima < CONFIG.ice.thresholdC
    };
}

function livelloDaPunteggio(punteggio) {
    if (punteggio <= CONFIG.levels.dryMax) return "Asciutto";
    if (punteggio <= CONFIG.levels.slightlyWetMax) return "Leggermente umido";
    if (punteggio <= CONFIG.levels.muddyMax) return "Fangoso";
    return "Molto fangoso";
}


// --- Motivi leggibili ------------------------------------------------------

function costruisciMotivi(pioggia, asciugatura, suolo, ghiaccio, sogliaApplicata, datiSufficienti) {
    const motivi = [];

    // Priorità 1: il ghiaccio è un pericolo indipendente dal fango.
    if (ghiaccio.rischio) {
        motivi.push(terrainT("Minima prevista {minima} °C, sotto la soglia di {soglia} °C: rischio ghiaccio.", {
            minima: formattaNumero(ghiaccio.minima, 1),
            soglia: formattaNumero(ghiaccio.soglia, 1)
        }));
    }

    // Priorità 2: il pavimento imposto dall'umidità del suolo.
    if (suolo.sogliaMinima !== null && suolo.sogliaMinima > 0) {
        const effetto = sogliaApplicata
            ? terrainT("punteggio portato ad almeno {soglia}", {
                soglia: formattaNumero(suolo.sogliaMinima, 0)
            })
            : terrainT("punteggio già sopra la soglia di {soglia}", {
                soglia: formattaNumero(suolo.sogliaMinima, 0)
            });
        motivi.push(terrainT("Umidità del suolo {umidita} m³/m³ (0-3 cm): {effetto}.", {
            umidita: formattaNumero(suolo.media, 2),
            effetto
        }));
    }

    let motivoPioggia = "";
    let asciugaturaCitata = false;
    if (pioggia.ultime48hMm > 0) {
        motivoPioggia = terrainT("{mm} mm nelle ultime 48h", {
            mm: formattaNumero(pioggia.ultime48hMm, 1)
        });
        if (asciugatura.oreDopoPioggia < CONFIG.reasons.minHoursForSunMention) {
            motivoPioggia += terrainT(", pioggia recente");
        } else if (asciugatura.radiazioneMediaWm2 !== null) {
            const sole = asciugatura.radiazioneMediaWm2 < CONFIG.drying.lowSunWm2
                ? "poco sole"
                : "sole medio";
            motivoPioggia += terrainT(", {sole} ({radiazione} W/m²)", {
                sole: terrainT(sole),
                radiazione: formattaNumero(asciugatura.radiazioneMediaWm2, 0)
            });
        }
        if (pioggia.oreOltreSoglia48h > 0) {
            motivoPioggia += terrainT(", {ore} oltre {soglia} mm/h", {
                ore: oreTesto(pioggia.oreOltreSoglia48h),
                soglia: formattaNumero(CONFIG.rain.heavyThresholdMmPerHour, 0)
            });
        }
    } else if (pioggia.ultime72hMm > 0) {
        motivoPioggia = terrainT("{mm} mm nelle ultime 72h, asciugatura stimata {asciugatura} mm", {
            mm: formattaNumero(pioggia.ultime72hMm, 1),
            asciugatura: formattaNumero(asciugatura.mm, 1)
        });
        asciugaturaCitata = true;
    } else if (pioggia.tra3e7GiorniMm > 0) {
        motivoPioggia = terrainT("{mm} mm tra 3 e 7 giorni fa, asciugatura stimata {asciugatura} mm", {
            mm: formattaNumero(pioggia.tra3e7GiorniMm, 1),
            asciugatura: formattaNumero(asciugatura.mm, 1)
        });
        asciugaturaCitata = true;
    } else {
        motivoPioggia = terrainT("0 mm nelle ultime 72h, asciugatura stimata {asciugatura} mm", {
            asciugatura: formattaNumero(asciugatura.mm, 1)
        });
        asciugaturaCitata = true;
    }
    motivi.push(motivoPioggia);

    // Se l'evento intenso è più vecchio di 48h, lo cito a parte.
    if (pioggia.oreOltreSoglia > 0 && pioggia.oreOltreSoglia48h === 0) {
        motivi.push(terrainT("{ore} con oltre {soglia} mm/h (massimo {massimo} mm/h): pioggia concentrata.", {
            ore: oreTesto(pioggia.oreOltreSoglia),
            soglia: formattaNumero(CONFIG.rain.heavyThresholdMmPerHour, 0),
            massimo: formattaNumero(pioggia.massimoOrarioMm, 1)
        }));
    }

    if (!asciugaturaCitata && asciugatura.mm > 0 && asciugatura.oreDopoPioggia > 0) {
        motivi.push(terrainT("Asciugatura stimata {mm} mm in {ore} dopo l'ultima pioggia.", {
            mm: formattaNumero(asciugatura.mm, 1),
            ore: oreTesto(asciugatura.oreDopoPioggia)
        }));
    }

    if (!datiSufficienti && motivi.length < CONFIG.reasons.max) {
        motivi.push(terrainT("Copertura ridotta: {ore} nel campione, {senza} senza dato di pioggia.", {
            ore: oreTesto(pioggia.oreValutate),
            senza: oreTesto(pioggia.oreSenzaPioggia)
        }));
    } else if (pioggia.oreSenzaPioggia > 0 && motivi.length < CONFIG.reasons.max) {
        motivi.push(terrainT("Dati parziali: {senza} senza valore di pioggia su {ore}.", {
            senza: oreTesto(pioggia.oreSenzaPioggia),
            ore: formattaNumero(pioggia.oreValutate, 0)
        }));
    }

    if (motivi.length === 0) {
        motivi.push(terrainT("Nessuna pioggia significativa: 0 mm nelle ultime 72h."));
    }
    return motivi.slice(0, CONFIG.reasons.max);
}

// --- Funzione principale ---------------------------------------------------

function risultatoNonDisponibile(motivo, dettagli = {}) {
    return {
        punteggio: 0,
        livello: "Asciutto",
        motivi: [motivo],
        dettagli: {
            datiSufficienti: false,
            livelloFango: "Asciutto",
            ...dettagli
        }
    };
}

function costruisciDettagli(pioggia, asciugatura, suolo, ghiaccio, riferimento, punteggi) {
    return {
        datiSufficienti: punteggi.datiSufficienti,
        oraRiferimento: riferimento,
        oreValutate: pioggia.oreValutate,
        oreSenzaPioggia: pioggia.oreSenzaPioggia,
        oreFuoriFinestra: pioggia.oreFuoriFinestra,
        pioggia: {
            ultime24hMm: arrotonda(pioggia.ultime24hMm, 1),
            tra24e48hMm: arrotonda(pioggia.tra24e48hMm, 1),
            tra48e72hMm: arrotonda(pioggia.tra48e72hMm, 1),
            tra3e7GiorniMm: arrotonda(pioggia.tra3e7GiorniMm, 1),
            ultime48hMm: arrotonda(pioggia.ultime48hMm, 1),
            ultime72hMm: arrotonda(pioggia.ultime72hMm, 1),
            pesataMm: arrotonda(pioggia.pesataMm, 2),
            oreOltreSoglia: pioggia.oreOltreSoglia,
            oreOltreSoglia48h: pioggia.oreOltreSoglia48h,
            massimoOrarioMm: arrotonda(pioggia.massimoOrarioMm, 1),
            massimoOrario48hMm: arrotonda(pioggia.massimoOrario48hMm, 1),
            punteggio: arrotonda(pioggia.punteggioPioggia, 1)
        },
        asciugatura: {
            mm: arrotonda(asciugatura.mm, 2),
            puntiSottratti: arrotonda(asciugatura.puntiSottratti, 1),
            oreDopoPioggia: asciugatura.oreDopoPioggia,
            oreConDati: asciugatura.oreConDati,
            oreSenzaDati: asciugatura.oreSenzaDati,
            ultimaPioggia: pioggia.ultimaPioggia ? {
                ora: pioggia.ultimaPioggia.ora,
                mm: arrotonda(pioggia.ultimaPioggia.mm, 1),
                oreFa: arrotonda(pioggia.ultimaPioggia.oreFa, 0)
            } : null,
            et0TotaleMm: arrotonda(asciugatura.et0TotaleMm, 2),
            radiazioneMediaWm2: arrotonda(asciugatura.radiazioneMediaWm2, 0),
            ventoMedioKmh: arrotonda(asciugatura.ventoMedioKmh, 1),
            umiditaMediaPercent: arrotonda(asciugatura.umiditaMediaPercent, 0)
        },
        suolo: {
            umidita0_1cm: arrotonda(suolo.umidita0_1cm, 3),
            umidita1_3cm: arrotonda(suolo.umidita1_3cm, 3),
            media: arrotonda(suolo.media, 3),
            ora: suolo.ora,
            sogliaMinima: suolo.sogliaMinima,
            sogliaApplicata: punteggi.sogliaApplicata
        },
        temperatura: {
            minimaPrevista: arrotonda(ghiaccio.minima, 1),
            sogliaGhiaccio: ghiaccio.soglia,
            rischioGhiaccio: ghiaccio.rischio,
            fonte: ghiaccio.fonte
        },
        punteggioPioggia: arrotonda(pioggia.punteggioPioggia, 1),
        punteggioDopoAsciugatura: arrotonda(punteggi.dopoAsciugatura, 1),
        punteggioDopoSuolo: arrotonda(punteggi.dopoSuolo, 1),
        livelloFango: punteggi.livelloFango
    };
}

function stimaIndiceTerreno(dati) {
    if (!dati || typeof dati !== "object") {
        return risultatoNonDisponibile(terrainT("Nessun dato meteo fornito: 0 ore utili."));
    }
    if (dati.ok === false) {
        return risultatoNonDisponibile(terrainT("Dati meteo non disponibili ({errore}): 0 ore utili.", {
            errore: dati.errore ?? terrainT("errore sconosciuto")
        }));
    }

    const { passato, previsione, giornaliero } = leggiOrari(dati);
    if (passato.length === 0) {
        return risultatoNonDisponibile(terrainT("Nessun dato orario passato: 0 ore utili."));
    }

    const riferimento = trovaRiferimento(dati, passato, previsione);
    const riferimentoTs = timestampOra(riferimento);
    if (riferimentoTs === null) {
        return risultatoNonDisponibile(terrainT("Ora di riferimento assente: 0 ore utili."));
    }

    const pioggia = analizzaPioggia(passato, riferimentoTs);
    if (pioggia.oreValutate === 0) {
        return risultatoNonDisponibile(terrainT("Dati orari non utilizzabili: 0 ore utili."));
    }
    const asciugatura = analizzaAsciugatura(passato, riferimentoTs, pioggia.ultimaPioggia);
    const suolo = analizzaSuolo(passato, riferimentoTs);
    const ghiaccio = analizzaGhiaccio(previsione, giornaliero, riferimentoTs);

    // 1-2. Pioggia pesata e intensità; 3. sottrazione dell'asciugatura.
    const punteggioDopoAsciugatura = Math.max(0, pioggia.punteggioPioggia - asciugatura.puntiSottratti);

    // 4. L'umidità del suolo impone un minimo, ma non abbassa mai il punteggio.
    let punteggioDopoSuolo = punteggioDopoAsciugatura;
    const sogliaApplicata = suolo.sogliaMinima !== null && punteggioDopoSuolo < suolo.sogliaMinima;
    if (sogliaApplicata) punteggioDopoSuolo = suolo.sogliaMinima;

    const punteggio = Math.round(limita(punteggioDopoSuolo, 0, 100));
    const livelloFango = livelloDaPunteggio(punteggio);

    // 5. Il ghiaccio sostituisce il livello mostrato, ma non il punteggio fango.
    const livello = ghiaccio.rischio ? "Rischio ghiaccio" : livelloFango;
    const datiSufficienti = pioggia.oreValutate >= CONFIG.dataQuality.minimumHoursForEstimate &&
        pioggia.oreSenzaPioggia <= CONFIG.dataQuality.maximumMissingHoursForEstimate;
    const motivi = costruisciMotivi(pioggia, asciugatura, suolo, ghiaccio, sogliaApplicata, datiSufficienti);

    return {
        punteggio,
        livello,
        motivi,
        dettagli: costruisciDettagli(pioggia, asciugatura, suolo, ghiaccio, riferimento, {
            datiSufficienti,
            dopoAsciugatura: punteggioDopoAsciugatura,
            dopoSuolo: punteggioDopoSuolo,
            sogliaApplicata,
            livelloFango
        })
    };
}

/**
 * Stima pura delle condizioni del terreno per un sentiero boschivo.
 * @param {object} dati Oggetto restituito da caricaMeteo(): usa orari.passato,
 *   orari.previsione, giornaliero e oraCorrente. Non modifica l'input.
 * @returns {{punteggio: number, livello: string, motivi: string[], dettagli: object}}
 *   punteggio 0 = asciutto, 100 = molto fangoso; "Rischio ghiaccio" prevale sul livello fango.
 */
function calcolaIndiceTerreno(dati) {
    try {
        return stimaIndiceTerreno(dati);
    } catch (error) {
        // Rete di sicurezza: dati malformati non devono far fallire la pagina.
        return risultatoNonDisponibile(terrainT("Dati non elaborabili: 0 ore utili."), {
            errore: error?.message ?? terrainT("errore sconosciuto")
        });
    }
}
