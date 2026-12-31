# CarinaFitCards sul telefono (Android)

App web installabile (PWA): si apre in Chrome, si aggiunge alla schermata Home e funziona anche senza rete.
Dalla 2.0 può essere **collegata al PC**: clienti, schede, catalogo, protocolli e proposte sono gli stessi sul PC e sul telefono.
Senza collegamento resta il modo di prima, con i file su Drive.

## App collegata (2.0, con il programma 0.13 o successivo)

1. **Preparazione, una volta sola**: PC › Impostazioni › Telefono › «Prepara il collegamento». La finestra guida nella creazione
   del «ponte», un piccolo programma Google Apps Script (`app\ponte`) nell'account Google dell'istruttrice. È gratuito.
2. **Collegare un telefono**: sul PC «Collega un telefono»; nell'app ☰ › «Collega al PC» › «Inquadra il codice» e tocca «Collega».
   Il codice vale 15 minuti e per un telefono. Va inquadrato da dentro l'app: aperto in un altro browser, i dati resterebbero lì.
3. **Uso**: ogni modifica fatta sul telefono parte da sola appena c'è rete; quelle del PC arrivano da sole.
   Le modifiche del telefono le registra un PC con il programma aperto: se i PC sono spenti, restano in attesa e non si perdono.
   **PDF** (dalla 2.1, con il programma 0.16 o successivo): «Crea il PDF» apre la scheda impaginata come sul PC; «Salva o stampa il PDF» ›
   «Salva come PDF». Funziona anche senza rete e con il PC spento. Il PDF resta sul telefono: non entra nell'archivio dei PDF del PC.
   Le schede con progressioni le stampa il PC (l'app scrive il motivo), come prima: dopo circa un minuto «Apri il PDF» o «Condividi il PDF».
4. **Stessa scheda cambiata da due parti**: si tengono entrambe le versioni, con un avviso.
5. **Telefono perso**: Impostazioni › Telefono › «Scollega». I dati dei clienti si tolgono dal telefono appena l'app torna in rete.

Dati dei clienti sul telefono: di base solo nome e cognome. Le note iniziali e finali delle schede arrivano sul telefono (servono per il PDF). Limitazioni funzionali e note del cliente restano sul PC,
salvo scelta diversa in Impostazioni › Telefono. L'app pubblicata non contiene dati di clienti né chiavi.
Prova con dati inventati: `python -I app\test\prova_telefono.py <cartella nuova>`.

## Come si usa senza collegamento
1. **Catalogo sul telefono** (la prima volta e quando cambia il catalogo)
   - PC: CarinaFitCards › Impostazioni › Telefono › «Esporta il catalogo per il telefono».
     Il file `catalogo-per-telefono.cfc.json` finisce in `Il mio Drive\CarinaFitCards-telefono`.
     Contiene esercizi, icone, protocolli, colori degli elastici e i codici dei clienti attivi (mai nomi o contatti).
   - Facoltativo: «Includi l'ultima scheda di ogni cliente attivo» (spento di base). Passano da Drive gli esercizi con il solo codice,
     senza indicazioni iniziali e note finali; nome e cognome del cliente, email e telefoni vengono tolti dai testi.
   - Telefono: menu ☰ › «Aggiorna catalogo» › scegli il file da Drive. Dopo 30 giorni l'app ricorda di aggiornarlo.
2. **Scheda sul telefono**: «+ Nuova scheda» (vuota, da un modello, da un protocollo, dall'ultima scheda di un cliente).
   - «+ Esercizio»: catalogo con icone, filtri, Recenti e Preferiti (☆). Un tocco sul nome aggiunge, uno sull'icona mostra i dettagli.
   - «Altro»: esercizio nuovo, sezione, gruppo numerato, riga libera, riga vuota.
   - Tocca una riga per dosaggio rapido, colore dell'elastico e note; ‹ › passano alla riga vicina; «+ Dopo» inserisce in quel punto.
   - Trascina ⠿ per spostare; scorri la riga a sinistra per toglierla; «Seleziona» per dare lo stesso dosaggio a più esercizi.
   - Cliente: il codice o un riferimento senza cognome. L'etichetta che dai a un codice (✎) resta solo sul telefono.
   - «Salva come modello»: la scheda, senza cliente, si ritrova in Modelli.
3. **Nota veloce**: appunti scritti o dettati (microfono della tastiera). Sul PC diventano una scheda con «Importa bozza».
4. **Invia**: si apre la condivisione di Android: scegli **Drive** e la cartella **CarinaFitCards-telefono**.
   I file sono `scheda_….cfc.txt` e `nota_veloce_….cfc.txt` (contenuto JSON; .txt perché Chrome per Android non condivide file .json).
   L'app non può sapere se il file è stato davvero salvato: se non lo è, «Non l'ho salvata» o «Segna come non inviata».
5. **PC**: Scheda › «+ Nuova scheda da…» › «Dal telefono (Google Drive)».
   - La scheda si apre pronta da completare e stampare. Se era già stata importata e salvata, si sceglie tra aggiornarla e crearne una nuova.
   - Gli esercizi nuovi vanno in Proposte IA, da approvare prima che entrino nel catalogo.
   - La nota chiede il cliente (per oscurarne il nome) e passa all'IA; si archivia solo quando l'analisi parte.
   - I file importati, con gli invii precedenti della stessa scheda, passano nella sottocartella `importate`.
   - Senza Google Drive per desktop: scarica il file da drive.google.com e usa «Scegli un file…».
6. **Copia di sicurezza**: menu ☰ › «Copia di sicurezza» salva schede e note in un file; «Ripristina una copia» le rimette (le etichette dei clienti non sono nella copia).

La cartella `CarinaFitCards-telefono` il programma la trova da solo in Google Drive per desktop
(`<disco>:\Il mio Drive` o `My Drive`) e la crea se manca. Si può indicare a mano in Impostazioni › Telefono.

## Pubblicazione (una volta sola)

Per installarla sul telefono l'app deve stare su un sito **https**. Nella cartella pubblicata ci sono solo i file
dell'app: **nessun catalogo e nessun dato di clienti** (il catalogo arriva dal file su Drive).

File da pubblicare (tutti quelli di `app\mobile` tranne questo LEGGIMI):
`index.html, app.js, nuvola.js, schermate.js, style.css, sw.js, manifest.webmanifest, icona.svg, icona-192.png, icona-512.png,
stampa.html, stampa.js, stampa-modelli.js, stampa-pagina.js` e la cartella `font`

### GitHub Pages (gratuito)
1. Crea un account su github.com (se non c'è).
2. «New repository», nome per esempio `carinafitcards-telefono`, **Public**, crea.
3. «Add file › Upload files»: trascina i file e la cartella `font`, «Commit changes».
4. Settings › Pages › Source: «Deploy from a branch», Branch: `main`, cartella `/ (root)`, Save.
5. Dopo 1–2 minuti l'indirizzo è `https://<nome-utente>.github.io/carinafitcards-telefono/`.

### Sul telefono
Apri l'indirizzo in **Chrome** › menu ⋮ › «Installa app» (o «Aggiungi a schermata Home»).
Da quel momento si apre dall'icona, anche senza rete.

### Aggiornare l'app
Sostituisci i file cambiati nel repository («Add file › Upload files») e aumenta sempre `VERSIONE` in `sw.js` (es. `cfc-tel-1.2.1`)
e `VERSIONE_APP` in `app.js`: alla prima apertura con la rete l'app scarica la versione nuova e propone «Aggiorna».
Le schede salvate sul telefono restano. Dalla 1.0 alla 1.2 cambiano `index.html`, `app.js`, `style.css` e `sw.js`.
Prima aggiorna il PC (0.9.2 o successiva), poi il telefono: versioni più vecchie del PC non vedono le note veloci.

## Prova sul PC
Con CarinaFitCards aperto: `http://127.0.0.1:8765/m/` in Edge (F12 › modalità dispositivo per vederla come su un telefono).
Qui l'installazione e il funzionamento senza rete non si attivano (servono https).

## Note tecniche
- Stampa: `stampa.js` rifà in JavaScript le impaginazioni di `stampa.py`; `stampa-modelli.js` è generato da lì. Se cambia `stampa.py`:
  `python -I app\test\estrai_modelli.py app\stampa.py > app\mobile\stampa-modelli.js` (da cmd), poi `python -I app\test\test_stampa_telefono.py app\mobile`.
  Nella griglia Selawik sostituisce Nirmala UI, che c'è solo su Windows. Font con licenza SIL OFL (cartella `font`).
- Dati sul telefono: schede, note, preferiti ed etichette in `localStorage` (chiave `cfc_tel_v1`), catalogo e icone in IndexedDB (`cfc_tel`). Cancellando i dati di Chrome per quel sito si perdono
  le schede non ancora salvate su Drive.
- Formato del file di scambio: `{"formato": "carinafitcards-scheda", "versione_formato": 1, "scheda": {id_telefono, titolo, cliente, rif_cliente,
  versione, note_iniziali, note_generali, voci: [...]}}`; voci come nella Scheda del PC (`tipo`: esercizio, sezione, gruppo,
  testo, vuota). Lato PC: `server.py` › sezione «telefono», test in `test_server.py` › `test_telefono` e `test_telefono_092`.
- Nota: `{"formato": "carinafitcards-nota", "nota": {id_telefono, titolo, cliente, rif_cliente, testo}}`. `id_telefono` è lo stesso a ogni invio.
