"use strict";

(() => {
    const t = (testo, variabili) => window.MagonaI18n
        ? window.MagonaI18n.t(testo, variabili)
        : testo;
    const i18n = window.MagonaI18n;
    const status = document.getElementById("servizi-status");
    const list = document.getElementById("servizi-list");
    const borgoFilter = document.getElementById("servizi-borgo-filter");
    const filters = [...document.querySelectorAll(".servizi-filter")];
    const allowedCategories = ["acqua", "parcheggio", "barbecue", "ristoro"];
    const categoryLabels = {
        acqua: "Acqua",
        parcheggio: "Parcheggi",
        barbecue: "Barbecue",
        ristoro: "Ristoro"
    };
    let services = [];
    let activeCategory = "tutti";
    let activeBorgo = null;

    function conLingua(href) {
        const url = new URL(href, window.location.href);
        if (i18n?.lang === "en") url.searchParams.set("lang", "en");
        return url.href;
    }

    function slugify(value) {
        const base = String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase()
            .trim();
        const slug = base
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
        return slug || "luogo";
    }

    function placeId(feature) {
        const properties = feature?.properties || {};
        return typeof properties.id === "string" && properties.id
            ? properties.id
            : slugify(properties.nome);
    }

    function metaText(label, value) {
        const item = document.createElement("span");
        item.textContent = `${t(label)}: ${value}`;
        return item;
    }

    function waterStatus(properties) {
        if (properties.potabile === true) return t("Potabile: sì");
        if (properties.potabile === false) return t("Potabile: no");
        return t("Potabile: non verificato");
    }

    function createServiceCard(feature) {
        const properties = feature.properties || {};
        const card = document.createElement("article");
        card.className = "servizio-card";
        card.dataset.category = properties.categoria;

        const heading = document.createElement("h3");
        heading.textContent = typeof properties.nome === "string" && properties.nome.trim()
            ? properties.nome
            : t("Nome DA VERIFICARE");
        card.append(heading);

        const description = document.createElement("p");
        description.className = "servizio-card-description";
        description.textContent = typeof properties.descrizione === "string" && properties.descrizione.trim()
            ? properties.descrizione
            : t("Descrizione DA VERIFICARE");
        card.append(description);

        const meta = document.createElement("div");
        meta.className = "servizio-card-meta";

        if (properties.categoria === "acqua") {
            meta.append(metaText("Potabilità", waterStatus(properties)));
        }
        if (typeof properties.orari === "string" && properties.orari.trim()) {
            meta.append(metaText("Orari", properties.orari));
        }
        meta.append(metaText(
            "Fonte",
            typeof properties.fonte === "string" && properties.fonte.trim()
                ? properties.fonte
                : t("DA VERIFICARE")
        ));
        meta.append(metaText(
            "Ultima verifica",
            typeof properties.ultima_verifica === "string" && properties.ultima_verifica.trim()
                ? properties.ultima_verifica
                : t("DA VERIFICARE")
        ));
        card.append(meta);

        const actions = document.createElement("div");
        actions.className = "servizio-card-actions";

        const coordinates = feature.geometry?.coordinates;
        if (Array.isArray(coordinates) && coordinates.length >= 2 &&
            Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1])) {
            const mapUrl = new URL("mappa.html", window.location.href);
            mapUrl.searchParams.set("poi", placeId(feature));
            if (i18n?.lang === "en") mapUrl.searchParams.set("lang", "en");
            const mapLink = document.createElement("a");
            mapLink.className = "btn servizio-map-link";
            mapLink.href = conLingua(mapUrl.pathname + mapUrl.search);
            mapLink.textContent = t("Vedi sulla mappa");
            mapLink.setAttribute(
                "aria-label",
                t("Vedi {nome} sulla mappa", { nome: heading.textContent })
            );
            actions.append(mapLink);
        }

        if (typeof properties.url === "string" &&
            /^https?:\/\/[^/\s]+/i.test(properties.url)) {
            const urlLink = document.createElement("a");
            urlLink.className = "btn servizio-url-link";
            urlLink.href = properties.url;
            urlLink.target = "_blank";
            urlLink.rel = "noopener noreferrer";
            urlLink.textContent = t("Sito ufficiale");
            actions.append(urlLink);
        }

        card.append(actions);
        return card;
    }

    function visibleServices() {
        return services.filter((feature) => {
            const properties = feature.properties || {};
            const categoryMatches =
                activeCategory === "tutti" ||
                properties.categoria === activeCategory;
            const borgoMatches =
                !activeBorgo ||
                (typeof properties.borgo === "string" &&
                    properties.borgo === activeBorgo);
            return categoryMatches && borgoMatches;
        });
    }

    function render() {
        list.replaceChildren();
        const visible = visibleServices();

        if (activeBorgo) {
            borgoFilter.hidden = false;
            borgoFilter.textContent = `${t("Filtra per borgo")}: ${activeBorgo}`;
        } else {
            borgoFilter.hidden = true;
            borgoFilter.textContent = "";
        }

        if (visible.length === 0) {
            const empty = document.createElement("p");
            empty.className = "servizi-empty";
            empty.textContent = activeBorgo
                ? t("Nessun servizio disponibile per questo borgo.")
                : t("Nessun servizio disponibile per questo filtro.");
            list.append(empty);
            status.textContent = t("Nessun servizio disponibile.");
            status.classList.add("error");
            return;
        }

        status.classList.remove("error");
        status.textContent = visible.length === 1
            ? t("È disponibile 1 servizio.")
            : t("Sono disponibili {numero} servizi.", { numero: visible.length });

        for (const category of allowedCategories) {
            const groupFeatures = visible.filter((feature) =>
                feature.properties.categoria === category
            );
            if (groupFeatures.length === 0) continue;

            const group = document.createElement("section");
            group.className = "servizio-group";
            group.setAttribute("aria-labelledby", `servizi-${category}`);

            const heading = document.createElement("h2");
            heading.id = `servizi-${category}`;
            heading.textContent = t(categoryLabels[category]);
            group.append(heading);

            const grid = document.createElement("div");
            grid.className = "servizi-grid";
            for (const feature of groupFeatures) {
                grid.append(createServiceCard(feature));
            }
            group.append(grid);
            list.append(group);
        }
    }

    function setActiveCategory(category) {
        activeCategory = allowedCategories.includes(category) ? category : "tutti";
        for (const filter of filters) {
            const selected = filter.dataset.category === activeCategory;
            filter.classList.toggle("is-active", selected);
            filter.setAttribute("aria-pressed", String(selected));
        }
        render();
    }

    for (const filter of filters) {
        filter.addEventListener("click", () => setActiveCategory(filter.dataset.category));
    }

    async function loadServices() {
        try {
            const response = await fetch("data/poi.geojson");
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const collection = await response.json();
            if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
                throw new Error("FeatureCollection non valida.");
            }

            const params = new URLSearchParams(window.location.search);
            activeBorgo = params.get("borgo");

            services = collection.features.filter((feature) => {
                const properties = feature?.properties || {};
                const section = properties.sezione || "luoghi";
                if (section !== "servizi") return false;
                if (!allowedCategories.includes(properties.categoria)) return false;
                if (feature?.geometry?.type !== "Point") return false;
                if (properties.categoria === "ristoro" &&
                    properties.consenso_titolare !== true) return false;
                return true;
            });

            setActiveCategory(params.get("categoria") || "tutti");
        } catch (error) {
            console.error("Impossibile caricare i servizi:", error);
            list.replaceChildren();
            status.textContent = t("Impossibile caricare i servizi.");
            status.classList.add("error");
        }
    }

    loadServices();
})();
