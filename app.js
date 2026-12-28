"use strict";
/* CarinaFitCards per il telefono: prepara una scheda (catalogo con le icone, modelli, protocolli) o una nota veloce
   e la invia su Google Drive come file di scambio; sul PC: «+ Nuova scheda da… › Dal telefono».
   Schede, note e preferenze stanno in localStorage, il catalogo con le icone in IndexedDB.
   Nei file inviati niente nomi di clienti: solo il codice (C012) o un riferimento. Le etichette dei clienti
   («C012 = Maria») restano sul telefono e non finiscono mai in nessun file.
   Dalla 2.0, se il telefono è collegato al PC, dati e modifiche passano da soli: nuvola.js (collegamento) e schermate.js. */
const VERSIONE_APP = "2.0.1";
const FORMATO_SCHEDA = "carinafitcards-scheda", FORMATO_CATALOGO = "carinafitcards-catalogo", FORMATO_NOTA = "carinafitcards-nota", FORMATO_COPIA = "carinafitcards-copia";
const VERSIONE_FORMATO = 1, CHIAVE = "cfc_tel_v1", CARTELLA = "CarinaFitCards-telefono", GIORNI_CATALOGO = 30;
const VERSIONI = [["", "Come da cliente"], ["illustrata", "Illustrata"], ["testuale", "Solo testo"], ["tabellare", "Tabella"]];

const $ = id => document.getElementById(id);
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function split(v) { return String(v || "").split(",").map(s => s.trim()).filter(Boolean); }
function due(n) { return String(n).padStart(2, "0"); }
function copia(x) { return JSON.parse(JSON.stringify(x)); }
function nuovoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, "0"); }
function adesso() { const d = new Date(); return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()) + " " + due(d.getHours()) + ":" + due(d.getMinutes()) + ":" + due(d.getSeconds()); }
function dataIt(s) { const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d:\d\d))?/.exec(s || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] + (m[4] ? " " + m[4] : "") : ""; }
function giorniDa(s) { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ""); return m ? Math.floor((Date.now() - new Date(+m[1], m[2] - 1, +m[3])) / 864e5) : 0; }
function slug(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "scheda"; }
function quanti(n, uno, tanti) { return n + " " + (n === 1 ? uno : tanti); }

/* catalogo e icone: troppo grandi per localStorage */
const Archivio = {
  apri() {
    return this._db || (this._db = new Promise((ok, no) => {
      const r = indexedDB.open("cfc_tel", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    }));
  },
  async leggi(k) { const db = await this.apri(); return new Promise((ok, no) => { const r = db.transaction("kv").objectStore("kv").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async scrivi(k, v) { const db = await this.apri(); return new Promise((ok, no) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); },
};

const T = {
  d: { schede: [], note: [], recenti: [], preferiti: [], etichette: {}, tema: "", senzaGuida: false, ultimaCopia: "" },
  cat: null,           // catalogo esportato dal PC
  sel: -1,             // ultima riga toccata (evidenziata)
  ins: null,           // punto di inserimento scelto (null = in fondo)
  multi: null,         // righe selezionate (Set di voci) in modalità selezione
  tab: "schede",
  f: { q: "", pos: "", att: "", dist: "", tab: "tutti", mostra: 60 },

  /* ---------- dati sul telefono ---------- */
  async carica() {
    let grezzo = null;
    try {
      grezzo = localStorage.getItem(CHIAVE);
      const j = JSON.parse(grezzo || "null");
      if (j && Array.isArray(j.schede)) this.d = Object.assign(this.d, j);
    } catch (_) { try { if (grezzo) localStorage.setItem(CHIAVE + "_illeggibile", grezzo); } catch (_) {} }
    try { this.cat = (await Archivio.leggi("catalogo")) || null; } catch (_) {}
    if (this.d.catalogo) {   // fino alla 1.0 il catalogo stava qui: lo sposto
      if (!this.cat) this.cat = this.d.catalogo;
      try { await Archivio.scrivi("catalogo", this.cat); delete this.d.catalogo; this.salvaOra(); } catch (_) {}
    }
    this.indice();
  },
  indice() { this._idx = new Map(((this.cat && this.cat.esercizi) || []).map(e => [e.codice, e])); },
  salva() { clearTimeout(this._t); this._t = setTimeout(() => this.salvaOra(), 250); },
  salvaOra() {
    clearTimeout(this._t);
    if (this._riparte) return;
    try { const t = JSON.stringify(this.d); if (t !== localStorage.getItem(CHIAVE)) { localStorage.setItem(CHIAVE, t); this._segno = this.segno(nuovoId()); } }
    catch (e) { this.avviso("Memoria del telefono piena: elimina qualche scheda vecchia.", true); }
  },
  scheda(id) { return this.d.schede.find(s => s.id === id); },
  nota(id) { return this.d.note.find(n => n.id === id); },
  esercizio(cod) { return (cod && this._idx && this._idx.get(cod)) || null; },
  toccata(s) { s.modificata = adesso(); this.salva(); },
  tema() {
    const scuro = this.d.tema === "scuro" || (!this.d.tema && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.tema = scuro ? "scuro" : "chiaro";
    document.querySelector('meta[name="theme-color"]').content = scuro ? "#0f1822" : "#173d63";
  },

  /* ---------- icone ---------- */
  icone(e) {
    const I = (this.cat && this.cat.icone) || {};
    return ((e && e.icone) || []).filter(n => I[n]).map(n => "data:image/png;base64," + I[n]);
  },
  icona(e, classe) {
    const L = this.icone(e);
    return '<span class="ico ' + (classe || "") + (L.length > 1 ? " piu-icone" : "") + '" aria-hidden="true">' + (L.length ? '<img src="' + L[L.length - 1] + '" alt="" loading="lazy">' : '<i>–</i>') + '</span>';
  },
  iconeGrandi(e) {
    const L = this.icone(e), et = (e && e.etichette) || [];
    return L.length ? '<div class="grandi">' + L.map((x, i) => '<figure>' + (et[i] ? '<figcaption>' + esc(et[i]) + '</figcaption>' : '') + '<img src="' + x + '" alt=""></figure>').join("") + '</div>' : "";
  },

  /* ---------- navigazione (indirizzo dopo #) ---------- */
  rotta() { const p = (location.hash || "#").slice(1).split("/"); return { vista: p[0] || "home", id: p[1] || "", sotto: p[2] || "" }; },
  vai(h) { if (location.hash !== h) location.hash = h; else this.mostra(); },
  mostra() {
    const r = this.rotta(), s = r.vista === "s" ? this.scheda(r.id) : null, n = r.vista === "n" ? this.nota(r.id) : null;
    $("indietro").hidden = r.vista === "home" || (N.attivo && ["bozze", "cat", "altro"].includes(r.vista));
    this.nav("");
    const chiave = [r.vista, r.id, r.sotto].join("/");
    if (this._vista !== chiave) {
      if (!s || this._scheda !== s.id) { this.sel = -1; this.ins = null; }
      if (this._vista) { $("toast").classList.remove("on"); try { $("toast").hidePopover(); } catch (_) {} }
      this.multi = null; this._vista = chiave; this._scheda = s ? s.id : ""; scrollTo(0, 0);
    }
    if (s && r.sotto === "catalogo") return this.vistaCatalogo(s);
    if (s && r.sotto === "anteprima") return this.vistaAnteprima(s);
    if (s) return this.vistaScheda(s);
    if (n) return this.vistaNota(n);
    if (r.vista === "collega") return this.vistaCollega(r);
    if (N.attivo && this.vistaNuvola(r)) return;
    if (r.vista !== "home") { history.replaceState(null, "", "#"); $("indietro").hidden = true; this._vista = "home//"; }
    this.vistaHome();
  },

  /* ---------- avvisi e finestre ---------- */
  avviso(t, err, azione) {
    const e = $("toast"); e.innerHTML = "<span>" + esc(t) + "</span>"; e.classList.toggle("err", !!err);
    if (azione) { const b = document.createElement("button"); b.className = "btn link"; b.textContent = azione[0]; b.onclick = () => { chiudi(); azione[1](); }; e.appendChild(b); }
    const chiudi = () => { e.classList.remove("on"); try { e.hidePopover(); } catch (_) {} };
    try { e.hidePopover(); } catch (_) {}
    try { e.showPopover(); } catch (_) {}   // sopra anche alle finestre aperte
    e.classList.add("on");
    e.onclick = ev => { if (!ev.target.closest("button")) chiudi(); };   // un tocco sull'avviso lo chiude
    clearTimeout(e._t); e._t = setTimeout(chiudi, (azione && azione[2]) || (err || azione ? 6000 : 2200));
  },
  dialogo(html, opz = {}) {
    const d = $("dlg");
    d.innerHTML = html;
    // la prima cosa con il cursore è il titolo: altrimenti si aprirebbe la tastiera
    const h = d.querySelector("h3"); if (h && !opz.cursore) { h.tabIndex = -1; h.setAttribute("autofocus", ""); }
    return new Promise(res => {
      const chiudi = v => { this._chiudi = null; d.onclick = d.oninput = null; if (d.open) d.close(); res(v); };
      this._chiudi = chiudi;
      d.onclick = e => {
        if (e.target === d) return chiudi(null);   // tocco fuori dalla finestra
        if (opz.click && opz.click(e, chiudi, d) === false) return;
        const b = e.target.closest("[data-chiudi]");
        if (b) chiudi(b.dataset.chiudi === "" ? null : b.dataset.chiudi);
      };
      d.oninput = e => { if (opz.input) opz.input(e, d); };
      d.oncancel = e => { e.preventDefault(); chiudi(null); };
      if (!d.open) d.showModal();
      d.scrollTop = 0;
      for (const t of d.querySelectorAll("textarea.cresce")) this.cresci(t);
      if (opz.cursore) { const c = d.querySelector(opz.cursore); if (c) c.focus(); }
      if (opz.pronto) opz.pronto(d, chiudi);
    });
  },
  cresci(t) { t.style.height = "auto"; t.style.height = Math.max(44, t.scrollHeight + 2) + "px"; },
  async conferma(titolo, testo, si) {
    return (await this.dialogo('<h3>' + esc(titolo) + '</h3><p>' + esc(testo) + '</p><div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button><button class="btn pri" data-chiudi="si">' + esc(si || "Sì") + '</button></div>')) === "si";
  },
  barra(html) {
    let b = $("barra");
    if (!b) { b = document.createElement("div"); b.id = "barra"; b.className = "barra"; document.body.appendChild(b); }
    b.innerHTML = html; b.hidden = !html;
    return b;
  },
  titolo(t) { $("titoloPagina").textContent = t; },

  /* ---------- pagina iniziale ---------- */
  stato(x) {
    if (!x.esportata) return "";
    if (x.esportata < x.modificata) return '<span class="badge">modificata dopo l\'invio</span>';
    return x.modo === "scaricata" ? '<span class="badge nuovo">scaricata: da caricare su Drive</span>' : '<span class="badge ok">inviata</span>';
  },
  nomeCliente(c) {
    if (N.pronto && c) { const k = N.cliente(c); return k ? N.nomeDi(k) || k.codice : c; }
    return c ? c + (this.d.etichette[c] ? " · " + this.d.etichette[c] : "") : "";
  },
  vistaHome() {
    if (N.attivo) this.titolo("Bozze"); else $("titoloPagina").innerHTML = "<b>Carina</b>FitCards";
    const C = this.cat, perData = (a, b) => (b.modificata || "").localeCompare(a.modificata || "");
    const schede = this.d.schede.filter(s => !s.modello).sort(perData), modelli = this.d.schede.filter(s => s.modello).sort((a, b) => a.titolo.localeCompare(b.titolo, "it")), note = [...this.d.note].sort(perData);
    const vecchio = C && giorniDa(C.creato_il) > GIORNI_CATALOGO;
    const avviso = N.attivo ? this.rigaStato() : !C
      ? '<div class="nota"><b>Manca il catalogo degli esercizi.</b><br>Sul PC: Impostazioni › Telefono › «Esporta il catalogo per il telefono». Poi qui tocca «Carica il catalogo» e scegli il file da Drive (cartella ' + CARTELLA + ').<div class="riga-btn"><button class="btn pri" data-az="catalogo">Carica il catalogo</button></div></div>'
      : !C.icone ? '<div class="nota">Il catalogo sul telefono non ha ancora le icone: esportalo di nuovo dal PC e aggiornalo qui.<div class="riga-btn"><button class="btn" data-az="catalogo">Aggiorna catalogo</button></div></div>'
      : vecchio ? '<div class="nota">Il catalogo è di ' + giorniDa(C.creato_il) + ' giorni fa. Se sul PC ci sono esercizi nuovi, aggiornalo.<div class="riga-btn"><button class="btn" data-az="catalogo">Aggiorna catalogo</button></div></div>' : "";
    const rigaScheda = s => {
      const es = s.voci.filter(v => v.tipo === "esercizio"), nuovi = es.filter(v => !v.codice).length;
      return '<button class="scheda-el" data-apri="#s/' + esc(s.id) + '"><b>' + esc(s.titolo || "Senza titolo") + '</b><span>' +
        esc([this.nomeCliente(s.cliente), quanti(es.length, "esercizio", "esercizi"), dataIt(s.modificata)].filter(Boolean).join(" · ")) + '</span>' +
        '<span class="badges">' + (nuovi ? '<span class="badge nuovo">' + quanti(nuovi, "nuovo", "nuovi") + '</span>' : '') + (s.modello ? "" : s.rif || s.prot ? '<span class="badge">modifica da salvare</span>' : this.stato(s)) + '</span></button>';
    };
    const corpo = {
      schede: () => schede.length ? schede.map(rigaScheda).join("") : '<p class="vuoto">' + (N.attivo ? 'Nessuna bozza.<br>Qui restano le schede che stai preparando, finché non le salvi.' : 'Nessuna scheda sul telefono.<br>Tocca «+ Nuova scheda» per iniziare.') + '</p>',
      note: () => note.length ? note.map(n => '<button class="scheda-el" data-apri="#n/' + esc(n.id) + '"><b>' + esc(this.titoloNota(n)) + '</b><span>' + esc([this.nomeCliente(n.cliente), dataIt(n.modificata)].filter(Boolean).join(" · ")) + '</span><span class="badges">' + this.stato(n) + '</span></button>').join("")
        : '<p class="vuoto">Nessuna nota.<br>Una nota veloce raccoglie gli appunti della lezione, scritti o dettati. Sul PC diventa una scheda.</p>',
      modelli: () => modelli.length ? modelli.map(rigaScheda).join("") : '<p class="vuoto">Nessun modello.<br>Apri una scheda e tocca «Salva come modello»: la ritrovi qui e in «+ Nuova scheda».</p>',
    };
    const tab = [["schede", "Schede", schede.length], ["note", "Note", note.length], ["modelli", "Modelli", modelli.length]];
    $("main").innerHTML = avviso + '<div class="seg" role="tablist">' + tab.map(([k, l, n]) => '<button role="tab" data-tab="' + k + '" aria-selected="' + (this.tab === k) + '">' + l + (n ? ' <small>' + n + '</small>' : '') + '</button>').join("") + '</div>' + corpo[this.tab]();
    $("main").oninput = $("main").onchange = null;
    $("main").onclick = e => {
      const a = e.target.closest("[data-apri]"); if (a) return this.vai(a.dataset.apri);
      const t = e.target.closest("[data-tab]"); if (t) { this.tab = t.dataset.tab; return this.vistaHome(); }
      if (e.target.dataset.az === "catalogo") this.aggiornaCatalogo();
    };
    this.barra('<button class="btn" id="nuovaNota">Nota veloce</button><button class="btn pri largo" id="nuova">+ Nuova scheda</button>').onclick = e => {
      if (e.target.id === "nuova") this.nuovaScheda();
      if (e.target.id === "nuovaNota") this.nuovaNota();
    };
  },

  /* ---------- nuova scheda: vuota o da qualcosa di pronto ---------- */
  creaScheda(dati) {
    const s = Object.assign({ id: nuovoId(), titolo: "Scheda di allenamento", cliente: "", versione: "", note_iniziali: "", note_generali: "", voci: [], creata: adesso(), modificata: adesso(), esportata: "" }, dati);
    s.voci = s.voci.map(v => this.completa(v));
    this.d.schede.push(s); this.salvaOra(); this.tab = "schede";
    return s;
  },
  completa(v) {
    if ((v.tipo || "esercizio") !== "esercizio") return copia(v);
    return Object.assign({ tipo: "esercizio", codice: "", nome: "", distretto: "", dettaglio: "", serie: "", ripetizioni: "", recupero: "", note: "", alternativa: "", attenzione: "", colore_elastico: "", sottovoce: false }, copia(v));
  },
  async nuovaScheda() {
    const modelli = this.d.schede.filter(s => s.modello), prot = ((this.cat && this.cat.protocolli) || []).filter(p => (p.fasi || []).length), ult = ((this.cat && this.cat.clienti) || []).filter(c => c.ultima);
    let r = "vuota";
    if (modelli.length || prot.length || ult.length) {
      r = await this.dialogo('<h3>Nuova scheda</h3><button class="scelta" data-chiudi="vuota"><b>Vuota</b><span>Parti da zero.</span></button>' +
        (modelli.length ? '<button class="scelta" data-chiudi="modello"><b>Da un modello</b><span>' + quanti(modelli.length, "modello salvato", "modelli salvati") + ' sul telefono.</span></button>' : '') +
        (prot.length ? '<button class="scelta" data-chiudi="prot"><b>Da un protocollo</b><span>Una fase dei protocolli preparati sul PC.</span></button>' : '') +
        (ult.length ? '<button class="scelta" data-chiudi="ult"><b>Dall\'ultima scheda di un cliente</b><span>La copi e la fai progredire.</span></button>' : '') +
        '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>');
      if (!r) return;
    }
    let s = null;
    if (r === "vuota") s = this.creaScheda({});
    if (r === "modello") {
      const k = await this.dialogo('<h3>Scegli il modello</h3>' + modelli.map(m => '<button class="scelta" data-chiudi="' + esc(m.id) + '"><b>' + esc(m.titolo) + '</b><span>' + quanti(m.voci.filter(v => v.tipo === "esercizio").length, "esercizio", "esercizi") + '</span></button>').join("") + '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>');
      const m = k && this.scheda(k); if (!m) return;
      s = this.creaScheda({ titolo: m.titolo, versione: m.versione, note_iniziali: m.note_iniziali, note_generali: m.note_generali, voci: m.voci });
    }
    if (r === "prot") {
      const k = await this.dialogo('<h3>Scegli il protocollo e la fase</h3>' + prot.map((p, i) => '<p class="gruppo-tit">' + esc(p.nome) + '</p>' + p.fasi.map((f, j) => '<button class="scelta" data-chiudi="' + i + ":" + j + '"><b>' + esc(f.nome || "Fase " + (j + 1)) + '</b><span>' + quanti((f.voci || []).length, "esercizio", "esercizi") + '</span></button>').join("")).join("") + '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>');
      if (!k) return;
      const [i, j] = k.split(":").map(Number), f = prot[i].fasi[j];
      s = this.creaScheda({ titolo: prot[i].nome + (f.nome ? " – " + f.nome : ""), voci: f.voci || [] });
    }
    if (r === "ult") {
      const c = await this.scegliCliente("", true); if (!c) return;
      s = this.daUltima(c);
    }
    if (s) this.vai("#s/" + s.id);
  },
  cliente(cod) { return ((this.cat && this.cat.clienti) || []).find(c => c.codice === cod) || null; },
  daUltima(cod) {
    const c = this.cliente(cod); if (!c || !c.ultima) return null;
    return this.creaScheda({ titolo: c.ultima.titolo, cliente: cod, versione: c.ultima.versione || "", voci: c.ultima.voci || [] });
  },

  /* ---------- cliente: codice, con un'etichetta che resta solo sul telefono ---------- */
  async scegliCliente(attuale, soloUltime) {
    if (N.pronto) return this.scegliClienteNuvola(attuale, soloUltime);
    const C = ((this.cat && this.cat.clienti) || []).filter(c => !soloUltime || c.ultima), E = this.d.etichette;
    const ord = [...C].sort((a, b) => (E[b.codice] ? 1 : 0) - (E[a.codice] ? 1 : 0) || (E[a.codice] || "").localeCompare(E[b.codice] || "", "it") || a.codice.localeCompare(b.codice));
    let q = "";
    for (;;) {
      const lista = () => {
        const L = ord.filter(c => !q || this.norm(c.codice + " " + (E[c.codice] || "")).includes(this.norm(q))).slice(0, 60);
        return L.map(c => '<div class="cli"><button class="scelta" data-chiudi="c:' + c.codice + '"' + (c.codice === attuale ? ' aria-current="true"' : '') + '><b>' + esc(E[c.codice] || c.codice) + '</b><span>' + esc([E[c.codice] ? c.codice : "", c.ultima ? "ultima scheda " + dataIt(c.ultima.data) : ""].filter(Boolean).join(" · ") || "senza etichetta") + '</span></button><button class="btn" data-chiudi="e:' + c.codice + '" aria-label="Etichetta di ' + c.codice + '">✎</button></div>').join("") || '<p class="vuoto">' + (C.length ? "Nessun cliente trovato." : "L'elenco dei codici arriva con il catalogo: aggiornalo dal menu ☰.") + '</p>';
      };
      const r = await this.dialogo('<h3>Cliente</h3><div class="colonna"><input class="inp" id="kq" type="search" placeholder="Cerca codice o etichetta" value="' + esc(q) + '" autocomplete="off">' +
        '<p class="muted small m0">Con ✎ dai un\'etichetta a un codice (es. un nome): resta solo su questo telefono, non va su Drive.</p><div id="kl">' + lista() + '</div>' +
        (soloUltime ? '' : '<label class="fl">Oppure un riferimento libero (senza cognome)<input class="inp" id="kr" value="' + esc(attuale && !/^C\d{3,5}$/.test(attuale) ? attuale : "") + '" placeholder="es. iniziali" autocomplete="off"></label>') +
        '<div class="azioni">' + (attuale ? '<button class="btn" data-chiudi="n:">Nessun cliente</button>' : '') + '<span class="sp"></span><button class="btn" data-chiudi="">Annulla</button>' + (soloUltime ? '' : '<button class="btn pri" id="kok">Usa il riferimento</button>') + '</div></div>', {
        input: (e, d) => { if (e.target.id === "kq") { q = e.target.value; d.querySelector("#kl").innerHTML = lista(); } },
        click: (e, chiudi, d) => { if (e.target.id === "kok") { const v = d.querySelector("#kr").value.trim(); if (!v) { this.avviso("Scrivi il riferimento o scegli un codice.", true); return false; } chiudi("r:" + v); return false; } } });
      if (!r) return null;
      if (r[0] === "e") { await this.etichetta(r.slice(2)); continue; }
      if (r[0] === "n") return { togli: true };
      const v = r.slice(2);
      return /^c\d{3,5}$/i.test(v) ? v.toUpperCase() : v;
    }
  },
  async etichetta(cod) {
    const r = await this.dialogo('<h3>Etichetta di ' + esc(cod) + '</h3><div class="colonna"><label class="fl">Come lo riconosci<input class="inp" id="et" value="' + esc(this.d.etichette[cod] || "") + '" autocomplete="off" maxlength="40"></label><p class="muted small m0">Resta solo su questo telefono.</p><div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button><button class="btn pri" id="etok">Salva</button></div></div>',
      { cursore: "#et", click: (e, chiudi, d) => { if (e.target.id === "etok") { chiudi("=" + d.querySelector("#et").value.trim()); return false; } } });
    if (r === null) return;
    if (r.slice(1)) this.d.etichette[cod] = r.slice(1); else delete this.d.etichette[cod];
    this.salvaOra();
  },
  async cambiaCliente(x, ridisegna) {
    const c = await this.scegliCliente(x.cliente); if (c === null) return;
    x.cliente = typeof c === "object" ? "" : c; this.toccata(x); ridisegna();
    const k = this.cliente(x.cliente);
    if (k && k.ultima && x.voci && !x.voci.length) this.avviso("C'è l'ultima scheda di questo cliente.", false, ["Caricala", () => {
      Object.assign(x, { titolo: k.ultima.titolo, versione: k.ultima.versione || x.versione, voci: (k.ultima.voci || []).map(v => this.completa(v)) }); this.toccata(x); ridisegna();
    }]);
  },

  /* ---------- nota veloce ---------- */
  titoloNota(n) { return (n.testo.trim().split("\n")[0] || "Nota vuota").slice(0, 60); },
  nuovaNota() {
    const n = { id: nuovoId(), testo: "", cliente: "", creata: adesso(), modificata: adesso(), esportata: "" };
    this.d.note.push(n); this.salva(); this.tab = "note"; this.vai("#n/" + n.id);
    setTimeout(() => { const t = $("nTxt"); if (t) t.focus(); }, 80);
  },
  vistaNota(n) {
    this.titolo("Nota veloce");
    $("main").innerHTML = '<div class="card colonna"><button class="campo" id="nCli"><small>Cliente</small><span>' + esc(this.nomeCliente(n.cliente) || "Scegli…") + '</span></button>' +
      '<textarea class="inp nota-txt" id="nTxt" placeholder="Es.&#10;squat alla sedia 3x12 rec 60&#10;ponte glutei 3x15&#10;stretching finale">' + esc(n.testo) + '</textarea>' +
      '<p class="muted small m0">Per dettare usa il microfono della tastiera. Non scrivere nome e cognome. ' + (N.pronto ? 'L\'IA del PC la trasforma in una scheda, senza cambiare esercizi e dosaggi: la ritrovi qui nelle Bozze.' : 'Il file passa da Google Drive. Sul PC la nota diventa una scheda con l\'IA, senza cambiare esercizi e dosaggi.') + '</p></div>' +
      '<div class="riga-btn">' + (n.esportata ? '<button class="btn" id="nNon">Segna come non inviata</button>' : '') + '<button class="btn danger" id="nDel">Elimina nota</button></div>';
    $("main").onchange = null;
    $("main").oninput = e => { if (e.target.id === "nTxt") { n.testo = e.target.value; this.toccata(n); } };
    $("main").onclick = async e => {
      if (e.target.closest("#nCli")) return this.cambiaCliente(n, () => this.vistaNota(n));
      if (e.target.id === "nNon") { n.esportata = ""; this.salva(); this.vistaNota(n); }
      if (e.target.id === "nDel" && (!n.testo.trim() || await this.conferma("Eliminare la nota?", "Viene tolta dal telefono. Se l'hai inviata, il file su Drive resta.", "Elimina"))) { this.d.note = this.d.note.filter(x => x !== n); this.salvaOra(); this.esci(); }
    };
    this.barra('<button class="btn pri largo" id="nInvia">' + (N.pronto ? "Trasforma in scheda" : "Invia al PC") + '</button>').onclick = e => { if (e.target.id === "nInvia") N.pronto ? this.notaInScheda(n) : this.inviaNota(n); };
  },
  esci(h) { history.replaceState(null, "", h || (N.attivo ? "#bozze" : "#")); this.mostra(); },

  /* ---------- scheda ---------- */
  esEsercizio(v) { return v.tipo === "esercizio"; },
  // nei gruppi possono stare esercizi e (schede PHA) blocchi di cardio
  inGruppo(v) { return v.tipo === "esercizio" || v.tipo === "cardio"; },
  dopoGruppo(s, i) { const p = s.voci[i - 1]; return !!p && (p.tipo === "gruppo" || (this.inGruppo(p) && !!p.sottovoce && this.dopoGruppo(s, i - 1))); },
  /* PHA: lettere A, B1, B2… nei giorni con «pha» (stesse regole del PC: app\stampa.py) */
  FORMATI_PHA: [["triset", "Triset", "TRISET"], ["superset", "Superset", "SUPER SET"], ["giantset", "Giant set", "GIANT SET"], ["circuito", "Circuito", "CIRCUITO"]],
  lettera(n) { let s = ""; n++; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; },
  etichettePha(s) {
    const et = {}; let inPha = false, n = 0, grp = null, k = 0;
    s.voci.forEach((v, i) => {
      if (v.tipo === "sezione") { inPha = !!v.pha; n = 0; grp = null; return; }
      if (!inPha) return;
      if (v.tipo === "gruppo") {   // un blocco vuoto non prende la lettera (come nella stampa del PC)
        const p = s.voci[i + 1], pieno = p && this.inGruppo(p) && p.sottovoce;
        grp = pieno ? this.lettera(n++) : null; k = 0; if (pieno) et[i] = grp; return;
      }
      if (this.inGruppo(v) && v.sottovoce && grp && this.dopoGruppo(s, i)) { et[i] = grp + (++k); return; }
      grp = null;
      if (this.inGruppo(v)) et[i] = this.lettera(n++);
    });
    return et;
  },
  inPha(s, i) { for (let j = i; j >= 0; j--) if (s.voci[j].tipo === "sezione") return !!s.voci[j].pha; return false; },
  testoCardio(v) { const d = (v.durata || "").trim(); return [/^\d+$/.test(d) ? d + "'" : d, (v.attivita || "CARDIO").trim().toUpperCase(), (v.note || "").trim()].filter(Boolean).join(" "); },
  descrPha(p) {
    const f = (this.FORMATI_PHA.find(x => x[0] === (p.formato || "triset")) || this.FORMATI_PHA[0])[1];
    return "Giorno PHA · " + f + (p.round ? " · " + p.round + (p.formato === "circuito" ? " giri" : " round") : "") + (p.pausa ? " · pausa " + p.pausa : "");
  },
  // dopo uno spostamento: fuori da un gruppo un esercizio non è più numerato
  sistema(s) { s.voci.forEach((v, i) => { if (v.sottovoce && !this.dopoGruppo(s, i)) v.sottovoce = false; }); },
  dosaggio(v) {
    const parti = [];
    if (v.serie || v.ripetizioni) parti.push([v.serie, v.ripetizioni].filter(Boolean).join(" × "));
    if (v.recupero) parti.push("rec. " + v.recupero);
    return parti.join(" · ");
  },
  elastico(v) { return v.colore_elastico ? "elastico " + v.colore_elastico : ""; },
  numero(s, i) {
    const v = s.voci[i], et = this.etichettePha(s)[i];
    if (et) return et + ".";
    if (v.sottovoce && this.dopoGruppo(s, i)) { let k = 1; for (let j = i - 1; s.voci[j].tipo !== "gruppo"; j--) k++; return k + "."; }
    return String(s.voci.slice(0, i + 1).filter(x => this.esEsercizio(x) && !x.sottovoce).length);
  },
  rigaVoce(s, v, i) {
    const es = this.esEsercizio(v), sotto = this.inGruppo(v) && v.sottovoce && this.dopoGruppo(s, i), scelta = this.multi && this.multi.has(v);
    let dentro;
    const et = this.etichettePha(s)[i];
    if (v.tipo === "sezione") dentro = '<span class="t"><b>' + esc(v.titolo || "(sezione senza titolo)") + '</b>' + (v.pha ? '<span>' + esc(this.descrPha(v.pha)) + '</span>' : '') + '</span>';
    else if (v.tipo === "gruppo") dentro = this.inPha(s, i) ? '<span class="n">' + esc(et || "–") + '</span><span class="t"><b>' + esc(v.titolo || (et ? "Blocco " + et : "Blocco vuoto")) + '</b><span>blocco PHA' + (et ? '' : ': aggiungi gli esercizi subito dopo') + '</span></span>'
      : '<span class="t"><b>' + esc(v.titolo || "(gruppo senza titolo)") + '</b><span>gruppo numerato</span></span>';
    else if (v.tipo === "cardio") dentro = '<span class="n">' + esc(et ? et + "." : sotto ? this.numero(s, i) : "♥") + '</span><span class="t"><b>' + esc(this.testoCardio(v)) + '</b><span>cardio</span></span>';
    else if (v.tipo === "testo") dentro = '<span class="t">– ' + esc(v.testo || "(riga libera vuota)") + '</span>';
    else if (v.tipo === "vuota") dentro = '<span class="t muted small">riga vuota</span>';
    else dentro = '<span class="n">' + this.numero(s, i) + '</span>' + this.icona(this.esercizio(v.codice)) + '<span class="t"><b>' + esc(v.nome || "(senza nome)") + (v.codice ? '' : ' <span class="badge nuovo">nuovo</span>') + '</b><span>' +
      esc([v.dettaglio, this.elastico(v), this.dosaggio(v)].filter(Boolean).join(" · ")) + '</span></span>';
    return (this.ins === i ? this.segnaposto() : '') + '<div class="riga' + (sotto ? " sotto" : "") + (i === this.sel && !this.multi ? " sel" : "") + (scelta ? " scelta-si" : "") + '" data-r="' + i + '"><span class="via" aria-hidden="true">Togli</span><div class="voce ' + v.tipo + '">' +
      (this.multi && es ? '<span class="spunta" aria-hidden="true">' + (scelta ? "✓" : "") + '</span>' : '') +
      '<button class="apri" data-i="' + i + '"' + (this.multi ? ' aria-pressed="' + !!scelta + '"' : '') + '>' + dentro + '</button>' +
      (this.multi ? '' : '<button class="maniglia" data-m="' + i + '" aria-label="Sposta: trascina, o usa le frecce della tastiera">⠿</button>') + '</div></div>';
  },
  segnaposto() { return '<div class="qui"><span>I nuovi esercizi vanno qui</span><button class="btn link" id="insNo">In fondo</button></div>'; },
  vistaScheda(s, vedi) {
    const y = scrollY, nuova = !s.voci.length, ap = $("sDati") ? $("sDati").open : nuova, n = s.voci.filter(v => v.tipo === "esercizio").length;
    if (this.ins !== null && this.ins >= s.voci.length) this.ins = null;
    this.titolo(s.titolo || "Scheda");
    const ver = VERSIONI.find(x => x[0] === (s.versione || ""))[1];
    $("main").innerHTML =
      '<details class="card dati" id="sDati"' + (ap ? " open" : "") + '><summary><b>' + esc(s.titolo || "Senza titolo") + '</b><span>' + esc(s.prot ? "fase del protocollo" : [s.modello ? "modello" : this.nomeCliente(s.cliente) || "nessun cliente", ver].join(" · ")) + '</span></summary><div class="colonna">' +
        '<label class="fl">' + (s.prot ? "Nome della fase" : "Titolo") + '<input class="inp" id="sTit" value="' + esc(s.titolo) + '"></label>' +
        (s.prot ? '' : '<div class="griglia2">' + (s.modello || s.rif ? '' : '<button class="campo" id="sCli"><small>Cliente</small><span>' + esc(this.nomeCliente(s.cliente) || "Scegli…") + '</span></button>') +
        '<label class="fl">Formato<select class="inp" id="sVer">' + VERSIONI.map(([v, l]) => '<option value="' + v + '"' + (v === (s.versione || "") ? " selected" : "") + '>' + l + '</option>').join("") + '</select></label></div>' +
        '<label class="fl">Indicazioni iniziali<textarea class="inp" id="sNi" rows="2" placeholder="es. Riscaldamento 10 minuti di cyclette">' + esc(s.note_iniziali) + '</textarea></label>' +
        (s.base && s.base.note_sul_pc ? '<p class="muted small m0">Questa scheda ha anche note che restano solo sul PC. Se scrivi qui, le sostituisci.</p>' : '') +
        (N.pronto ? '' : '<p class="muted small m0">Niente nome e cognome in titolo e note: il file passa da Google Drive.</p>')) + '</div></details>' +
      ((s.dubbi || []).length ? '<div class="nota"><b>Da controllare</b><br>' + s.dubbi.map(esc).join("<br>") + '</div>' : '') +
      (n ? '<div class="testa"><span class="muted small">' + quanti(n, "esercizio", "esercizi") + '</span><span class="sp"></span>' + (this.multi ? '<button class="btn link" id="mTutti">Tutti</button>' : '<button class="btn link" id="mSel">Seleziona</button><button class="btn link" id="sAnt">Anteprima</button>') + '</div>' : '') +
      '<div class="voci" id="voci">' + (s.voci.length ? s.voci.map((v, i) => this.rigaVoce(s, v, i)).join("") : '<p class="vuoto">Scheda vuota: tocca «+ Esercizio» per scegliere dal catalogo, o «Altro» per sezioni, gruppi, righe ed esercizi nuovi.</p>') + '</div>' +
      (this.multi ? '' : '<div class="card colonna">' + (s.prot ? '' : '<label class="fl">Note finali<textarea class="inp" id="sNg" rows="2" placeholder="es. Stretching finale, bere acqua…">' + esc(s.note_generali) + '</textarea></label>') +
        '<p class="muted small m0">Creata ' + esc(dataIt(s.creata)) + (s.esportata && !s.modello ? ' · ' + (s.modo === "scaricata" ? "scaricata" : "inviata") + ' ' + esc(dataIt(s.esportata)) : '') + '</p>' +
        '<div class="riga-btn">' + (s.prot ? '' : '<button class="btn" id="sDup">Duplica</button>') + (s.modello || s.prot ? '' : '<button class="btn" id="sMod">Salva come modello</button>') +
        (s.esportata && !s.modello ? '<button class="btn" id="sNon">Segna come non inviata</button>' : '') + '<button class="btn danger" id="sDel">' + (s.rif || s.prot ? "Annulla le modifiche" : "Elimina") + '</button></div></div>');
    const m = $("main"), k = this.multi ? this.multi.size : 0;
    const b = this.multi
      ? this.barra('<button class="btn" id="mFine">Fine</button><button class="btn danger" id="mVia"' + (k ? '' : ' disabled') + '>Togli</button><button class="btn pri largo" id="mDos"' + (k ? '' : ' disabled') + '>Dosaggio' + (k ? " (" + k + ")" : "") + '</button>')
      : this.barra('<button class="btn pri largo" id="bEs">+ Esercizio</button><button class="btn" id="bAltro">Altro</button>' + (s.modello ? '<button class="btn" id="bUsa">Usa</button>' : '<button class="btn' + (N.pronto ? ' pri' : '') + '" id="bInvia">' + (N.pronto ? "Salva" : "Invia") + '</button>'));
    m.oninput = e => {
      const c = { sTit: "titolo", sNi: "note_iniziali", sNg: "note_generali" }[e.target.id]; if (!c) return;
      s[c] = e.target.value; this.toccata(s);
      if (c === "titolo") { this.titolo(s.titolo || "Scheda"); m.querySelector(".dati summary b").textContent = s.titolo || "Senza titolo"; }
    };
    m.onchange = e => { if (e.target.id === "sVer") { s.versione = e.target.value; this.toccata(s); this.vistaScheda(s); } };
    m.onclick = e => this.clicScheda(e, s);
    b.onclick = e => {
      const id = e.target.id;
      if (id === "bEs") { this.f.mostra = 60; this.vai("#s/" + s.id + "/catalogo"); }
      if (id === "bAltro") this.aggiungiAltro(s);
      if (id === "bInvia") N.pronto ? this.salvaNuvola(s) : this.invia(s);
      if (id === "bUsa") { const c = this.creaScheda({ titolo: s.titolo, versione: s.versione, note_iniziali: s.note_iniziali, note_generali: s.note_generali, voci: s.voci }); this.vai("#s/" + c.id); this.avviso("Nuova scheda dal modello."); }
      if (id === "mFine") { this.multi = null; this.vistaScheda(s); }
      if (id === "mVia") { const prima = [...s.voci], flag = new Map(prima.map(v => [v, v.sottovoce])); s.voci = s.voci.filter(v => !this.multi.has(v)); this.multi = null; this.sel = -1; this.ins = null; this.sistema(s); this.annullabile(s, prima, "Righe tolte.", flag); }
      if (id === "mDos") this.dosaggioMultiplo(s);
    };
    this.trascina(s);
    scrollTo(0, y);
    if (vedi) { const el = m.querySelector('[data-r="' + this.sel + '"]'); if (el) el.scrollIntoView({ block: "nearest" }); }
  },
  async clicScheda(e, s) {
    const id = e.target.id, b = e.target.closest("[data-i]");
    if (b) {
      if (this._strisciato) return;
      const i = +b.dataset.i, v = s.voci[i];
      if (this.multi) {
        // toccando una sezione o un gruppo si selezionano tutti i suoi esercizi
        const L = this.esEsercizio(v) ? [v] : this.blocco(s, i), tutti = L.length && L.every(x => this.multi.has(x));
        for (const x of L) if (tutti) this.multi.delete(x); else this.multi.add(x);
        return this.vistaScheda(s);
      }
      this.sel = i; return this.modificaVoce(s, i);
    }
    if (e.target.closest("#sCli")) return this.cambiaCliente(s, () => this.vistaScheda(s));
    if (id === "insNo") { this.ins = null; return this.vistaScheda(s); }
    if (id === "mSel") { this.multi = new Set(); return this.vistaScheda(s); }
    if (id === "mTutti") { const L = s.voci.filter(v => this.esEsercizio(v)); this.multi = new Set(this.multi.size === L.length ? [] : L); return this.vistaScheda(s); }
    if (id === "sAnt") return this.vai("#s/" + s.id + "/anteprima");
    if (id === "sNon") { s.esportata = ""; this.salva(); return this.vistaScheda(s); }
    if (id === "sMod") { this.creaScheda({ titolo: s.titolo, versione: s.versione, note_iniziali: s.note_iniziali, note_generali: s.note_generali, voci: s.voci, modello: true }); return this.avviso("Salvata tra i modelli, senza cliente."); }
    if (id === "sDup") { const c = this.creaScheda({ ...copia(s), id: nuovoId(), titolo: s.titolo + " (copia)", creata: adesso(), modificata: adesso(), esportata: "", modo: "", rif: "", base: undefined, prot: undefined, proposta: "", dopo: "" }); this.vai("#s/" + c.id); return this.avviso("Duplicata."); }
    if (id === "sDel" && (s.rif || s.prot)) { if (await this.conferma("Annullare le modifiche?", "Quello che hai cambiato qui e non hai salvato si perde. La versione già salvata resta com'era.", "Annulla le modifiche")) { this.d.schede = this.d.schede.filter(x => x !== s); this.salvaOra(); this.esci(s.prot ? "#p/" + s.prot.id : "#v/" + s.cliente + "/" + s.rif); } return; }
    if (id === "sDel" && await this.conferma(s.modello ? "Eliminare il modello?" : "Eliminare la scheda?", "«" + (s.titolo || "Senza titolo") + "» viene tolta dal telefono. Se l'hai inviata, il file su Drive resta.", "Elimina")) { this.d.schede = this.d.schede.filter(x => x !== s); this.salvaOra(); this.esci(); }
  },
  // esercizi di una sezione (fino alla sezione dopo) o di un gruppo numerato
  blocco(s, i) {
    const v = s.voci[i], L = [];
    if (v.tipo !== "sezione" && v.tipo !== "gruppo") return L;
    for (let j = i + 1; j < s.voci.length; j++) {
      const x = s.voci[j];
      if (x.tipo === "sezione" || (v.tipo === "gruppo" && !x.sottovoce)) break;
      if (this.esEsercizio(x)) L.push(x);
    }
    return L;
  },
  // ridisegna e offre «Annulla» riportando le righe com'erano (copia: «sistema» può cambiare le righe rimaste)
  annullabile(s, prima, testo, flag) {
    this.toccata(s); this.vistaScheda(s);
    this.avviso(testo, false, ["Annulla", () => { s.voci = prima; for (const [v, x] of flag) if (v.tipo === "esercizio") v.sottovoce = x; this.toccata(s); if (this._scheda === s.id) this.mostra(); }]);
  },
  togli(s, i) {
    const prima = [...s.voci], flag = new Map(prima.map(v => [v, v.sottovoce]));
    s.voci.splice(i, 1); this.sel = -1; if (this.ins !== null && this.ins > i) this.ins--;
    this.sistema(s); this.annullabile(s, prima, "Riga tolta.", flag);
  },
  sposta(s, da, a) {
    if (a < 0 || a >= s.voci.length || a === da) return false;
    const [v] = s.voci.splice(da, 1); s.voci.splice(a, 0, v);
    if (this.esEsercizio(v)) { const dopo = s.voci[a + 1]; if (dopo && dopo.sottovoce && this.dopoGruppo(s, a)) v.sottovoce = true; }
    this.sistema(s); this.sel = a; this.ins = null; this.toccata(s);
    return true;
  },

  /* trascinamento con la maniglia e scorrimento a sinistra per togliere */
  trascina(s) {
    const box = $("voci"); if (!box || this.multi) return;
    this._strisciato = false;
    box.onkeydown = e => {
      const m = e.target.closest("[data-m]"); if (!m || !/^Arrow(Up|Down)$/.test(e.key)) return;
      e.preventDefault();
      if (this.sposta(s, +m.dataset.m, +m.dataset.m + (e.key === "ArrowUp" ? -1 : 1))) { this.vistaScheda(s, true); const x = box.ownerDocument.querySelector('[data-m="' + this.sel + '"]'); if (x) x.focus(); }
    };
    box.onpointerdown = e => {
      if (e.button) return;
      const riga = e.target.closest(".riga"); if (!riga) return;
      this._strisciato = false;
      const man = e.target.closest(".maniglia"), da = +riga.dataset.r, x0 = e.clientX, y0 = e.clientY, sy0 = scrollY, righe = [...box.querySelectorAll(".riga")], voce = riga.querySelector(".voce");
      let modo = man ? "sposta" : "", a = da, py = e.clientY, giro = 0;
      if (man) { e.preventDefault(); riga.classList.add("presa"); riga.setPointerCapture(e.pointerId); }
      const segna = () => {
        const dy = py - y0 + scrollY - sy0; riga.style.transform = "translateY(" + dy + "px)";
        a = da;
        for (const r of righe) { if (r === riga) continue; const q = r.getBoundingClientRect(), j = +r.dataset.r, meta = q.top + q.height / 2; if (j < da && py < meta) { a = Math.min(a, j); } if (j > da && py > meta) a = Math.max(a, j); }
        for (const r of righe) { r.classList.toggle("prima", a < da && +r.dataset.r === a); r.classList.toggle("dopo", a > da && +r.dataset.r === a); }
      };
      const scorri = () => {   // vicino ai bordi la pagina scorre da sola
        const v = py < 110 ? -8 : py > innerHeight - 130 ? 8 : 0;
        if (v) { scrollBy(0, v); segna(); }
        giro = requestAnimationFrame(scorri);
      };
      if (man) giro = requestAnimationFrame(scorri);
      const muovi = ev => {
        if (ev.pointerId !== e.pointerId) return;
        py = ev.clientY; const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (modo === "sposta") return segna();
        if (!modo && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.5 && ev.pointerType !== "mouse") { modo = "via"; this._strisciato = true; riga.classList.add("striscia"); riga.setPointerCapture(e.pointerId); }
        if (modo === "via") { voce.style.transform = "translateX(" + Math.min(0, dx) + "px)"; riga.classList.toggle("basta", dx < -110); }
      };
      const fine = ev => {
        if (ev.pointerId !== e.pointerId) return;
        cancelAnimationFrame(giro);
        box.removeEventListener("pointermove", muovi); box.removeEventListener("pointerup", fine); box.removeEventListener("pointercancel", fine);
        const ok = ev.type === "pointerup", dx = ev.clientX - x0;
        riga.style.transform = voce.style.transform = ""; riga.classList.remove("presa", "striscia", "basta");
        for (const r of righe) r.classList.remove("prima", "dopo");
        if (modo === "sposta" && ok && this.sposta(s, da, a)) this.vistaScheda(s);
        if (modo === "via") { setTimeout(() => { this._strisciato = false; }, 60); if (ok && dx < -110) this.togli(s, da); }
      };
      box.addEventListener("pointermove", muovi); box.addEventListener("pointerup", fine); box.addEventListener("pointercancel", fine);
    };
  },

  /* ---------- aggiunte ---------- */
  aggiungi(s, v) {
    const i = this.ins === null ? s.voci.length : this.ins;
    if (this.esEsercizio(v) && this.dopoGruppo(s, i)) v.sottovoce = true;
    s.voci.splice(i, 0, v); this.sel = i; if (this.ins !== null) this.ins = i + 1;
    if (!this.esEsercizio(v)) this.sistema(s);
    this.toccata(s);
  },
  voceDaCatalogo(e) {
    const P = (this.cat && this.cat.predefiniti) || {};
    let serie = P.serie || "", rip = P.ripetizioni || "", rec = P.recupero || "";
    const m = /^\s*(\d+)\s*[x×]\s*([^·]+?)\s*(?:·\s*rec\.?\s*(.+))?$/i.exec(e.dosaggio_tipico || "");
    if (m) { serie = m[1]; rip = m[2].trim(); if (m[3]) rec = m[3].trim(); }
    return this.completa({ codice: e.codice, nome: e.nome, distretto: (split(e.distretto)[0] || "").toUpperCase(), serie, ripetizioni: rip, recupero: rec });
  },
  async aggiungiAltro(s) {
    const r = await this.dialogo('<h3>Aggiungi alla scheda</h3>' +
      '<button class="scelta" data-chiudi="nuovo"><b>Esercizio nuovo</b><span>Non è nel catalogo: sul PC andrà in Proposte IA, da approvare.</span></button>' +
      '<button class="scelta" data-chiudi="sezione"><b>Sezione</b><span>Titolo di blocco: A. GAMBE, GIORNO 1…</span></button>' +
      '<button class="scelta" data-chiudi="gruppo"><b>Gruppo numerato</b><span>es. QUADRUPEDIA: gli esercizi aggiunti subito dopo diventano 1. 2. 3.</span></button>' +
      '<button class="scelta" data-chiudi="testo"><b>Riga libera</b><span>Testo senza dosaggio: Camminata 20\'…</span></button>' +
      '<button class="scelta" data-chiudi="cardio"><b>Cardio</b><span>Riscaldamento, cardio tra i blocchi o defaticamento: 6\' CARDIO.</span></button>' +
      '<button class="scelta" data-chiudi="pha"><b>Giorno PHA</b><span>Sezione con le lettere A, B1, B2… e la riga del formato (triset, superset, circuito).</span></button>' +
      '<button class="scelta" data-chiudi="vuota"><b>Riga vuota</b><span>Uno spazio nella stampa (chiude un gruppo numerato).</span></button>' +
      '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>');
    if (!r) return;
    if (r === "nuovo") return this.esercizioNuovo(s, "");
    const n = s.voci.filter(v => v.tipo === "sezione" && /^GIORNO\s+\d+/i.test(v.titolo || "")).length;
    this.aggiungi(s, r === "testo" ? { tipo: "testo", testo: "" } : r === "vuota" ? { tipo: "vuota" } : r === "cardio" ? { tipo: "cardio", durata: "", attivita: "CARDIO", note: "", sottovoce: false }
      : r === "pha" ? { tipo: "sezione", titolo: "GIORNO " + (n + 1), pha: { formato: "triset", round: "3", recupero: "", pausa: '10"-15"', nota: "" } } : { tipo: r, titolo: "" });
    this.vistaScheda(s, true);
    if (r !== "vuota") this.modificaVoce(s, this.sel, true);
  },
  async esercizioNuovo(s, nome) {
    const v = Object.assign(this.voceDaCatalogo({ codice: "", nome: nome || "" }), { posizione: "", attrezzi: "", categoria: "", descrizione: "" });
    this.aggiungi(s, v);
    // dal catalogo torno alla scheda prima di aprire la finestra (il cambio di pagina chiude le finestre aperte)
    if (this.rotta().sotto) await new Promise(r => { window.addEventListener("hashchange", r, { once: true }); history.back(); });
    this.vistaScheda(s, true);
    await this.modificaVoce(s, s.voci.indexOf(v), true);
    if (!v.nome.trim()) { const i = s.voci.indexOf(v); if (i >= 0) { s.voci.splice(i, 1); this.sel = -1; if (this.ins !== null && this.ins > i) this.ins--; this.toccata(s); } if (this._vista === "s/" + s.id + "/") this.vistaScheda(s); }
  },

  /* ---------- dosaggio rapido ---------- */
  campiDosaggio(v) {
    const P = (this.cat && this.cat.predefiniti) || {}, u = /["”″]/.test(P.recupero || "") ? '"' : " s";
    const chip = (k, L) => '<div class="chips">' + L.map(x => '<button class="chip" data-set="' + k + '" data-val="' + esc(x) + '" aria-pressed="' + (v[k] === x) + '">' + esc(x) + '</button>').join("") + '</div>';
    return '<div class="dos"><label for="dS">Serie</label><div class="passo"><button class="btn" data-passo="-1" aria-label="Una serie in meno">−</button><input class="inp" id="dS" data-k="serie" value="' + esc(v.serie) + '"><button class="btn" data-passo="1" aria-label="Una serie in più">+</button></div>' +
      '<label for="dR">Ripetizioni</label><div><input class="inp" id="dR" data-k="ripetizioni" value="' + esc(v.ripetizioni) + '"></div>' + chip("ripetizioni", ["8", "10", "12", "15", "20", '30"']) +
      '<label for="dC">Recupero</label><div><input class="inp" id="dC" data-k="recupero" value="' + esc(v.recupero) + '"></div>' + chip("recupero", ["no", "30" + u, "45" + u, "60" + u, "90" + u]) + '</div>';
  },
  // tocchi su − + e sui valori pronti; dà true se ha cambiato qualcosa
  toccoDosaggio(e, d, v) {
    const c = e.target.closest("[data-set]"), p = e.target.closest("[data-passo]");
    if (c) v[c.dataset.set] = v[c.dataset.set] === c.dataset.val ? "" : c.dataset.val;
    else if (p) {
      const x = v.serie.trim();
      if (x && !/^\d+$/.test(x)) { this.avviso("Le serie sono «" + x + "»: cambiale a mano.", true); return false; }
      const n = (+x || 0) + (+p.dataset.passo); if (n < 1 || n > 20) return false;
      v.serie = String(n);
    } else return null;
    this.aggiornaDosaggio(d, v); return true;
  },
  aggiornaDosaggio(d, v) {
    for (const k of ["serie", "ripetizioni", "recupero"]) { const i = d.querySelector('[data-k="' + k + '"]'); if (i && i !== document.activeElement) i.value = v[k]; else if (i && i.value.trim() !== v[k]) i.value = v[k]; }
    for (const c of d.querySelectorAll("[data-set]")) c.setAttribute("aria-pressed", v[c.dataset.set] === c.dataset.val);
  },
  async dosaggioMultiplo(s) {
    const v = { serie: "", ripetizioni: "", recupero: "" }, L = [...this.multi];
    const r = await this.dialogo('<h3>Dosaggio per ' + quanti(L.length, "esercizio", "esercizi") + '</h3><p class="muted small">I campi vuoti restano come sono in ogni esercizio.</p>' + this.campiDosaggio(v) +
      '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button><button class="btn pri" data-chiudi="ok">Applica</button></div>', {
      input: (e, d) => { if (e.target.dataset.k) { v[e.target.dataset.k] = e.target.value.trim(); this.aggiornaDosaggio(d, v); } },
      click: (e, chiudi, d) => this.toccoDosaggio(e, d, v) === null ? undefined : false });
    if (r !== "ok") return;
    const cambi = Object.entries(v).filter(x => x[1]); if (!cambi.length) return;
    const prima = L.map(x => [x, x.serie, x.ripetizioni, x.recupero]);
    for (const x of L) Object.assign(x, Object.fromEntries(cambi));
    this.multi = null; this.toccata(s); this.vistaScheda(s);
    this.avviso("Dosaggio applicato a " + quanti(L.length, "esercizio", "esercizi") + ".", false, ["Annulla", () => { for (const [x, a, b, c] of prima) Object.assign(x, { serie: a, ripetizioni: b, recupero: c }); this.toccata(s); if (this._scheda === s.id) this.mostra(); }]);
  },

  /* ---------- una riga della scheda (si salva mentre si scrive) ---------- */
  async modificaVoce(s, i, nuovo) {
    for (;;) {
      const v = s.voci[i]; if (!v) return;
      this.sel = i;
      const r = await this.finestraVoce(s, v, i, nuovo);
      nuovo = false;
      for (const k in v) if (typeof v[k] === "string") v[k] = v[k].trim();
      const qui = s.voci.indexOf(v);
      if (r === "prec" || r === "succ") { const j = this.vicina(s, qui, r === "succ" ? 1 : -1); if (j >= 0) { i = j; continue; } }
      if (this._vista !== "s/" + s.id + "/") return;
      if (r === "del") return this.togli(s, qui);
      if (r === "dup") { s.voci.splice(qui + 1, 0, copia(v)); this.sel = qui + 1; this.toccata(s); this.vistaScheda(s, true); return this.avviso("Riga duplicata."); }
      if (r === "dopo") { this.ins = qui + 1; this.f.mostra = 60; return this.vai("#s/" + s.id + "/catalogo"); }
      if (r === "blocco") { this.multi = new Set(this.blocco(s, qui)); this.vistaScheda(s); return this.dosaggioMultiplo(s); }
      return this.vistaScheda(s, true);
    }
  },
  vicina(s, i, passo) { for (let j = i + passo; j >= 0 && j < s.voci.length; j += passo) if (s.voci[j].tipo !== "vuota") return j; return -1; },
  finestraVoce(s, v, i, nuovo) {
    const E = this.elenchi(), opz = (vals, cur) => '<option value="">—</option>' + vals.map(x => '<option' + (x === cur ? " selected" : "") + '>' + esc(x) + '</option>').join("");
    const testo = (k, l, p) => '<label class="fl">' + l + '<textarea class="inp cresce" rows="1" data-k="' + k + '"' + (p ? ' placeholder="' + esc(p) + '"' : '') + '>' + esc(v[k] || "") + '</textarea></label>';
    let corpo = "", cursore = "";
    if (v.tipo === "sezione" || v.tipo === "gruppo") {
      corpo = '<label class="fl">' + (v.tipo === "sezione" ? "Titolo della sezione" : "Titolo del gruppo numerato") + '<input class="inp" data-k="titolo" value="' + esc(v.titolo) + '" placeholder="' + (v.tipo === "sezione" ? "es. A. GAMBE" : "es. QUADRUPEDIA") + '"></label>' +
        (this.blocco(s, i).length ? '<button class="btn" data-chiudi="blocco">Stesso dosaggio a tutti (' + this.blocco(s, i).length + ')</button>' : '');
      if (v.tipo === "sezione") {   // giorno PHA: lettere A, B1, B2… e riga del formato (la compone il PC)
        const p = v.pha || {};
        corpo += '<label class="check"><input type="checkbox" data-phaon="1"' + (v.pha ? " checked" : "") + '> Giorno PHA (lettere A, B1, B2…)</label>' +
          '<div class="colonna" id="phaCampi"' + (v.pha ? '' : ' hidden') + '><label class="fl">Formato<select class="inp" data-pha="formato">' + this.FORMATI_PHA.map(f => '<option value="' + f[0] + '"' + ((p.formato || "triset") === f[0] ? " selected" : "") + '>' + f[1] + '</option>').join("") + '</select></label>' +
          '<div class="griglia2"><label class="fl">Round / giri<input class="inp" data-pha="round" value="' + esc(p.round || "") + '" placeholder="3 o 3-4"></label>' +
          '<label class="fl">Pausa tra gli esercizi<input class="inp" data-pha="pausa" value="' + esc(p.pausa || "") + '" placeholder="10&quot;-15&quot;"></label></div>' +
          '<label class="fl">Recupero tra i round<input class="inp" data-pha="recupero" value="' + esc(p.recupero || "") + '" placeholder="vuoto = senza recupero"></label>' +
          '<label class="fl">Altre indicazioni<input class="inp" data-pha="nota" value="' + esc(p.nota || "") + '"></label>' +
          '<p class="muted small m0">Ogni triset/superset (o il giro del circuito) è un «Gruppo numerato» senza titolo; riscaldamento e cardio sono «Cardio».</p></div>';
      }
      cursore = '[data-k="titolo"]';
    } else if (v.tipo === "cardio") {
      corpo = '<div class="griglia2"><label class="fl">Minuti<input class="inp" data-k="durata" value="' + esc(v.durata || "") + '" placeholder="6 o 15\'/25\'"></label>' +
        '<label class="fl">Attività<input class="inp" data-k="attivita" list="lCardio" value="' + esc(v.attivita || "") + '" placeholder="CARDIO"></label></div>' +
        '<datalist id="lCardio"><option value="RISCALDAMENTO"><option value="CARDIO"><option value="CARDIO DEFATICAMENTO"></datalist>' +
        testo("note", "Nota") +
        (this.dopoGruppo(s, i) ? '<label class="check"><input type="checkbox" data-k="sottovoce"' + (v.sottovoce ? " checked" : "") + '> Fa parte del gruppo sopra (cardio dentro il circuito)</label>' : '');
      cursore = '[data-k="durata"]';
    } else if (v.tipo === "testo") { corpo = testo("testo", "Testo", "es. Camminata 20'"); cursore = '[data-k="testo"]'; }
    else if (v.tipo === "vuota") corpo = '<p class="muted m0">Riga vuota: nella stampa lascia uno spazio.</p>';
    else {
      const c = this.esercizio(v.codice), el = split((c ? c.attrezzi : v.attrezzi) || "").includes("elastico") || v.colore_elastico, col = ((this.cat && this.cat.elastici) || []);
      corpo = (c ? this.iconeGrandi(c) : '') +
        (v.codice ? '' : '<div class="nota">Esercizio nuovo: sul PC finirà in Proposte IA, da approvare prima che entri nel catalogo.</div>') +
        (v.codice ? '' : testo("nome", "Nome", "es. Ponte glutei monopodalico")) + this.campiDosaggio(v) +
        (el && col.length ? '<div class="fl">Colore dell\'elastico<div class="chips">' + col.map(x => '<button class="chip" data-el="' + esc(x.colore) + '" aria-pressed="' + (v.colore_elastico === x.colore) + '">' + esc(x.colore + (x.livello ? " · " + x.livello : "")) + '</button>').join("") + '</div></div>' : '') +
        testo("dettaglio", "Indicazioni brevi (dopo il nome)", "es. lato destro") + testo("note", "Nota (dopo il dosaggio)") +
        (v.codice ? '' : '<div class="griglia2"><label class="fl">Posizione<select class="inp" data-k="posizione">' + opz(E.posizione, v.posizione) + '</select></label>' +
          '<label class="fl">Distretto<select class="inp" data-k="distretto">' + opz(E.distretto.map(x => x.toUpperCase()), v.distretto) + '</select></label></div>' +
          '<label class="fl">Attrezzi<input class="inp" data-k="attrezzi" value="' + esc(v.attrezzi) + '" list="lAttr" placeholder="vuoto = corpo libero"></label><datalist id="lAttr">' + E.attrezzi.map(x => '<option value="' + esc(x) + '">').join("") + '</datalist>' +
          testo("descrizione", "Descrizione (come si esegue)")) +
        '<details' + (v.alternativa || v.attenzione ? " open" : "") + '><summary>' + (v.codice ? "Nome, alternativa e attenzione" : "Alternativa e attenzione") + '</summary><div class="colonna">' + (v.codice ? testo("nome", "Nome") : '') + testo("alternativa", "Alternativa") + testo("attenzione", "Attenzione") + '</div></details>' +
        (this.dopoGruppo(s, i) ? '<label class="check"><input type="checkbox" data-k="sottovoce"' + (v.sottovoce ? " checked" : "") + '> Fa parte del gruppo numerato</label>' : '');
      if (nuovo && !v.nome) cursore = '[data-k="nome"]';
    }
    const tit = { sezione: "Sezione", gruppo: "Gruppo numerato", testo: "Riga libera", vuota: "Riga vuota", cardio: "Cardio" }[v.tipo] || v.nome || "Esercizio nuovo";
    return this.dialogo('<h3>' + esc(tit) + '</h3><div class="colonna">' + corpo +
      '<div class="riga-btn piccoli"><button class="btn" data-mv="-1" aria-label="Sposta su">↑</button><button class="btn" data-mv="1" aria-label="Sposta giù">↓</button><button class="btn" data-chiudi="dopo">+ Dopo</button>' +
      (v.tipo !== "vuota" ? '<button class="btn" data-chiudi="dup">Duplica</button>' : '') + '<button class="btn danger" data-chiudi="del">Togli</button></div></div>' +
      '<div class="azioni fisse"><button class="btn" data-chiudi="prec" aria-label="Riga precedente"' + (this.vicina(s, i, -1) < 0 ? " disabled" : "") + '>‹</button><span class="muted small" id="pos">' + (i + 1) + ' di ' + s.voci.length + '</span><button class="btn" data-chiudi="succ" aria-label="Riga successiva"' + (this.vicina(s, i, 1) < 0 ? " disabled" : "") + '>›</button><span class="sp"></span><button class="btn pri" data-chiudi="ok">Fatto</button></div>', {
      cursore: nuovo ? cursore : "",
      input: (e, d) => {
        if (e.target.dataset.phaon) {
          if (e.target.checked) v.pha = v._pha || { formato: "triset", round: "3", recupero: "", pausa: '10"-15"', nota: "" }; else { v._pha = v.pha; delete v.pha; }
          d.querySelector("#phaCampi").hidden = !v.pha; this.toccata(s); return;
        }
        if (e.target.dataset.pha && v.pha) { v.pha[e.target.dataset.pha] = e.target.value; this.toccata(s); return; }
        const k = e.target.dataset.k; if (!k) return;
        v[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        if (e.target.classList.contains("cresce")) this.cresci(e.target);
        if (k === "serie" || k === "ripetizioni" || k === "recupero") for (const c of d.querySelectorAll('[data-set="' + k + '"]')) c.setAttribute("aria-pressed", v[k].trim() === c.dataset.val);
        if (k === "nome") d.querySelector("h3").textContent = v.nome || "Esercizio nuovo";
        this.toccata(s);
      },
      click: (e, chiudi, d) => {
        if (this.esEsercizio(v)) { const x = this.toccoDosaggio(e, d, v); if (x !== null) { if (x) this.toccata(s); return false; } }
        const el = e.target.closest("[data-el]");
        if (el) { v.colore_elastico = v.colore_elastico === el.dataset.el ? "" : el.dataset.el; for (const c of d.querySelectorAll("[data-el]")) c.setAttribute("aria-pressed", c.dataset.el === v.colore_elastico); this.toccata(s); return false; }
        const b = e.target.closest("[data-mv]"); if (!b) return;
        const k = s.voci.indexOf(v);
        if (this.sposta(s, k, k + (+b.dataset.mv))) {
          const a = this.sel; d.querySelector("#pos").textContent = (a + 1) + " di " + s.voci.length;
          d.querySelector('[data-chiudi="prec"]').disabled = this.vicina(s, a, -1) < 0; d.querySelector('[data-chiudi="succ"]').disabled = this.vicina(s, a, 1) < 0;
          const c = d.querySelector('[data-k="sottovoce"]'); if (c) c.checked = !!v.sottovoce;
        }
        return false;
      } });
  },
  elenchi() {
    const E = (this.cat && this.cat.elenchi) || {};
    return { posizione: E.posizione || ["in piedi", "seduto", "supino", "prono", "quadrupedia", "sul fianco"], distretto: E.distretto || [], attrezzi: E.attrezzi || [] };
  },

  /* ---------- catalogo ---------- */
  norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); },
  corrisponde(q, testo) {
    const parole = this.norm(q).split(" ").filter(Boolean);
    if (!parole.length) return true;
    const t = this.norm(testo), tok = t.split(" ");
    const vicino = (a, b) => { // al massimo un errore di battitura
      if (Math.abs(a.length - b.length) > 1) return false;
      let i = 0, j = 0, d = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++d > 1) return false;
        if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
      }
      return d + (a.length - i) + (b.length - j) <= 1;
    };
    return parole.every(w => t.includes(w) || (w.length >= 4 && tok.some(x => vicino(w, x) || (x.length > w.length && vicino(w, x.slice(0, w.length))))));
  },
  // solo i valori davvero presenti nel catalogo: un filtro che dà sempre zero risultati non compare
  valori(campo, elenco) {
    const usati = new Set(); for (const e of this.cat.esercizi) for (const x of split(e[campo])) usati.add(x);
    return [...elenco.filter(x => usati.has(x)), ...[...usati].filter(x => !elenco.includes(x)).sort((a, b) => a.localeCompare(b, "it"))];
  },
  // s.sola: solo consultazione (nessuna scheda aperta), un tocco apre l'esercizio
  vistaCatalogo(s) {
    this.titolo(s.sola ? "Catalogo" : "Aggiungi esercizi");
    const C = this.cat, f = this.f, barra = () => {
      if (s.sola) return this.barra("");
      this.barra('<button class="btn" id="cNuovo">Esercizio nuovo</button><button class="btn pri largo" id="cFine">Fine' + (this._aggiunti ? " (" + this._aggiunti + ")" : "") + '</button>').onclick = e => { if (e.target.id === "cFine") history.back(); if (e.target.id === "cNuovo") this.esercizioNuovo(s, f.q); };
    };
    this._aggiunti = 0; barra();
    $("main").onchange = $("main").oninput = $("main").onclick = null;
    if (!C) { $("main").innerHTML = '<div class="nota">Il catalogo non è ancora sul telefono. Puoi aggiungere esercizi nuovi, oppure caricare il catalogo dal menu ☰.</div>'; return; }
    const E = this.elenchi(), sel = (id, l, vals, cur) => vals.length ? '<select class="inp' + (cur ? " attivo" : "") + '" id="' + id + '" aria-label="' + l + '"><option value="">' + l + '</option>' + vals.map(x => '<option' + (x === cur ? " selected" : "") + '>' + esc(x) + '</option>').join("") + '</select>' : "";
    const prima = this.ins !== null && s.voci[this.ins - 1];
    $("main").innerHTML = (s.sola ? this.rigaStato() : '') + '<div class="cerca"><input class="inp" id="cQ" type="search" placeholder="Cerca per nome, attrezzo, codice…" value="' + esc(f.q) + '" autocomplete="off" enterkeyhint="search">' +
        '<div class="filtri">' + sel("cPos", "Posizione", this.valori("posizione", E.posizione), f.pos) + sel("cAtt", "Attrezzo", ["corpo libero", ...this.valori("attrezzi", E.attrezzi)], f.att) + sel("cDist", "Distretto", this.valori("distretto", E.distretto), f.dist) + '</div>' +
        '<div class="seg" role="tablist">' + [["tutti", "Tutti"], ["recenti", "Recenti"], ["preferiti", "Preferiti"]].map(([k, l]) => '<button role="tab" data-ct="' + k + '" aria-selected="' + (f.tab === k) + '">' + l + '</button>').join("") + '</div></div>' +
      (prima ? '<p class="qui"><span>Inserisco dopo: ' + esc((prima.nome || prima.titolo || prima.testo || "riga vuota").slice(0, 60)) + '</span></p>' : '') + '<div class="voci" id="cLista"></div>';
    const lista = () => { f.mostra = 60; this.listaCatalogo(s); };
    $("cQ").oninput = e => { f.q = e.target.value; lista(); };
    $("cQ").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
    for (const [id, k] of [["cPos", "pos"], ["cAtt", "att"], ["cDist", "dist"]]) if ($(id)) $(id).onchange = e => { f[k] = e.target.value; e.target.classList.toggle("attivo", !!f[k]); lista(); }; else f[k] = "";
    $("main").onclick = e => { const b = e.target.closest("[data-ct]"); if (!b) return; f.tab = b.dataset.ct; for (const x of b.parentNode.children) x.setAttribute("aria-selected", x === b); lista(); };
    const aggiungi = es => {
      const ins = this.ins, sel = this.sel;
      this.aggiungi(s, this.voceDaCatalogo(es));
      const v = s.voci[this.sel];
      this.d.recenti = [es.codice, ...this.d.recenti.filter(c => c !== es.codice)].slice(0, 40);
      this._aggiunti++; barra(); this.segnaInseriti(s);
      this.avviso("Aggiunto: " + es.nome, false, ["Annulla", () => {
        const i = s.voci.indexOf(v); if (i < 0) return;
        s.voci.splice(i, 1); this.ins = ins; this.sel = sel; this.toccata(s);
        if (this.rotta().sotto === "catalogo") { this._aggiunti = Math.max(0, this._aggiunti - 1); barra(); this.segnaInseriti(s); } else this.mostra();
      }]);
    };
    $("cLista").onclick = async e => {
      const riga = e.target.closest("[data-cod]"), es = riga && this.esercizio(riga.dataset.cod);
      if (es) {
        if (e.target.closest(".stella")) return this.preferito(es.codice, riga);
        if (s.sola) return this.vai("#e/" + es.codice);
        if (e.target.closest(".vedi")) { const r = await this.dettaglio(es); if (r === "add") aggiungi(es); if (r === "pref") this.preferito(es.codice, riga); return; }
        return aggiungi(es);
      }
      if (e.target.id === "cAltri") { f.mostra += 100; this.listaCatalogo(s); }
      if (e.target.id === "cCrea") this.esercizioNuovo(s, f.q);
      if (e.target.id === "cPulisci") { Object.assign(f, { q: "", pos: "", att: "", dist: "", tab: "tutti" }); this.vistaCatalogo(s); }
    };
    lista();
  },
  preferito(cod, riga) {
    const P = this.d.preferiti, si = !P.includes(cod);
    this.d.preferiti = si ? [cod, ...P] : P.filter(c => c !== cod); this.salva();
    const b = riga && riga.querySelector(".stella"); if (b) { b.textContent = si ? "★" : "☆"; b.setAttribute("aria-pressed", si); }
  },
  dettaglio(e) {
    const r = (l, t) => t ? '<p class="m0"><b>' + l + '</b> ' + esc(t) + '</p>' : "", pref = this.d.preferiti.includes(e.codice);
    return this.dialogo('<h3>' + esc(e.nome) + '</h3><div class="colonna">' + (this.iconeGrandi(e) || '<p class="muted m0">Nessuna icona.</p>') + '<p class="muted small m0">' + esc([e.posizione, e.attrezzi || "corpo libero", e.codice].filter(Boolean).join(" · ")) + '</p>' +
      r("", e.descrizione) + r("Dosaggio tipico:", e.dosaggio_tipico) + r("Attenzione:", e.attenzione) + '</div><div class="azioni"><button class="btn" data-chiudi="pref" aria-label="' + (pref ? "Togli dai preferiti" : "Metti tra i preferiti") + '">' + (pref ? "★" : "☆") + '</button><span class="sp"></span><button class="btn" data-chiudi="">Chiudi</button><button class="btn pri" data-chiudi="add">Aggiungi</button></div>');
  },
  inseriti(s) { const m = {}; for (const v of s.voci) if (v.codice) m[v.codice] = (m[v.codice] || 0) + 1; return m; },
  segnaInseriti(s) {
    const m = this.inseriti(s);
    for (const r of $("cLista").querySelectorAll("[data-cod]")) { const n = m[r.dataset.cod] || 0, b = r.querySelector(".gia"); b.textContent = n ? "✓ nella scheda" + (n > 1 ? " ×" + n : "") : ""; r.classList.toggle("messo", !!n); }
  },
  listaCatalogo(s) {
    const f = this.f, rec = this.d.recenti, pref = this.d.preferiti, posto = e => { const i = rec.indexOf(e.codice); return i < 0 ? 999 : i; };
    let L = this.cat.esercizi.filter(e =>
      (f.tab === "tutti" || (f.tab === "recenti" ? rec : pref).includes(e.codice)) &&
      (!f.pos || split(e.posizione).includes(f.pos)) && (!f.dist || split(e.distretto).includes(f.dist)) &&
      (!f.att || (f.att === "corpo libero" ? !split(e.attrezzi).length : split(e.attrezzi).includes(f.att))) &&
      this.corrisponde(f.q, [e.nome, e.codice, e.attrezzi, e.tag, e.distretto, e.posizione, e.categoria].join(" ")));
    L.sort((a, b) => (f.tab === "recenti" ? posto(a) - posto(b) : 0) || (b.usi || 0) - (a.usi || 0) || a.nome.localeCompare(b.nome, "it"));
    const tot = L.length, filtri = f.pos || f.att || f.dist || f.q; L = L.slice(0, f.mostra);
    const vuoto = f.tab === "preferiti" && !pref.length ? "Nessun preferito: tocca ☆ accanto a un esercizio." : f.tab === "recenti" && !rec.length ? "Qui trovi gli ultimi esercizi usati." : "Nessun esercizio trovato.";
    $("cLista").innerHTML = (L.length ? L.map(e => {
      const p = pref.includes(e.codice);
      return '<div class="es" data-cod="' + esc(e.codice) + '"><button class="vedi" aria-label="Dettagli di ' + esc(e.nome) + '">' + this.icona(e) + '</button><button class="agg"><b>' + esc(e.nome) + '</b><span>' + esc([e.posizione, e.attrezzi || "corpo libero"].filter(Boolean).join(" · ")) + '</span><em class="gia"></em></button>' +
        '<button class="stella" aria-label="Preferito" aria-pressed="' + p + '">' + (p ? "★" : "☆") + '</button></div>';
    }).join("") : '<p class="vuoto">' + vuoto + '</p>' + (filtri ? '<button class="btn" id="cPulisci">Togli i filtri</button>' : '')) +
      (tot > L.length ? '<button class="btn" id="cAltri">Mostra altri (' + (tot - L.length) + ')</button>' : '') +
      (f.q.trim() && !s.sola ? '<button class="btn" id="cCrea">Non c\'è? Crea «' + esc(f.q) + '» come esercizio nuovo</button>' : '');
    this.segnaInseriti(s);
  },
  scegliFile() {
    return new Promise(res => {
      const inp = Object.assign(document.createElement("input"), { type: "file" });
      inp.onchange = () => { const f = inp.files[0]; if (!f) return res(null); f.text().then(res, () => res(null)); };
      inp.oncancel = () => res(null);
      inp.click();
    });
  },
  async aggiornaCatalogo() {
    const testo = await this.scegliFile(); if (!testo) return;
    let j = null; try { j = JSON.parse(testo); } catch (_) {}
    if (!j || j.formato !== FORMATO_CATALOGO || !Array.isArray(j.esercizi)) { this.avviso("Il file scelto non è il catalogo di CarinaFitCards (catalogo-per-telefono.cfc.json).", true); return; }
    if ((j.versione_formato || 0) > VERSIONE_FORMATO) { this.avviso("Il catalogo viene da una versione più nuova del programma: aggiorna l'app del telefono (riaprila con la rete).", true); return; }
    const c = { creato_il: j.creato_il || "", esercizi: j.esercizi.filter(e => e && e.codice && e.nome), elenchi: j.elenchi || {}, predefiniti: j.predefiniti || {} };
    for (const k of ["icone", "elastici", "protocolli", "clienti"]) if (j[k]) c[k] = j[k];
    try { await Archivio.scrivi("catalogo", c); } catch (_) { this.avviso("Non riesco a salvare il catalogo: forse la memoria del telefono è piena.", true); return; }
    this.cat = c; this.indice();
    this.avviso("Catalogo caricato: " + c.esercizi.length + " esercizi, " + Object.keys(c.icone || {}).length + " icone.");
    this.mostra();
  },

  /* ---------- anteprima indicativa ---------- */
  foglio(s, ver) {
    const ET = this.etichettePha(s);
    const riga = (v, i) => {
      const es = this.esEsercizio(v);
      const coda = es ? [v.dettaglio, this.elastico(v), this.dosaggio(v), v.note].filter(Boolean).join(" · ") : "";
      const sotto = es ? (v.alternativa ? '<br>Alternativa: ' + esc(v.alternativa) : '') + (v.attenzione ? '<br><b>' + esc(v.attenzione) + '</b>' : '') : "";
      const num = ET[i] ? ET[i] + ". " : (this.inGruppo(v) && v.sottovoce && this.dopoGruppo(s, i)) ? this.numero(s, i) + " " : "";
      // PHA: il blocco non si stampa (escono le voci con la lettera); sotto il giorno la descrizione del formato
      if (v.tipo === "gruppo" && this.inPha(s, i)) return "";
      if (v.tipo === "cardio") return ver === "tabellare" ? '<tr><td>' + esc(num + this.testoCardio(v)) + '</td><td></td><td></td><td></td><td></td></tr>' : '<div class="lib">– ' + esc(num + this.testoCardio(v)) + '</div>';
      if (v.tipo === "sezione" && v.pha) return ver === "tabellare" ? '<tr><th colspan="5">' + esc(v.titolo) + '</th></tr><tr><td colspan="5">' + esc(this.descrPha(v.pha)) + '</td></tr>'
        : '<div class="lib tit">' + esc(v.titolo) + '</div><div class="lib muted small">' + esc(this.descrPha(v.pha)) + '</div>';
      if (ver === "tabellare") return v.tipo === "vuota" ? '<tr><td colspan="6">&nbsp;</td></tr>' : es ? '<tr><td>' + num + '<b>' + esc(v.nome) + '</b> ' + esc(coda) + sotto + '</td><td></td><td></td><td></td><td></td></tr>' : '<tr><th colspan="5">' + esc(v.titolo || v.testo) + '</th></tr>';
      if (v.tipo === "vuota") return '<div class="lib">&nbsp;</div>';
      if (v.tipo === "testo") return '<div class="lib">– ' + esc(v.testo) + '</div>';
      if (!es) return '<div class="lib tit">' + esc(v.titolo) + '</div>';
      if (ver === "illustrata") return '<div class="cel">' + (this.icone(this.esercizio(v.codice)).map(x => '<img src="' + x + '" alt="">').join("") || '<i>senza icona</i>') + '<span>' + num + '<b>' + esc(v.nome) + '</b><br>' + esc(coda) + sotto + '</span></div>';
      return '<div class="lib">' + (num || "– ") + '<b>' + esc(v.nome) + '</b> ' + esc(coda) + sotto + '</div>';
    };
    const righe = s.voci.map(riga).join("");
    return '<div class="foglio ' + ver + '"><h2>' + esc(s.titolo) + '</h2>' + (s.note_iniziali ? '<p class="pre">' + esc(s.note_iniziali) + '</p>' : '') + (ver === "tabellare" ? '<table><tr><th>Esercizio</th><th>1</th><th>2</th><th>3</th><th>4</th></tr>' + righe + '</table>' : '<div class="corpo">' + righe + '</div>') + (s.note_generali ? '<p class="pre">' + esc(s.note_generali) + '</p>' : '') + '</div>';
  },
  vistaAnteprima(s) {
    this.titolo("Anteprima");
    const ver = this._antVer && this._antVer.id === s.id ? this._antVer.v : s.versione || (this.cliente(s.cliente) || {}).versione || "illustrata";
    $("main").innerHTML = '<div class="seg" role="tablist">' + VERSIONI.slice(1).map(([v, l]) => '<button role="tab" data-v="' + v + '" aria-selected="' + (v === ver) + '">' + l + '</button>').join("") + '</div>' +
      '<p class="muted small m0">Serve a controllare contenuto e ordine. L\'impaginazione vera si vede sul PC.</p>' +
      this.foglio(s, ver);
    $("main").oninput = $("main").onchange = null;
    $("main").onclick = e => { const b = e.target.closest("[data-v]"); if (b) { this._antVer = { id: s.id, v: b.dataset.v }; this.vistaAnteprima(s); } };
    this.barra('<button class="btn" id="aInd">Torna alla scheda</button>' + (s.modello ? '' : '<button class="btn pri" id="aInv">' + (N.pronto ? "Salva" : "Invia") + '</button>')).onclick = e => { if (e.target.id === "aInd") history.back(); if (e.target.id === "aInv") N.pronto ? this.salvaNuvola(s) : this.invia(s); };
  },

  /* ---------- file di scambio ---------- */
  rifCliente(x) { const c = (x.cliente || "").trim(), cod = /^c\d{3,5}$/i.test(c); return { cliente: cod ? c.toUpperCase() : "", rif_cliente: cod ? "" : c }; },
  testata(formato) { return { formato, versione_formato: VERSIONE_FORMATO, app: "CarinaFitCards telefono " + VERSIONE_APP, creato_il: adesso() }; },
  fileScambio(s) {
    const voci = s.voci.map(v => { const o = {}; for (const [k, x] of Object.entries(v)) if (x !== "" && x !== false && x != null) o[k] = x; return o; });
    return { ...this.testata(FORMATO_SCHEDA), catalogo_del: (this.cat && this.cat.creato_il) || "",
             scheda: { id_telefono: s.id, titolo: s.titolo, ...this.rifCliente(s), versione: s.versione || "", note_iniziali: s.note_iniziali, note_generali: s.note_generali, voci } };
  },
  fileNota(n) { return { ...this.testata(FORMATO_NOTA), nota: { id_telefono: n.id, titolo: this.titoloNota(n), ...this.rifCliente(n), testo: n.testo.trim() } }; },
  nomeFile(pref, t) { const d = new Date(); return pref + "_" + slug(t) + "_" + d.getFullYear() + due(d.getMonth() + 1) + due(d.getDate()) + "-" + due(d.getHours()) + due(d.getMinutes()) + due(d.getSeconds()) + ".cfc.txt"; },
  // dà "inviata" (passata al menu di condivisione), "scaricata" o "" (annullato)
  async consegna(obj, nome, titolo) {
    // .txt: Chrome per Android condivide solo alcuni tipi di file (non .json); il contenuto è comunque JSON
    const file = new File([JSON.stringify(obj, null, 1)], nome, { type: "text/plain" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: titolo }); return "inviata"; }
      catch (e) { if (e && e.name === "AbortError") return ""; }
    }
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: nome });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "scaricata";
  },
  async guida() {
    if (this.d.senzaGuida) return true;
    const r = await this.dialogo('<h3>Invia al PC</h3><p>Ora si apre il menu di condivisione di Android:</p><ol class="passi"><li>scegli <b>Drive</b>;</li><li>scegli la cartella <b>' + CARTELLA + '</b>;</li><li>tocca <b>Salva</b>.</li></ol>' +
      '<label class="check"><input type="checkbox" id="gNo"> Non mostrare più</label><div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button><button class="btn pri" data-chiudi="ok">Continua</button></div>',
      { input: e => { if (e.target.id === "gNo") { this.d.senzaGuida = e.target.checked; this.salva(); } } });
    if (r !== "ok") { this.d.senzaGuida = false; this.salva(); }
    return r === "ok";
  },
  async invia(s) {
    if (!s.voci.some(v => v.tipo === "esercizio")) { this.avviso("La scheda non ha esercizi.", true); return; }
    if (s.voci.some(v => v.tipo === "esercizio" && !v.codice && !(v.nome || "").trim())) { this.avviso("C'è un esercizio nuovo senza nome: completalo o toglilo.", true); return; }
    await this.spedisci(s, () => this.fileScambio(s), "scheda", s.titolo);
  },
  async inviaNota(n) {
    if (!n.testo.trim()) { this.avviso("La nota è vuota.", true); return; }
    // nel nome del file niente testo della nota
    await this.spedisci(n, () => this.fileNota(n), "nota", "veloce");
  },
  async spedisci(x, crea, pref, titolo) {
    this.salvaOra();
    if (!(await this.guida())) return;
    const modo = await this.consegna(crea(), this.nomeFile(pref, titolo), titolo);
    if (!modo) return;
    x.esportata = adesso(); if (x.esportata < x.modificata) x.esportata = x.modificata;
    x.modo = modo; this.salvaOra(); this.mostra();
    if (modo === "inviata") this.avviso("Segnata come inviata.", false, ["Non l'ho salvata", () => { x.esportata = ""; this.salva(); this.mostra(); }]);
    else this.avviso("File scaricato: caricalo in Drive nella cartella " + CARTELLA + ".", false, ["OK", () => {}]);
  },

  /* ---------- copia di sicurezza ---------- */
  async faiCopia() {
    const obj = { ...this.testata(FORMATO_COPIA), schede: this.d.schede, note: this.d.note, recenti: this.d.recenti, preferiti: this.d.preferiti };   // le etichette dei clienti restano sul telefono
    const modo = await this.consegna(obj, this.nomeFile("copia", "telefono"), "Copia CarinaFitCards");
    if (modo) { this.d.ultimaCopia = adesso(); this.salvaOra(); this.avviso(modo === "inviata" ? "Copia passata alla condivisione." : "Copia scaricata sul telefono: spostala su Drive."); }
  },
  async ripristina() {
    const testo = await this.scegliFile(); if (!testo) return;
    let j = null; try { j = JSON.parse(testo); } catch (_) {}
    const valide = (L, ok) => (Array.isArray(L) ? L : []).filter(x => x && typeof x.id === "string" && /^[a-z0-9]+$/i.test(x.id) && ok(x));
    if (!j || j.formato !== FORMATO_COPIA) { this.avviso("Il file scelto non è una copia di sicurezza di CarinaFitCards.", true); return; }
    let n = 0;
    const unisci = (mie, sue) => { for (const x of sue) { const i = mie.findIndex(y => y.id === x.id); if (i < 0) { mie.push(x); n++; } else if ((x.modificata || "") > (mie[i].modificata || "")) { mie[i] = x; n++; } } };
    unisci(this.d.schede, valide(j.schede, x => Array.isArray(x.voci)).map(x => ({ ...x, titolo: String(x.titolo || ""), voci: x.voci.filter(v => v && typeof v === "object").map(v => this.completa({ ...v, tipo: v.tipo || "esercizio" })) })));
    unisci(this.d.note, valide(j.note, x => typeof x.testo === "string"));
    for (const k of ["recenti", "preferiti"]) if (Array.isArray(j[k])) this.d[k] = [...new Set([...this.d[k], ...j[k].map(String)])];
    this.d.recenti = this.d.recenti.slice(0, 40);
    this.salvaOra(); this.mostra();
    this.avviso(n ? quanti(n, "elemento ripristinato.", "elementi ripristinati.") : "Sul telefono c'era già tutto.");
  },

  /* ---------- menu ---------- */
  async menu() {
    const C = this.cat, temi = [["", "Automatico"], ["chiaro", "Chiaro"], ["scuro", "Scuro"]];
    const r = await this.dialogo('<h3>CarinaFitCards sul telefono</h3>' +
      '<p class="muted small m0">' + (C ? 'Catalogo del ' + esc(dataIt(C.creato_il)) + ': <b>' + C.esercizi.length + ' esercizi</b>, ' + Object.keys(C.icone || {}).length + ' icone, ' + quanti((C.protocolli || []).length, "protocollo", "protocolli") + ', ' + quanti((C.clienti || []).length, "cliente", "clienti") + '.' : '<b>Catalogo non ancora caricato.</b>') + '</p>' +
      '<button class="scelta" data-chiudi="cat"><b>Aggiorna catalogo</b><span>Scegli catalogo-per-telefono.cfc.json da Drive (sul PC: Impostazioni › Telefono › Esporta).</span></button>' +
      '<button class="scelta" data-chiudi="coll"><b>Collega al PC</b><span>I dati si allineano da soli, senza inviare file.</span></button>' +
      '<button class="scelta" data-chiudi="copia"><b>Copia di sicurezza</b><span>Tutte le schede e le note in un file. Ultima: ' + (this.d.ultimaCopia ? esc(dataIt(this.d.ultimaCopia)) : "mai") + '.</span></button>' +
      '<button class="scelta" data-chiudi="rip"><b>Ripristina una copia</b><span>Aggiunge ciò che manca e tiene la versione più recente.</span></button>' +
      '<button class="scelta" data-chiudi="aiuto"><b>Come funziona</b><span>Dal telefono al PC in tre passi.</span></button>' +
      '<div class="fl">Aspetto<div class="seg">' + temi.map(([v, l]) => '<button data-aspetto="' + v + '" aria-selected="' + (this.d.tema === v) + '">' + l + '</button>').join("") + '</div></div>' +
      '<p class="muted small">Versione ' + VERSIONE_APP + ' · le schede restano su questo telefono finché non le elimini.</p>' +
      '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Chiudi</button></div>', {
      click: (e, chiudi, d) => { const b = e.target.closest("[data-aspetto]"); if (!b) return; this.d.tema = b.dataset.aspetto; this.salva(); this.tema(); for (const x of d.querySelectorAll("[data-aspetto]")) x.setAttribute("aria-selected", x === b); return false; } });
    if (r === "cat") return this.aggiornaCatalogo();
    if (r === "coll") return this.vai("#collega");
    if (r === "copia") return this.faiCopia();
    if (r === "rip") return this.ripristina();
    if (r === "aiuto") { this.d.senzaGuida = false; this.salva(); await this.dialogo('<h3>Come funziona</h3><ol class="passi">' +
      '<li>Prepara la scheda: «+ Esercizio» per il catalogo, «Altro» per esercizi nuovi, sezioni, gruppi e righe. Trascina ⠿ per spostare, scorri una riga a sinistra per toglierla. Oppure scrivi una nota veloce.</li>' +
      '<li>Tocca «Invia», scegli <b>Drive</b> e la cartella <b>' + CARTELLA + '</b>.</li>' +
      '<li>Sul PC: «+ Nuova scheda da…» › «Dal telefono». Se invii di nuovo una scheda già importata, il PC chiede se aggiornarla.</li></ol>' +
      '<p class="muted small">Per il cliente usa il codice (C012) o un riferimento senza cognome.</p><div class="azioni"><span class="sp"></span><button class="btn pri" data-chiudi="">Ho capito</button></div>'); }
  },

  /* L'app installata e una pagina del browser usano la stessa memoria: se l'altra ha cambiato qualcosa mentre questa era nascosta
     (per esempio ha collegato il telefono) riparto da ciò che è salvato, invece di coprirlo con i dati vecchi. */
  segno(nuovo) { try { if (nuovo) localStorage.setItem("cfc_tel_segno", nuovo); return localStorage.getItem("cfc_tel_segno") || ""; } catch (_) { return ""; } },
  altraFinestra() { if (this.segno() !== this._segno) { this._riparte = true; location.reload(); } },
  async avvia() {
    this._segno = this.segno();
    await this.carica(); await N.carica();
    this.tema(); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.tema());
    $("indietro").onclick = () => { if (this.rotta().vista !== "home") history.back(); };
    $("menu").onclick = () => N.attivo ? this.vai("#altro") : this.menu();
    // cambio di pagina (anche con il tasto Indietro di Android): chiudo la finestra aperta, quello che c'è scritto è già salvato
    window.addEventListener("hashchange", () => { const c = this._chiudi; this.mostra(); if (c && c === this._chiudi) c(null); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.salvaOra(); else this.altraFinestra(); });
    window.addEventListener("pageshow", e => { if (e.persisted) this.altraFinestra(); });   // tornata dalla memoria del browser
    // aperta direttamente su una scheda o sul catalogo: «indietro» deve tornare all'elenco
    if (location.hash && location.hash !== "#") { const h = location.hash; history.replaceState(null, "", "#"); history.pushState(null, "", h); }
    this.mostra(); N.avvia();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // chiede ad Android di non cancellare i dati per fare spazio
    if ("serviceWorker" in navigator && location.protocol === "https:") {
      const aveva = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (aveva) this.avviso("C'è una versione nuova dell'app.", false, ["Aggiorna", () => { this.salvaOra(); location.reload(); }]); });
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  },
};
