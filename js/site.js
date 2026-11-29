"use strict";

const siteT = (testo, variabili) => window.MagonaI18n
    ? window.MagonaI18n.t(testo, variabili)
    : testo;

// Avviso iniziale e consenso ai servizi esterni. La chiave viene cambiata
// quando il testo dell'avviso cambia in modo sostanziale.
const ENTRY_NOTICE_KEY = "magona_entry_notice_v1";
const PRIVACY_PAGE = /\/privacy\.html$/i.test(location.pathname);
const siteScript = document.currentScript ||
    [...document.scripts].find((script) => /(^|\/)js\/site\.js(?:\?|$)/.test(script.src));
const siteRoot = new URL("../", siteScript?.src || location.href);

const entryConsent = (() => {
    let granted = false;
    const waiting = [];
    const readyResolvers = [];
    const ready = new Promise((resolve) => {
        if (granted) resolve();
        else readyResolvers.push(resolve);
    });
    const grant = () => {
        if (granted) return;
        granted = true;
        readyResolvers.splice(0).forEach((resolve) => resolve());
        waiting.splice(0).forEach((callback) => {
            try { callback(); }
            catch (error) { console.error("Errore nell'avvio dopo il consenso:", error); }
        });
    };
    try {
        if (localStorage.getItem(ENTRY_NOTICE_KEY) === "true") grant();
    } catch (error) {
        console.warn("localStorage non disponibile; l'avviso verrà mostrato.", error);
    }
    return {
        isGranted: () => granted,
        grant,
        ready,
        whenGranted(callback) {
            if (granted) callback();
            else waiting.push(callback);
        }
    };
})();

window.MagonaConsent = Object.freeze({
    isGranted: entryConsent.isGranted,
    ready: entryConsent.ready,
    whenGranted: entryConsent.whenGranted
});
window.dispatchEvent(new Event("magona-consent-ready"));

function setupEntryDialog() {
    if (PRIVACY_PAGE || entryConsent.isGranted()) return;
    if (document.getElementById("entry-dialog")) return;

    document.body.insertAdjacentHTML("afterbegin", `
        <div id="entry-dialog" class="entry-dialog" role="dialog" aria-modal="true" aria-labelledby="entry-title" aria-describedby="entry-description">
            <div class="entry-dialog-panel">
                <h2 id="entry-title">${siteT("Prima di esplorare")}</h2>
                <div id="entry-description" class="entry-dialog-content">
                    <p class="entry-dialog-summary"><strong>${siteT("Progetto in sviluppo:")}</strong> ${siteT("Magona Explorer è una guida amatoriale e non ufficiale; alcune sezioni possono essere incomplete o non aggiornate.")}</p>
                    <p class="entry-dialog-summary"><strong>${siteT("Sicurezza e responsabilità:")}</strong> ${siteT("contenuti informativi. Verifica sempre segnaletica, divieti e fonti ufficiali prima di partire.")}</p>
                    <section class="entry-consent" aria-labelledby="entry-consent-title">
                        <h3 id="entry-consent-title">${siteT("Cookie e servizi esterni")}</h3>
                        <p>${siteT("Magona Explorer non usa cookie di profilazione, pubblicità o statistiche. Nel browser salva solo dati tecnici: la cache meteo e lo stato delle richieste in localStorage, la conferma di questo avviso e, se attivi “Mappa offline”, le tessere della mappa nella cache del browser.")}</p>
                        <p>${siteT("Mappa, meteo e ricerca luoghi caricano risorse da servizi esterni che ricevono il tuo indirizzo IP e dati tecnici come browser e area visualizzata. Accettando autorizzi queste richieste; senza di esse queste funzioni non sono disponibili.")}</p>
                        <ul class="entry-consent-services">
                            <li><strong>MapLibre GL JS</strong> ${siteT("(unpkg/Cloudflare): codice e stile della mappa.")}</li>
                            <li><strong>OpenFreeMap</strong> ${siteT("(OpenStreetMap): tessere, stili e caratteri.")}</li>
                            <li><strong>Esri / ArcGIS</strong>${siteT(": immagini satellitari, solo con la vista “Satellite”.")}</li>
                            <li><strong>Mapzen Terrain Tiles</strong> ${siteT("(Amazon S3): rilievo 3D, solo se attivato.")}</li>
                            <li><strong>Open-Meteo</strong>${siteT(": previsioni meteo e umidità del suolo.")}</li>
                            <li><strong>Photon (komoot)</strong>${siteT(": ricerca di luoghi, solo quando la avvii.")}</li>
                        </ul>
                        <p class="entry-consent-more">${siteT("Dettagli nell'")}<a class="entry-dialog-legal" href="#" target="_blank" rel="noopener noreferrer">${siteT("informativa su privacy e cookie")}</a>${siteT(". I link esterni seguono le informative dei rispettivi siti.")}</p>
                    </section>
                    <label class="entry-consent-check">
                        <input type="checkbox" id="entry-consent-check">
                        <span>${siteT("Ho letto e accetto le condizioni d'uso e il caricamento dei servizi esterni elencati.")}</span>
                    </label>
                </div>
                <button type="button" class="btn btn-primary" id="entry-accept" disabled>${siteT("Accetto e esploro")}</button>
                <p class="entry-dialog-footnote">${siteT("La scelta viene ricordata in questo browser. Puoi rivederla dalle Note legali o cancellando i dati del sito.")}</p>
            </div>
        </div>`);

    const dialog = document.getElementById("entry-dialog");
    const panel = dialog.querySelector(".entry-dialog-panel");
    const title = document.getElementById("entry-title");
    const checkbox = document.getElementById("entry-consent-check");
    const accept = document.getElementById("entry-accept");
    const legalLink = dialog.querySelector(".entry-dialog-legal");
    const legalUrl = new URL("privacy.html#cookie", siteRoot);
    if (window.MagonaI18n?.lang === "en") legalUrl.searchParams.set("lang", "en");
    legalLink.href = legalUrl.href;

    const syncAccept = () => {
        accept.disabled = checkbox ? !checkbox.checked : false;
    };
    syncAccept();
    checkbox?.addEventListener("change", syncAccept);

    document.body.classList.add("dialog-open");
    if (title) {
        title.setAttribute("tabindex", "-1");
        title.focus({ preventScroll: true });
        title.addEventListener("blur", () => title.removeAttribute("tabindex"), { once: true });
    }
    if (panel) panel.scrollTop = 0;

    const close = () => {
        if (checkbox && !checkbox.checked) {
            checkbox.focus();
            return;
        }
        try { localStorage.setItem(ENTRY_NOTICE_KEY, "true"); }
        catch (error) { console.warn("Non è stato possibile memorizzare l'accettazione in localStorage."); }
        dialog.remove();
        document.body.classList.remove("dialog-open");
        entryConsent.grant();
        const heading = document.querySelector("main h1, main h2");
        if (heading) {
            heading.setAttribute("tabindex", "-1");
            heading.focus({ preventScroll: true });
            heading.addEventListener("blur", () => heading.removeAttribute("tabindex"), { once: true });
        }
    };
    accept.addEventListener("click", close);

    dialog.addEventListener("keydown", (event) => {
        if (event.key !== "Tab") return;
        const focusables = [...dialog.querySelectorAll("input:not([disabled]), button:not([disabled]), a[href]")]
            .filter((element) => element.getClientRects().length > 0);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        } else if (!focusables.includes(document.activeElement)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        }
    });
}

function setupConsentReset() {
    const button = document.getElementById("reset-consent");
    if (!button) return;
    button.addEventListener("click", () => {
        try { localStorage.removeItem(ENTRY_NOTICE_KEY); }
        catch (error) { console.warn("Non è stato possibile cancellare l'accettazione da localStorage.", error); }
        if (document.getElementById("entry-dialog")) location.reload();
        else location.assign(new URL("index.html", siteRoot).href);
    });
}

setupEntryDialog();
setupConsentReset();

const menu = document.getElementById("site-menu");
const menuToggle = document.getElementById("menu-toggle");
const menuClose = document.getElementById("menu-close");
const menuBackdrop = menu.querySelector(".site-menu-backdrop");
let previousBodyPaddingRight = "";
let scrollbarCompensation = 0;

function compensaScrollbar() {
    const gutter = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    if (gutter === 0) return;
    previousBodyPaddingRight = document.body.style.paddingRight;
    scrollbarCompensation = gutter;
    document.body.style.paddingRight = `${gutter}px`;
}

function ripristinaScrollbar() {
    if (!scrollbarCompensation) return;
    document.body.style.paddingRight = previousBodyPaddingRight;
    previousBodyPaddingRight = "";
    scrollbarCompensation = 0;
}

function openMenu() {
    if (menu.classList.contains("open")) return;
    compensaScrollbar();
    menu.inert = false;
    menu.setAttribute("aria-hidden", "false");
    menuToggle.setAttribute("aria-expanded", "true");
    menu.classList.add("open");
    document.body.classList.add("menu-open");
    menuClose.focus({ preventScroll: true });
}

function closeMenu() {
    menu.classList.remove("open");
    menu.setAttribute("aria-hidden", "true");
    menu.inert = true;
    menuToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
    ripristinaScrollbar();
    menuToggle.focus({ preventScroll: true });
}

menuToggle.addEventListener("click", openMenu);
menuClose.addEventListener("click", closeMenu);
menuBackdrop.addEventListener("click", closeMenu);
menu.addEventListener("click", (event) => {
    if (event.target.closest(".site-menu-links a")) closeMenu();
});
document.addEventListener("keydown", (event) => {
    if (!menu.classList.contains("open")) return;
    if (event.key === "Escape") {
        closeMenu();
    } else if (event.key === "Tab") {
        const focusable = [...menu.querySelectorAll("button, a[href]")];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
});
