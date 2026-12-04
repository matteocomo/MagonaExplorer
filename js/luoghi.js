"use strict";

(() => {
    const t = (testo, variabili) => window.MagonaI18n
        ? window.MagonaI18n.t(testo, variabili)
        : testo;
    const i18n = window.MagonaI18n;
    const status = document.getElementById("luoghi-status");
    const list = document.getElementById("luoghi-list");
    const filters = [...document.querySelectorAll(".luoghi-filter")];
    const allowedCategories = ["natura", "borgo", "interesse"];
    let places = [];
    let activeCategory = "tutti";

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

    function categoryLabel(category) {
        const labels = {
            natura: t("Natura"),
            borgo: t("Borghi"),
            interesse: t("Punti d’interesse")
        };
        return labels[category] || t("Punti d’interesse");
    }

    function metaText(label, value) {
        const item = document.createElement("span");
        item.textContent = `${t(label)}: ${value}`;
        return item;
    }

    function createPlaceCard(feature) {
        const properties = feature.properties || {};
        const card = document.createElement("article");
        card.className = "luogo-card";
        card.dataset.category = properties.categoria;

        const heading = document.createElement("h3");
        heading.textContent = typeof properties.nome === "string" && properties.nome.trim()
            ? properties.nome
            : t("Nome DA VERIFICARE");
        card.append(heading);

        const description = document.createElement("p");
        description.className = "luogo-card-description";
        description.textContent = typeof properties.descrizione === "string" && properties.descrizione.trim()
            ? properties.descrizione
            : t("Descrizione DA VERIFICARE");
        card.append(description);

        const meta = document.createElement("div");
        meta.className = "luogo-card-meta";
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
        actions.className = "luogo-card-actions";

        if (properties.categoria === "borgo") {
            const servicesUrl = new URL("servizi.html", window.location.href);
            servicesUrl.searchParams.set("borgo", placeId(feature));
            if (i18n?.lang === "en") servicesUrl.searchParams.set("lang", "en");
            const servicesLink = document.createElement("a");
            servicesLink.className = "btn luogo-url-link";
            servicesLink.href = conLingua(servicesUrl.pathname + servicesUrl.search);
            servicesLink.textContent = t("Dove mangiare e bere");
            actions.append(servicesLink);
        }

        const coordinates = feature.geometry?.coordinates;
        if (Array.isArray(coordinates) && coordinates.length >= 2 &&
            Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1])) {
            const mapUrl = new URL("mappa.html", window.location.href);
            mapUrl.searchParams.set("poi", placeId(feature));
            if (i18n?.lang === "en") mapUrl.searchParams.set("lang", "en");
            const mapLink = document.createElement("a");
            mapLink.className = "btn luogo-map-link";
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
            urlLink.className = "btn luogo-url-link";
            urlLink.href = properties.url;
            urlLink.target = "_blank";
            urlLink.rel = "noopener noreferrer";
            urlLink.textContent = t("Sito ufficiale");
            actions.append(urlLink);
        }

        card.append(actions);
        return card;
    }

    function render() {
        list.replaceChildren();

        const visible = places.filter((feature) =>
            activeCategory === "tutti" ||
            feature.properties.categoria === activeCategory
        );

        if (visible.length === 0) {
            const empty = document.createElement("p");
            empty.className = "luoghi-empty";
            empty.textContent = t("Nessun luogo disponibile per questo filtro.");
            list.append(empty);
            status.textContent = t("Nessun luogo disponibile.");
            status.classList.add("error");
            return;
        }

        status.classList.remove("error");
        status.textContent = visible.length === 1
            ? t("È disponibile 1 luogo.")
            : t("Sono disponibili {numero} luoghi.", { numero: visible.length });

        for (const category of allowedCategories) {
            const groupFeatures = visible.filter((feature) =>
                feature.properties.categoria === category
            );
            if (groupFeatures.length === 0) continue;

            const group = document.createElement("section");
            group.className = "luoghi-group";
            group.setAttribute("aria-labelledby", `luoghi-${category}`);

            const heading = document.createElement("h2");
            heading.id = `luoghi-${category}`;
            heading.textContent = categoryLabel(category);
            group.append(heading);

            const grid = document.createElement("div");
            grid.className = "luoghi-grid";
            for (const feature of groupFeatures) {
                grid.append(createPlaceCard(feature));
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

    async function loadPlaces() {
        try {
            const response = await fetch("data/poi.geojson");
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const collection = await response.json();
            if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
                throw new Error("FeatureCollection non valida.");
            }

            places = collection.features.filter((feature) => {
                const properties = feature?.properties || {};
                const section = properties.sezione || "luoghi";
                return feature?.geometry?.type === "Point" &&
                    allowedCategories.includes(properties.categoria) &&
                    section === "luoghi" &&
                    !(properties.categoria === "ristoro");
            });
            setActiveCategory("tutti");
        } catch (error) {
            console.error("Impossibile caricare i luoghi:", error);
            list.replaceChildren();
            status.textContent = t("Impossibile caricare i luoghi.");
            status.classList.add("error");
        }
    }

    loadPlaces();
})();
