# CarinaFitCards sul telefono (Android)

App web installabile (PWA): si apre in Chrome, si aggiunge alla schermata Home e funziona anche senza rete.
Serve per **preparare** una scheda in sala o fuori; la scheda si **finisce e si stampa sul PC**.

## Come si usa

1. **Catalogo sul telefono** (la prima volta e quando cambia il catalogo)
   - PC: CarinaFitCards › Impostazioni › Telefono › «Esporta il catalogo per il telefono».
     Il file `catalogo-per-telefono.cfc.json` finisce in `Il mio Drive\CarinaFitCards-telefono`.
   - Telefono: menu ☰ › «Aggiorna catalogo» › scegli il file da Drive.
2. **Scheda sul telefono**: «+ Nuova scheda», poi «+ Esercizio» (catalogo con ricerca tollerante) e «+ Altro»
   (esercizio nuovo, sezione, gruppo numerato, riga libera, riga vuota). Tocca una riga per dosaggio, note, spostamenti.
   Cliente: solo il codice (C012) o un riferimento senza cognome.
3. **Salva su Drive**: si apre la condivisione di Android: scegli **Drive** e la cartella **CarinaFitCards-telefono**.
   Il file è `scheda_<titolo>_<data>.cfc.txt` (contenuto JSON; .txt perché Chrome per Android non condivide file .json).
4. **PC**: Scheda › «+ Nuova scheda da…» › «Dal telefono (Google Drive)» › scegli la scheda.
   - Si apre nella Scheda, pronta da completare e stampare.
   - Gli esercizi nuovi vanno in Proposte IA (con «Dal telefono»), da approvare prima che entrino nel catalogo.
   - Il file importato passa nella sottocartella `importate`.
   - Senza Google Drive per desktop: scarica il file da drive.google.com e usa «Scegli un file…».

La cartella `CarinaFitCards-telefono` il programma la trova da solo in Google Drive per desktop
(`<disco>:\Il mio Drive` o `My Drive`) e la crea se manca. Si può indicare a mano in Impostazioni › Telefono.

## Pubblicazione (una volta sola)

Per installarla sul telefono l'app deve stare su un sito **https**. Nella cartella pubblicata ci sono solo i file
dell'app: **nessun catalogo e nessun dato di clienti** (il catalogo arriva dal file su Drive).

File da pubblicare (tutti quelli di `app\mobile` tranne questo LEGGIMI):
`index.html, app.js, style.css, sw.js, manifest.webmanifest, icona.svg, icona-192.png, icona-512.png`

### GitHub Pages (gratuito)
1. Crea un account su github.com (se non c'è).
2. «New repository», nome per esempio `carinafitcards-telefono`, **Public**, crea.
3. «Add file › Upload files»: trascina gli 8 file, «Commit changes».
4. Settings › Pages › Source: «Deploy from a branch», Branch: `main`, cartella `/ (root)`, Save.
5. Dopo 1–2 minuti l'indirizzo è `https://<nome-utente>.github.io/carinafitcards-telefono/`.

### Sul telefono
Apri l'indirizzo in **Chrome** › menu ⋮ › «Installa app» (o «Aggiungi a schermata Home»).
Da quel momento si apre dall'icona, anche senza rete.

### Aggiornare l'app
Sostituisci i file cambiati nel repository e aumenta `VERSIONE` in `sw.js` (es. `cfc-tel-1.0.1`):
il telefono prende la versione nuova alla prima apertura con la rete. Le schede salvate sul telefono restano.

## Prova sul PC
Con CarinaFitCards aperto: `http://127.0.0.1:8765/m/` in Edge (F12 › modalità dispositivo per vederla come su un telefono).
Qui l'installazione e il funzionamento senza rete non si attivano (servono https).

## Note tecniche
- Dati sul telefono: `localStorage` del sito (chiave `cfc_tel_v1`). Cancellando i dati di Chrome per quel sito si perdono
  le schede non ancora salvate su Drive.
- Formato del file di scambio: `{"formato": "carinafitcards-scheda", "versione_formato": 1, "scheda": {titolo, cliente, rif_cliente,
  versione, note_iniziali, note_generali, voci: [...]}}`; voci come nella Scheda del PC (`tipo`: esercizio, sezione, gruppo,
  testo, vuota). Lato PC: `server.py` › sezione «telefono», test in `test_server.py` › `test_telefono`.
