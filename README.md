# Magona Explorer

Guida indipendente e non ufficiale alla **Macchia della Magona** (Bibbona, LI): mappa interattiva dei sentieri MTB, schede dei percorsi, meteo e stato del terreno, servizi e regolamento.

> Progetto statico, senza backend né build. Le informazioni sono indicative: verifica sempre fonti ufficiali, segnaletica e condizioni reali prima di partire.

**Demo:** `https://<utente>.github.io/<repo>/` — sostituire con l’URL reale dopo la pubblicazione.

## Funzionalità

- **Mappa interattiva** con MapLibre GL JS: stili Liberty, Positron e Satellite (Esri World Imagery + strade/etichette), rilievo 3D opzionale limitato all’area della Magona, filtri per sentieri/acqua/parcheggi/interesse.
- **Ricerca** locale di sentieri e punti d’interesse, più ricerca di luoghi tramite Photon (OpenStreetMap).
- **Sentieri**: elenco con card e tracciati SVG, pagine dedicate generate, profilo altimetrico quando disponibile, download GPX.
- **Meteo**: widget in home e pagina completa con indice del terreno; cache locale condivisa e limite delle richieste a Open-Meteo.
- **Punti d’interesse** con marker vettoriali, legenda e popup singolo.
- **Accessibilità e UX**: skip link, menu accessibile, focus visibile, rispetto di `prefers-reduced-motion`, layout responsive.
- **Sito statico**: nessun database, nessuna build, deploy diretto su GitHub Pages o altro hosting statico.

## Stack

- HTML, CSS e JavaScript vanilla; `js/map-engine.js` è un modulo ES.
- [MapLibre GL JS](https://maplibre.org/) 6.17.0 via CDN (unpkg).
- Cartografia: [OpenFreeMap](https://openfreemap.org/) / OpenMapTiles / OpenStreetMap (ODbL), Esri ArcGIS World Imagery per il satellite.
- Meteo: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
- Ricerca luoghi: [Photon di komoot](https://github.com/komoot/photon) (server demo).
- Rilievo 3D: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen/Tilezen).
- Tool dati: Python 3, solo libreria standard.

## Struttura del progetto

```text
.
├── index.html            # home + widget meteo
├── mappa.html            # mappa interattiva
├── sentieri.html         # elenco sentieri
├── meteo.html            # meteo e stato del terreno
├── servizi.html          # servizi e punti utili
├── regolamento.html      # regolamento e sicurezza
├── privacy.html          # note legali, privacy, crediti
├── 404.html
├── css/                  # fogli di stile
├── js/                   # script del sito
├── data/
│   ├── trails/           # indice, GeoJSON e JSON generati
│   ├── altimetrie/       # tabelle di quota per punto
│   ├── poi.geojson       # punti d’interesse
│   └── README.md         # documentazione del flusso dati
├── sentieri/             # pagine generate + GPX pubblicati
└── tools/                # script Python di import/generazione
```

## Avvio locale

Dalla cartella principale:

```bash
python3 -m http.server 8000
```

Apri `http://localhost:8000/`. Non aprire i file con `file://`: i browser bloccano il caricamento di JSON/GeoJSON locali. Serve una connessione a Internet per tile cartografici, meteo e ricerca luoghi.

## Pubblicazione su GitHub Pages

1. Verifica e committa tutti i file necessari, inclusi i dati e le pagine generate in `data/trails/` e `sentieri/`.
2. Crea il repository e fai push del branch `main`.
3. Su GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, cartella `/ (root)`.
4. Attendi la pubblicazione e apri l’URL indicato. Non serve alcuna build.
5. Dopo gli aggiornamenti, usa un hard refresh (Ctrl+Shift+R) se il browser mostra file in cache.

Il sito usa percorsi relativi, quindi funziona anche in una sottocartella di GitHub Pages. Se in futuro aggiungi file o cartelle con nomi che iniziano con `_`, aggiungi un file vuoto `.nojekyll`.

## Dati, GPX e rigenerazione

I GPX grezzi vanno in `data/gpx/`, cartella ignorata da git. I file pubblicati sono in `sentieri/<id>.gpx` e le pagine in `sentieri/<id>.html`. Flusso tipico:

```bash
python3 tools/genera-dati-sentieri.py     # pulisce i GPX, genera GeoJSON/JSON e indice
python3 tools/importa-schede-sentieri.py  # importa i dati da data/schede-sentieri.csv
python3 tools/importa-altimetrie.py       # aggiunge le quote da data/altimetrie/
python3 tools/genera-pagine-sentieri.py   # rigenera le schede HTML
```

Dettagli, colonne CSV e regole sui tracciati sono in [`data/README.md`](data/README.md). Prima di pubblicare una traccia verifica provenienza, diritti d’uso e percorribilità.

## Meteo: cache e limiti

- Cache in `localStorage` con durata 30 minuti, condivisa tra home e pagina Meteo.
- Massimo una richiesta di rete al minuto per browser.
- Attesa breve se una pagina viene abbandonata durante il caricamento.
- Dopo un errore, nessuna nuova richiesta per 5 minuti: se disponibile viene usata la cache.
- Le costanti sono in `js/weather.js`.

## Attribuzioni e servizi esterni

- **Cartografia vettoriale**: OpenFreeMap © OpenMapTiles; dati © OpenStreetMap contributors, licenza ODbL 1.0.
- **Satellite**: immagini e cartografia di riferimento © Esri, Maxar, Earthstar Geographics.
- **Meteo**: Open-Meteo.com, licenza CC BY 4.0.
- **Ricerca luoghi**: Photon di komoot su dati OpenStreetMap; il server demo non garantisce disponibilità e può limitare il traffico.
- **Rilievo 3D**: Terrain Tiles on AWS (Mapzen/Tilezen).

Il sito non usa cookie, analytics o profilazione. Usa solo `localStorage` per la cache meteo e lo stato dell’ultima richiesta. Il testo cercato e l’indirizzo IP vengono inviati ai servizi esterni quando usi ricerca, mappa o meteo: le informazioni complete sono in `privacy.html`.

## Prima di pubblicare: checklist

- [ ] Completare i placeholder in `privacy.html`: indirizzo email di contatto e fonte/licenza delle tracce GPX.
- [ ] Scegliere una licenza per il codice e per i contenuti (vedi sotto).
- [ ] Committare i file generati necessari al sito statico (`data/trails/`, `sentieri/*.html`, `sentieri/*.gpx`).
- [ ] Non pubblicare GPX grezzi (`data/gpx/`), cartelle di lavoro personali o file di riferimento esterni.
- [ ] Verificare i termini d’uso di Esri per un sito pubblico e l’eventuale traffico elevato; per Photon, usare un’istanza propria se il traffico cresce.
- [ ] Provare il sito con un server locale e controllare link, mappa, meteo e moduli su desktop e mobile.
- [ ] Far verificare le note legali/privacy se il sito diventa pubblico e raccoglie segnalazioni.

## Licenza

Al momento **non è presente un file LICENSE**: senza una licenza esplicita valgono i diritti d’autore. Prima della pubblicazione si suggerisce di scegliere:

- **Codice** (HTML/CSS/JS/tool Python): ad esempio licenza MIT.
- **Testi e grafiche originali**: ad esempio CC BY-SA 4.0.
- **Tracce GPX**: diritti da verificare e dichiarare; non pubblicarle senza autorizzazione.
- **Dati di terzi**: restano soggetti alle licenze dei rispettivi fornitori (ODbL, CC BY 4.0, termini Esri, ecc.).

## Crediti

Progetto indipendente, non ufficiale e senza fini di lucro, non affiliato a enti, parchi o amministrazioni. Ringraziamenti ai progetti open source e ai fornitori di dati elencati sopra.

## Contributi

Segnalazioni e pull request sono benvenute per errori, accessibilità, dati e miglioramenti del codice. Per nuove tracce o punti d’interesse indica sempre la fonte e verifica di avere il diritto di pubblicarli.
