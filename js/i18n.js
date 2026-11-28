"use strict";

// Traduzione dell'interfaccia (italiano come lingua di partenza, inglese come
// traduzione curata a mano in i18n/en.js). Il catalogo è indicizzato dal testo
// italiano: è lo stesso criterio di gettext, così i testi italiani restano la
// fonte autorevole e non serve annotare ogni nodo HTML.
(() => {
    const SUPPORTED = ["it", "en"];
    const STORAGE_KEY = "magona_lang_v1";
    const CATALOG = window.MAGONA_I18N_EN || null;

    function normalizzaLingua(valore) {
        if (typeof valore !== "string") return null;
        const lingua = valore.trim().toLowerCase().split("-")[0];
        return SUPPORTED.includes(lingua) ? lingua : null;
    }

    function linguaDaUrl() {
        try {
            return normalizzaLingua(new URLSearchParams(window.location.search).get("lang"));
        } catch (error) {
            return null;
        }
    }

    function linguaSalvata() {
        try {
            return normalizzaLingua(window.localStorage.getItem(STORAGE_KEY));
        } catch (error) {
            return null;
        }
    }

    function salvaLingua(lingua) {
        try {
            window.localStorage.setItem(STORAGE_KEY, lingua);
        } catch (error) {
            // Storage non disponibile: la scelta vale solo per la pagina corrente.
        }
    }

    const richiesta = linguaDaUrl();
    if (richiesta) salvaLingua(richiesta);
    const preferita = linguaSalvata();
    const linguaDocumento = normalizzaLingua(document.documentElement.lang) || "it";
    const lingua = richiesta || preferita || linguaDocumento;
    const attiva = lingua === "en" && CATALOG ? "en" : "it";
    const locale = attiva === "en" ? (CATALOG.locale || "en-GB") : "it-IT";
    const messaggi = attiva === "en" ? (CATALOG.messages || {}) : {};
    const regole = attiva === "en" && Array.isArray(CATALOG.rules) ? CATALOG.rules : [];

    function cerca(testo) {
        if (Object.prototype.hasOwnProperty.call(messaggi, testo)) return messaggi[testo];
        for (const regola of regole) {
            regola.pattern.lastIndex = 0;
            const risultato = regola.pattern.exec(testo);
            if (risultato) {
                try {
                    return regola.rendi(risultato, t);
                } catch (error) {
                    console.error("Errore nella regola di traduzione:", regola.pattern, error);
                    return null;
                }
            }
        }
        return null;
    }

    function sostituisci(testo, variabili) {
        if (!variabili) return testo;
        return testo.replace(/\{([a-zA-Z0-9_]+)\}/g, (intero, nome) =>
            Object.prototype.hasOwnProperty.call(variabili, nome) ? String(variabili[nome]) : intero
        );
    }

    function t(testo, variabili) {
        if (typeof testo !== "string") return testo;
        const tradotto = cerca(testo);
        return sostituisci(tradotto === null ? testo : tradotto, variabili);
    }

    function numero(valore, opzioni) {
        if (typeof valore !== "number" || !Number.isFinite(valore)) return "—";
        try {
            return new Intl.NumberFormat(locale, opzioni).format(valore);
        } catch (error) {
            return String(valore);
        }
    }

    function data(valore, opzioni) {
        const istante = valore instanceof Date ? valore : new Date(valore);
        if (!Number.isFinite(istante.getTime())) return "—";
        try {
            return new Intl.DateTimeFormat(locale, opzioni).format(istante);
        } catch (error) {
            return istante.toLocaleString();
        }
    }

    // Traduce un testo mantenendo gli spazi e gli a capo che lo circondano.
    function traduciTesto(valore) {
        if (attiva !== "en" || typeof valore !== "string") return valore;
        const testo = valore.trim();
        if (!testo) return valore;
        const tradotto = cerca(testo);
        if (tradotto === null) return valore;
        const inizio = valore.indexOf(testo);
        return valore.slice(0, inizio) + tradotto + valore.slice(inizio + testo.length);
    }

    function traduciAttributi(radice) {
        const attributi = ["aria-label", "title", "placeholder", "alt", "aria-description"];
        for (const elemento of radice.querySelectorAll(attributi.map((nome) => `[${nome}]`).join(","))) {
            for (const nome of attributi) {
                if (!elemento.hasAttribute(nome)) continue;
                const valore = elemento.getAttribute(nome);
                const tradotto = traduciTesto(valore);
                if (tradotto !== valore) elemento.setAttribute(nome, tradotto);
            }
        }
        for (const meta of radice.querySelectorAll('meta[name="description"], meta[property^="og:"]')) {
            const contenuto = meta.getAttribute("content");
            const tradotto = traduciTesto(contenuto);
            if (tradotto !== contenuto) meta.setAttribute("content", tradotto);
        }
    }

    function traduciNodi(radice) {
        const esclusi = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "PRE", "CODE", "SVG"]);
        const cammino = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT, {
            acceptNode(nodo) {
                if (!nodo.nodeValue || !nodo.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
                const genitore = nodo.parentElement;
                if (!genitore) return NodeFilter.FILTER_REJECT;
                if (genitore.closest("[data-i18n-ignore]")) return NodeFilter.FILTER_REJECT;
                let attuale = genitore;
                while (attuale && attuale !== radice) {
                    if (esclusi.has(attuale.tagName)) return NodeFilter.FILTER_REJECT;
                    attuale = attuale.parentElement;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        const nodi = [];
        while (cammino.nextNode()) nodi.push(cammino.currentNode);
        for (const nodo of nodi) {
            const tradotto = traduciTesto(nodo.nodeValue);
            if (tradotto !== nodo.nodeValue) nodo.nodeValue = tradotto;
        }
    }

    // I numeri scritti direttamente nelle pagine generate usano la virgola
    // italiana: in inglese vanno riscritti con il punto.
    function normalizzaMisure(radice) {
        if (attiva !== "en") return;
        const misure = /^(\d{1,3}(?:\.\d{3})*),(\d+)\s+(km|m|mm)$/;
        const cammino = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT);
        const nodi = [];
        while (cammino.nextNode()) nodi.push(cammino.currentNode);
        for (const nodo of nodi) {
            const originale = nodo.nodeValue;
            const testo = originale.trim();
            const risultato = misure.exec(testo);
            if (!risultato) continue;
            const inizio = originale.indexOf(testo);
            nodo.nodeValue = originale.slice(0, inizio) +
                `${risultato[1]}.${risultato[2]} ${risultato[3]}` +
                originale.slice(inizio + testo.length);
        }
    }

    function aggiornaMetadati() {
        document.documentElement.lang = attiva;
        document.documentElement.dataset.lang = attiva;
        const baseUrl = new URL(window.location.href);
        baseUrl.hash = "";
        const italiano = new URL(baseUrl);
        italiano.searchParams.delete("lang");
        const inglese = new URL(baseUrl);
        inglese.searchParams.set("lang", "en");
        const aggiungiAlternativa = (hreflang, url) => {
            const collegamento = document.createElement("link");
            collegamento.rel = "alternate";
            collegamento.hreflang = hreflang;
            collegamento.href = url.href;
            document.head.append(collegamento);
        };
        if (!document.querySelector('link[rel="alternate"][hreflang="en"]')) {
            aggiungiAlternativa("it", italiano);
            aggiungiAlternativa("en", inglese);
            aggiungiAlternativa("x-default", italiano);
        }
    }

    function localizzaCollegamenti() {
        for (const collegamento of document.querySelectorAll("a[href]")) {
            if (collegamento.closest(".lang-switch")) continue;
            const href = collegamento.getAttribute("href");
            if (!href || href.startsWith("#") || /^(?:mailto|tel|javascript):/i.test(href)) continue;
            let url;
            try {
                url = new URL(href, window.location.href);
            } catch (error) {
                continue;
            }
            if (url.origin !== window.location.origin || !/\.html?$/i.test(url.pathname)) continue;
            if (attiva === "en") {
                url.searchParams.set("lang", "en");
            } else if (richiesta === "it") {
                url.searchParams.delete("lang");
            } else {
                continue;
            }
            collegamento.setAttribute("href", url.href);
        }
    }

    function creaSelettoreLingua() {
        const contenitore = document.querySelector("header .content");
        if (!contenitore) return;
        const baseUrl = new URL(window.location.href);
        const urlPer = (lingua) => {
            const url = new URL(baseUrl);
            if (lingua === "it") url.searchParams.delete("lang");
            else url.searchParams.set("lang", lingua);
            return url.href;
        };
        let nav = contenitore.querySelector(".lang-switch");
        if (!nav) {
            nav = document.createElement("nav");
            nav.className = "lang-switch";
            for (const codice of ["it", "en"]) {
                const link = document.createElement("a");
                link.dataset.lang = codice;
                nav.append(link);
            }
            contenitore.insertBefore(nav, contenitore.querySelector(".menu-toggle"));
        }
        nav.setAttribute("aria-label", attiva === "en" ? "Language" : "Lingua");
        nav.setAttribute("data-i18n-ignore", "");
        for (const link of nav.querySelectorAll("a[data-lang]")) {
            const codice = link.dataset.lang;
            const nome = codice === "it" ? "Italiano" : "English";
            link.href = urlPer(codice);
            link.hreflang = codice;
            link.lang = codice;
            link.textContent = codice.toUpperCase();
            link.title = nome;
            link.setAttribute("aria-label", nome);
            if (codice === attiva) link.setAttribute("aria-current", "true");
            else link.removeAttribute("aria-current");
            link.addEventListener("click", () => salvaLingua(codice));
        }
    }

    function applica(radice = document.documentElement) {
        if (!radice) return;
        traduciNodi(radice);
        traduciAttributi(radice);
        normalizzaMisure(radice);
        localizzaCollegamenti();
    }

    window.MagonaI18n = Object.freeze({
        lang: attiva,
        locale,
        t,
        number: numero,
        date: data,
        translate: applica
    });

    aggiornaMetadati();
    creaSelettoreLingua();
    applica();
    window.dispatchEvent(new CustomEvent("magona-i18n-ready", { detail: { lang: attiva, locale } }));
})();


