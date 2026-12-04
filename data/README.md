# Dati della mappa MTB

La pagina `mappa.html` legge l'indice `data/trails/index.json` e offre filtri per categoria. Cliccando un sentiero si apre un banner con nome, area, lunghezza calcolata, difficoltà e link a `sentieri/<id>.html`. Le card riepilogative sono in `sentieri.html`; ogni percorso ha una pagina dedicata `sentieri/<id>.html`, generata da `tools/genera-pagine-sentieri.py` a partire dal suo JSON e dal template `tools/template-sentiero.html`. Ogni voce dell'indice indica un GeoJSON con la geometria e un JSON separato con scheda, metriche, fonti e livello di verifica. Per aggiungere un percorso, inserire i GPX esportati in `data/gpx/` (cartella locale ignorata da git), eseguire `python3 tools/genera-dati-sentieri.py` per ripulire i file, creare GeoJSON/JSON e aggiornare l'indice, quindi `python3 tools/genera-pagine-sentieri.py` per le schede. Non collegare segmenti GPX distinti.

I punti d'acqua, i parcheggi e gli altri punti d'interesse sono caricati da `data/poi.geojson` come Feature GeoJSON di tipo `Point`.

Ogni feature deve avere:

- `properties.nome`: testo non vuoto.
- `properties.categoria`: `acqua`, `parcheggio`, `interesse`, `natura`, `borgo`, `barbecue` o `ristoro`.
- `geometry.coordinates`: `[longitudine, latitudine]`.

Tutte le proprietà seguenti sono opzionali, salvo i vincoli indicati:

- `properties.sezione`: `luoghi` oppure `servizi`; il valore predefinito è `luoghi`.
- `properties.id`: slug stabile in minuscolo, con lettere, numeri e trattini.
- `properties.url`: URL completo `http://` o `https://`.
- `properties.ultima_verifica`: data in formato `YYYY-MM-DD`.
- `properties.potabile`: `true`, `false` o `null`, ammesso solo con categoria `acqua`.
- `properties.orari`: testo libero.
- `properties.consenso_titolare`: `true` oppure `false`, ammesso solo con categoria `ristoro`.
- `properties.borgo`: slug facoltativo del borgo associato a un servizio.
- `properties.descrizione`, `properties.fonte` e `properties.osm`: testo opzionale; `descrizione` è mostrata nel popup.

La categoria `acqua` va riservata alle fontane o ai punti acqua con potabilità esplicitamente documentata o non potabile esplicitamente indicata. `potabile=true` indica acqua potabile verificata; `potabile=false` indica acqua non potabile; `potabile=null` indica stato non verificato e deve restare chiaramente indicato come tale.

I punti `ristoro` sono pubblicati sulla mappa solo quando `consenso_titolare` è esplicitamente `true`. Senza consenso verificato il punto non viene inserito nel dataset visibile né mostrato nelle pagine che leggono i dati.

I punti attuali sono stati ricavati da OpenStreetMap (licenza ODbL 1.0, attribuzione a © OpenStreetMap contributors mostrata sulla mappa e nella pagina Note legali e privacy). Fonte dell'Aquila è classificata come `acqua` con `potabile=false`, secondo la descrizione già presente. Le altre fontane o località non devono cambiare categoria fino a verifica puntuale.

Esempio retrocompatibile, senza nuove proprietà obbligatorie:

```json
{
  "type": "Feature",
  "properties": {
    "nome": "Terminino",
    "categoria": "interesse"
  },
  "geometry": {
    "type": "Point",
    "coordinates": [10.658225, 43.27247]
  }
}
```

Esempio con nuove proprietà opzionali:

```json
{
  "type": "Feature",
  "properties": {
    "nome": "DA VERIFICARE",
    "categoria": "natura",
    "sezione": "luoghi",
    "id": "da-verificare",
    "url": "https://example.invalid/",
    "ultima_verifica": "DA VERIFICARE",
    "orari": "DA VERIFICARE"
  },
  "geometry": {
    "type": "Point",
    "coordinates": [0, 0]
  }
}
```

Nota: nell'esempio sopra è intenzionalmente marcato `DA VERIFICARE`; non va inserito come punto reale.

Validare il file con:

```bash
python3 tools/verifica-poi.py
```

## Copertura mobile

Il livello opzionale **Copertura mobile** usa `data/segnale.geojson`, una FeatureCollection di Point separata dai POI.

Ogni feature deve avere:

- `properties.id`: slug stabile in minuscolo, con lettere, numeri e trattini.
- `properties.qualita`: `assente`, `scarsa` o `buona`.
- `properties.operatore`: `TIM`, `Vodafone`, `WindTre`, `Iliad` oppure `altro`.
- `properties.data_test`: data in formato `YYYY-MM-DD`.
- `properties.note`: testo libero, anche vuoto.
- `geometry.coordinates`: `[longitudine, latitudine]`.

Esempio di schema, da usare solo dopo una rilevazione verificata:

```json
{
  "type": "Feature",
  "properties": {
    "id": "da-verificare",
    "qualita": "scarsa",
    "operatore": "altro",
    "data_test": "YYYY-MM-DD",
    "note": "DA VERIFICARE"
  },
  "geometry": {
    "type": "Point",
    "coordinates": [10.65, 43.27]
  }
}
```

L'esempio non va inserito nel file reale. Il valore `qualita="assente"` è visibile normalmente come gli altri valori e usa un colore distinto.

La ricerca confronta i nomi dei sentieri e dei punti caricati dal sito e, all'invio del modulo, cerca anche luoghi tramite il server dimostrativo [Photon di komoot](https://github.com/komoot/photon#demo-server), basato sui dati OpenStreetMap. Il testo cercato e l'indirizzo IP sono trasmessi al servizio esterno: non inserire dati personali. I risultati esterni sono indicativi e non identificano accessi ufficiali. Il servizio non garantisce disponibilità e può limitare il traffico; per un uso intenso è necessario utilizzare un'istanza propria o un altro servizio adeguato.

## Sentieri e file GPX

- I file pubblicati per il download sono in `sentieri/<id>.gpx`. Sono copie ripulite: creator impostato su “Magona Explorer”, senza autore, copyright, link esterni o altri metadati di provenienza. I punti restano invariati; le quote possono essere aggiunte o aggiornate con la procedura di altimetria descritta più avanti.
- I GPX esportati grezzi vanno in `data/gpx/`, che è ignorata da git: non vanno pubblicati né committati. `tools/genera-dati-sentieri.py` li legge, crea le copie pulite in `sentieri/`, genera `data/trails/<id>.geojson` e `<id>.json` e riscrive `data/trails/index.json`. I dati descrittivi delle singole schede si aggiornano da `data/schede-sentieri.csv` con `tools/importa-schede-sentieri.py`.
- Ogni `<id>.geojson` contiene una sola feature con la geometria originale, senza semplificazione né collegamenti aggiunti. Le coordinate sono `[longitudine, latitudine]` oppure `[longitudine, latitudine, quota]` quando il GPX contiene le quote.
- I metadati curati di `percorso-7-bis` non vengono sovrascritti dal tool. Il 7 Bis mantiene 148 punti, le quote e gli orari originali; la lunghezza geodetica calcolata è circa 2,22 km e la somma non filtrata delle quote produce +63 m / −188 m, valori discordanti e non validati rispetto ai preliminari della scheda (+22 m / −148 m). Difficoltà Blu e tipologia Singletrack restano preliminari; fondo e data di verifica non sono documentati.
- I percorsi senza quote nel GPX (tutti tranne il 7 Bis e, ora, il Percorso 1) usano la lunghezza calcolata con la somma delle distanze geodetiche fra punti consecutivi (Haversine), mentre D+ e D− non sono disponibili finché non viene fornita una tabella di altimetria. Difficoltà e tipologia non sono documentate (indicatori “Non indicata” e “MTB”) e lo stato è “da verificare”.
- Le schede `sentieri/<id>.html` vengono generate da `tools/genera-pagine-sentieri.py` e includono due figure SVG ricavate dal GeoJSON: il disegno del tracciato per tutti i percorsi e, quando tutte le coordinate contengono la quota, il profilo altimetrico con quote grezze non filtrate. Se il GPX non ha quote, al posto del profilo compare un avviso; gli eventuali D+/D− della scheda restano indicati a parte e non vengono interpolati. Per ogni nuovo tracciato verificare comunque provenienza, diritti d'uso e percorribilità.

## Schede dei percorsi (CSV)

- `data/schede-sentieri.csv` raccoglie le informazioni descrittive, una riga per `id`. Il separatore è il punto e virgola; i campi vuoti lasciano invariati i dati già presenti.
- Colonne: `id; distanza_km; salita_m; discesa_m; difficolta; tipologia; tipo_bici; attivita; direzione; visibilita; cani; ebike; fondo; ultima_verifica; descrizione`.
- Distanze e dislivelli accettano virgola o punto (`1,8`, `1.8`, `79 m`); i dislivelli sono salvati come valori positivi. Le attività multiple si separano con `|` (in alternativa con la virgola). Se `descrizione` contiene il punto e virgola, racchiuderla tra virgolette.
- Quando una riga contiene distanza, dislivelli, difficoltà, tipologia o tipo di bici, lo stato della scheda diventa `dichiarato` e la fonte `Scheda del percorso`. I valori restano da verificare sul terreno.
- Flusso di aggiornamento: compilare il CSV, eseguire `python3 tools/importa-schede-sentieri.py`, poi `python3 tools/genera-pagine-sentieri.py`. `tools/genera-dati-sentieri.py` conserva i dati della scheda quando rigenera i JSON dai GPX.
- Dopo aver rigenerato le schede, eseguire `python3 tools/verifica-traduzioni.py`: segnala i testi nuovi non ancora presenti nel catalogo inglese `i18n/en.js`.
- Se il GPX non contiene quote ma la scheda riporta salita e discesa, la pagina mostra i valori della scheda con l'indicazione “(scheda)” e ricorda che non sono verificati sul terreno.

## Altimetrie per punto

- Per generare il profilo altimetrico serve una quota per ogni punto della traccia. Salvare una tabella in `data/altimetrie/<id>.tsv` (oppure `.csv`) con le colonne `latitude`, `longitude` e `altitude (m)`; le altre colonne vengono ignorate.
- `python3 tools/importa-altimetrie.py` abbina i punti per coordinate, aggiunge o sostituisce gli elementi `<ele>` nei GPX di `sentieri/` e non modifica il file se trova punti senza quota.
- Poi eseguire `python3 tools/genera-dati-sentieri.py` (ricalcola GeoJSON, lunghezza e D+/D−) e `python3 tools/genera-pagine-sentieri.py` (rigenera le schede con il profilo).
- `data/altimetrie/percorso-1.tsv` è l'esempio già applicato; il 7 Bis contiene già le quote nel GPX.
- Le quote sono usate così come fornite, senza filtro: profilo e D+/D− calcolati possono differire dai totali dichiarati nella scheda. Sono necessari i valori punto per punto; i soli totali di salita e discesa non bastano per disegnare la curva.

## Cartografia e sviluppo locale

La pagina utilizza MapLibre GL JS 6.17.0 (modulo ESM) con gli stili Liberty, Positron e Satellite. Liberty e Positron usano la cartografia di [OpenFreeMap](https://openfreemap.org/), con attribuzione a OpenFreeMap, OpenMapTiles e OpenStreetMap mostrata sulla mappa. Lo stile Satellite usa le immagini e la cartografia di riferimento di [Esri](https://www.esri.com/) (ArcGIS World Imagery, World Transportation e World Boundaries and Places), con attribuzione a Esri, Maxar ed Earthstar Geographics mostrata sulla mappa. La vista è limitata all'area della Magona e dintorni (`maxBounds` 10.30–11.00 E, 43.00–43.50 N; zoom minimo 10) e non mostra copie del mondo, così la mappa resta locale. Il rilievo 3D opzionale usa i [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (dati Mapzen/Tilezen, formato terrarium), con esagerazione regolabile; le tile di quota sono limitate all'area della Magona e dintorni, quindi fuori da lì il rilievo non viene caricato. Il modello è indicativo e non va usato per misurazioni o navigazione. Fuori dallo schermo intero lo zoom con rotellina richiede Ctrl/⌘ (o due dita su touch), così la pagina può scorrere; in schermo intero lo zoom è libero. La mappa include scala metrica, pulsante posizione (geolocalizzazione richiesta solo su iniziativa dell'utente e non salvata) e guida in tre passi accessibile dal pulsante “?”.

La pagina `privacy.html` contiene note legali, informativa privacy, cookie/memoria locale, disclaimer e crediti (OpenStreetMap/ODbL, OpenFreeMap, Esri per la mappa satellitare, Open-Meteo, MapLibre, Terrain Tiles, Photon). Va mantenuta aggiornata se cambiano servizi o fornitori.


Per provare il sito in locale, dalla cartella principale eseguire `python3 -m http.server 8000` e aprire `http://localhost:8000/mappa.html`. L'apertura diretta con `file://` può impedire il caricamento dei dati GeoJSON e JSON.
