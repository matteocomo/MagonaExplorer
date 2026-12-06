# Magona Explorer

**La guida pratica alla Macchia della Magona, da consultare prima e durante l’uscita in mountain bike.**

🌐 **Sito online:** https://magonaexplorer.it
📦 **Repository:** https://github.com/matteocomo/MagonaExplorer

Magona Explorer è uno strumento gratuito, senza account e senza app da installare: apri il sito dal browser, anche da smartphone, e trovi in un unico posto mappa dei sentieri, schede dei percorsi, meteo, stato del terreno, punti utili e regole di sicurezza.

> Progetto indipendente e non ufficiale. Le informazioni sono indicative: prima di partire verifica sempre segnaletica, divieti, ordinanze e condizioni reali sul posto.

## A cosa serve

- **Organizzare un’uscita** nella Macchia della Magona, scegliendo i percorsi in base a difficoltà, lunghezza e dislivello.
- **Orientarti** con la mappa interattiva, i tracciati e i punti d’interesse.
- **Capire il terreno** con il meteo recente e l’indice orientativo di umidità/fango.
- **Trovare servizi e punti utili** vicino ai sentieri.
- **Consultare le indicazioni di sicurezza** e i rimandi alle fonti ufficiali.

## Come usare il sito

### Home
La home offre un riepilogo del meteo in Magona e i collegamenti principali:
- **Esplora il territorio** apre la mappa interattiva;
- **Mappa interattiva**, **Catalogo sentieri**, **Luoghi**, **Servizi e punti utili**, **Regolamento e sicurezza** portano alle sezioni dedicate;
- il pulsante **Meteo completo e stato del terreno** apre la pagina meteo dettagliata.

### Mappa
- **Cerca** un sentiero, un punto d’interesse, un comune o un luogo con il campo di ricerca.
- **Scegli la mappa di base** da *Aspetto e informazioni*: Magona (grafica personalizzata DEMO per MTB, con bosco, vie, accessi bici, scala MTB e dettagli altimetrici), Liberty (standard), Positron (più chiara) o Satellite (immagini aeree con strade ed etichette).
- **Attiva il rilievo 3D** per vedere il terreno in rilievo; è disponibile solo nell’area della Magona e dintorni.
- **Mostra o nascondi i livelli**: sentieri, punti acqua, parcheggi, punti d’interesse.
- Attiva **Copertura mobile** per consultare test di segnale separati dai POI. Il file è inizialmente vuoto e i punti, quando aggiunti, indicano qualità, operatore, data e frase “Indicativo, può variare”.
- **Clicca o tocca un sentiero** per evidenziarlo e aprire la scheda; clicca un marcatore per il popup del punto. Cliccare di nuovo lo stesso marcatore chiude il popup.
- Usa il pulsante della **posizione** per centrare la mappa sulla tua posizione (la posizione non viene salvata).
- **Espandi la mappa** a schermo intero per più spazio; “Ritorna alla vista iniziale” ripristina l’inquadratura.
- **Salva la mappa offline** con il pulsante della freccia: tessere, stili, caratteri, sentieri e punti dell’area visibile vengono conservati nella cache del browser per l’uso senza connessione. Premi di nuovo il pulsante per svuotare la cache. Servono HTTPS (o `localhost`) e un browser con service worker.
- **Tieni lo schermo acceso** con il pulsante del sole: usa la Screen Wake Lock API, dove il browser la supporta.
- Fuori dallo schermo intero lo zoom con rotellina richiede `Ctrl`/`⌘` (o due dita su touch); in schermo intero è libero.

### Sentieri
- Il **Catalogo sentieri** mostra le schede con difficoltà, lunghezza calcolata, tipologia e descrizione.
- Ogni percorso ha una **pagina dedicata** con dati tecnici, tracciato, profilo altimetrico (dove disponibile) e link per scaricare il **GPX**.
- Le tracce servono a farsi un’idea del percorso: non certificano condizioni, accessi o percorribilità attuali.

### Meteo e stato del terreno
- La pagina **Meteo** mostra condizioni attuali, previsioni orarie e giornaliere.
- L’**indice del terreno** stima quanto il fondo possa essere umido o fangoso in base alla pioggia recente e ad altri dati: è un’indicazione, non una misura del fango reale.
- I dati arrivano da Open-Meteo e possono essere riutilizzati dalla cache per evitare richieste ripetute. Il pulsante “Aggiorna” può essere limitato per qualche istante se hai appena aggiornato.

### Luoghi
- La pagina **Luoghi** legge `data/poi.geojson` e mostra i punti della sezione `luoghi`, raggruppati per natura, borgo e interesse.
- È possibile filtrare per categoria e aprire ogni scheda sulla mappa tramite `mappa.html?poi=<id>`.
- Le schede mostrano descrizione, fonte, ultima verifica e eventuale URL ufficiale. I dati mancanti sono segnalati come “DA VERIFICARE”.

### Servizi
- La pagina **Servizi** legge i punti della sezione `servizi` dalle categorie acqua, parcheggio, barbecue e ristoro.
- Per l’acqua mostra potabilità sì/no/non verificata; per tutti i servizi mostra orari quando disponibili, fonte e ultima verifica.
- I punti `ristoro` vengono mostrati solo con `consenso_titolare: true`.
- Le schede borgo possono filtrare i servizi usando `servizi.html?borgo=<slug>`.

### Regolamento e sicurezza
- La pagina è organizzata in sezioni ancorate: comportamento e precedenze, ambiente e rifiuti, caccia, incendi, condizioni e stagionalità, emergenze, senza segnale, fonti ufficiali e disclaimer.
- Ogni regola specifica indica Fonte e Ultimo aggiornamento; i dati ufficiali non verificati restano marcati “DA VERIFICARE”.
- La sezione “Senza segnale” collega il livello Copertura mobile della mappa tramite `mappa.html?layer=segnale`.
- **Note legali e privacy** spiega quali servizi esterni vengono contattati e come vengono trattati i dati.

### Smartphone e tablet
Il sito è responsive. Per un uso più comodo: espandi la mappa, usa due dita per spostarti e ingrandire, salva la mappa visibile per l’uso offline e attiva lo schermo sempre acceso durante l’escursione. Tieni il telefono in verticale per leggere le schede.

## Prima di partire

- Controlla **meteo e stato del terreno**, ma non fidarti solo della stima: guarda il cielo e chiedi informazioni sul posto.
- Verifica **divieti, chiusure, periodi di caccia, rischio incendi e ordinanze** presso Comune, Regione e ente gestore.
- Scarica il **GPX** e tieni una traccia alternativa; se vuoi usare la mappa senza rete, attiva prima “Mappa offline” dall’area visibile. Meteo e ricerca luoghi richiedono una connessione.
- Porta **acqua**, kit di riparazione, telefono carico e protezioni. Valuta le tue capacità e l’attrezzatura.
- Rispetta pedoni, cavalli, fauna e segnaletica; resta sui sentieri e non lasciare rifiuti.
- In caso di emergenza chiama il **112**.

## Affidabilità dei dati

- **Sentieri**: le tracce derivano da GPX e dati curati del progetto. Non sono certificate e le condizioni cambiano con stagioni, lavori, pioggia e frequentazione.
- **Meteo e terreno**: i dati arrivano da Open-Meteo; l’indice del terreno è una stima orientativa, non una rilevazione sul campo.
- **Punti d’interesse**: derivano in parte da OpenStreetMap e possono essere incompleti o non aggiornati. La presenza di un punto sulla mappa non garantisce accesso o potabilità.
- **Cartografia**: mappe vettoriali e satellite sono fornite da servizi esterni; l’attribuzione è mostrata sulla mappa e nella pagina Note legali.
- Il sito **non è uno strumento di navigazione certificato**: non usarlo come unico riferimento per orientarti.

## Lingue

Il sito è disponibile in italiano e in inglese. L'inglese non usa widget di traduzione automatica: i testi sono tradotti a mano nel catalogo `i18n/en.js`, indicizzato dal testo italiano di partenza (lo stesso criterio di gettext). Il runtime `js/i18n.js` applica il catalogo, aggiorna `<html lang>`, titolo e meta description, formatta numeri e date e traduce anche i contenuti creati da JavaScript (mappa, meteo, stato del terreno, catalogo sentieri) e le pagine generate delle schede. Le regole in fondo al catalogo coprono i testi composti dai dati, come nomi dei percorsi, difficoltà e note tecniche.

- Per condividere una pagina in inglese aggiungere `?lang=en` all'indirizzo (ad esempio `mappa.html?lang=en`); il selettore IT/EN nell'intestazione ricorda la scelta in `localStorage` (`magona_lang_v1`) e mantiene la lingua nei collegamenti interni.
- L'inglese richiede JavaScript: i messaggi `<noscript>` sono bilingui.
- Dopo aver modificato testi, schede o dati, rigenerare le pagine dei sentieri con `python3 tools/genera-pagine-sentieri.py` e controllare la copertura con `python3 tools/verifica-traduzioni.py`. Il controllo elenca le voci mancanti ed esce con errore se ce ne sono; `--elenco` mostra tutti i testi raccolti. Una traduzione mancante non blocca il sito: quel testo resta in italiano.
- Per aggiungere un'altra lingua serve un catalogo sullo stesso modello (ad esempio `i18n/fr.js`), da registrare in `js/i18n.js`.

## Segnalazioni

Hai trovato un errore, una traccia non percorribile, un’attribuzione mancante o un problema di accessibilità? Apri una segnalazione su GitHub:

https://github.com/matteocomo/MagonaExplorer/issues

Per le questioni di privacy e i contatti ufficiali fai riferimento alla pagina **Note legali e privacy** del sito.

## Per chi vuole riusare il progetto

Il sito è un progetto statico (HTML/CSS/JavaScript) senza backend né build: può essere usato come base o modello per altre guide locali, cambiando dati, testi e stili.

- Avvio locale: dalla cartella del progetto `python3 -m http.server 8000`, poi apri `http://localhost:8000/`.
- Il set icone del sito è in `assets/favicon/` (favicon SVG, ICO, PNG, apple-touch-icon e `site.webmanifest`), collegato nell'`<head>` di ogni pagina: se cambi nome o colori del progetto, sostituisci i file, aggiorna il manifest e i riferimenti nelle pagine.
- I dati dei sentieri e le pagine delle schede si rigenerano con gli script in `tools/` (Python 3, sola libreria standard). Il flusso completo è descritto in [`data/README.md`](data/README.md).
- La mappa usa MapLibre GL JS, OpenFreeMap/OpenStreetMap, Esri per il satellite, Open-Meteo, Photon e i Terrain Tiles AWS. La modalità offline usa il service worker `sw.js` e la Cache Storage del browser.
- Prima di riutilizzare dati, tracce GPX o immagini, verifica provenienza, diritti e licenze.

## Attribuzioni

- **Cartografia vettoriale**: OpenFreeMap © OpenMapTiles; dati © OpenStreetMap contributors (ODbL 1.0).
- **Satellite**: immagini e cartografia di riferimento © Esri, Maxar, Earthstar Geographics.
- **Meteo**: Open-Meteo.com (CC BY 4.0).
- **Ricerca luoghi**: Photon di komoot su dati OpenStreetMap.
- **Rilievo 3D**: Terrain Tiles on AWS (Mapzen/Tilezen).
- **Libreria mappa**: MapLibre GL JS.

Il sito non usa cookie, analytics o profilazione. Usa solo `localStorage` per la cache meteo e lo stato dell’ultima richiesta. I dettagli su servizi esterni e privacy sono in `privacy.html`.

## Licenza

Il progetto è pubblicato per la consultazione e l’uso dello strumento. **Non è inclusa una licenza esplicita per il riuso del codice e dei contenuti**: se vuoi riutilizzare il progetto, apri una issue per concordare licenza e attribuzione. I dati di terzi restano soggetti alle licenze dei rispettivi fornitori; le tracce GPX sono pubblicate a scopo informativo e i diritti restano dei rispettivi titolari.

## Stato del progetto

Progetto indipendente, non ufficiale, gratuito e senza fini di lucro, non affiliato a enti, parchi o amministrazioni. Contenuti e funzionalità possono cambiare; per errori e miglioramenti usa le segnalazioni su GitHub.
