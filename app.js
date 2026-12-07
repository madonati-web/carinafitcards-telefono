"use strict";
/* CarinaFitCards per il telefono: prepara una scheda con il catalogo testuale (anche esercizi nuovi)
   e la salva su Google Drive come file di scambio; sul PC: «+ Nuova scheda da… › Dal telefono».
   Tutto resta sul telefono (localStorage); niente nomi di clienti: solo codice (C012) o un riferimento. */
const VERSIONE_APP = "1.0.0";
const FORMATO_SCHEDA = "carinafitcards-scheda", FORMATO_CATALOGO = "carinafitcards-catalogo", VERSIONE_FORMATO = 1;
const CHIAVE = "cfc_tel_v1";
const VERSIONI = [["", "Come da cliente"], ["illustrata", "Illustrata"], ["testuale", "Solo testo"], ["tabellare", "Tabella"]];

const $ = id => document.getElementById(id);
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function split(v) { return String(v || "").split(",").map(s => s.trim()).filter(Boolean); }
function due(n) { return String(n).padStart(2, "0"); }
function adesso() { const d = new Date(); return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()) + " " + due(d.getHours()) + ":" + due(d.getMinutes()); }
function dataIt(s) { const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d:\d\d))?/.exec(s || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] + (m[4] ? " " + m[4] : "") : ""; }
function slug(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "scheda"; }

const T = {
  d: { catalogo: null, schede: [], recenti: [] },
  sel: -1,
  f: { q: "", pos: "", dist: "", mostra: 60 },

  /* ---------- dati sul telefono ---------- */
  carica() {
    try { const j = JSON.parse(localStorage.getItem(CHIAVE) || "null"); if (j && Array.isArray(j.schede)) this.d = Object.assign(this.d, j); } catch (_) {}
  },
  salva() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.salvaOra(), 250);
  },
  salvaOra() {
    clearTimeout(this._t);
    try { localStorage.setItem(CHIAVE, JSON.stringify(this.d)); }
    catch (e) { this.avviso("Memoria del telefono piena: elimina qualche scheda vecchia.", true); }
  },
  scheda(id) { return this.d.schede.find(s => s.id === id); },
  esercizio(cod) { return cod && this.d.catalogo ? this.d.catalogo.esercizi.find(e => e.codice === cod) : null; },
  toccata(s) { s.modificata = adesso(); this.salva(); },

  /* ---------- navigazione (indirizzo dopo #) ---------- */
  rotta() {
    const p = (location.hash || "#").slice(1).split("/");
    return { vista: p[0] || "home", id: p[1] || "", sotto: p[2] || "" };
  },
  vai(h) { if (location.hash !== h) location.hash = h; else this.mostra(); },
  mostra() {
    const r = this.rotta(), s = r.id ? this.scheda(r.id) : null;
    $("indietro").hidden = r.vista === "home";
    document.body.classList.toggle("con-barra", true);
    if (r.vista === "s" && s && r.sotto === "catalogo") return this.vistaCatalogo(s);
    if (r.vista === "s" && s) return this.vistaScheda(s);
    if (r.vista !== "home") { history.replaceState(null, "", "#"); }
    this.vistaHome();
  },

  /* ---------- avvisi e finestre ---------- */
  avviso(t, err, azione) {
    const e = $("toast"); e.textContent = t; e.classList.toggle("err", !!err); e.classList.add("on");
    e.style.pointerEvents = azione ? "auto" : "none";
    if (azione) { const b = document.createElement("button"); b.className = "btn link"; b.style.color = "#fff"; b.style.marginLeft = "10px"; b.textContent = azione[0]; b.onclick = () => { e.classList.remove("on"); azione[1](); }; e.appendChild(b); }
    clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove("on"), err ? 6000 : azione ? 6000 : 2200);
  },
  dialogo(html, opz = {}) {
    const d = $("dlg");
    d.innerHTML = html;
    return new Promise(res => {
      const chiudi = v => { this._chiudi = null; if (d.open) d.close(); d.onclick = null; res(v); };
      this._chiudi = chiudi;
      d.onclick = e => {
        if (e.target === d) return chiudi(null);   // tocco fuori dalla finestra
        const b = e.target.closest("[data-chiudi]");
        if (opz.click && opz.click(e, chiudi, d) === false) return;
        if (b) chiudi(b.dataset.chiudi === "" ? null : b.dataset.chiudi);
      };
      d.oncancel = e => { e.preventDefault(); chiudi(null); };
      d.showModal();
      if (opz.pronto) opz.pronto(d, chiudi);
    });
  },
  async conferma(titolo, testo, si) {
    return (await this.dialogo('<h3>' + esc(titolo) + '</h3><p>' + esc(testo) + '</p><div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button><button class="btn pri" data-chiudi="si">' + esc(si || "Sì") + '</button></div>')) === "si";
  },
  barra(html) {
    let b = $("barra");
    if (!html) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "barra"; b.className = "barra"; document.body.appendChild(b); }
    b.innerHTML = html;
    return b;
  },

  /* ---------- elenco delle schede ---------- */
  vistaHome() {
    $("titoloPagina").innerHTML = "<b>Carina</b>FitCards";
    const C = this.d.catalogo;
    const L = [...this.d.schede].sort((a, b) => (b.modificata || "").localeCompare(a.modificata || ""));
    $("main").innerHTML =
      (C ? '' : '<div class="nota"><b>Manca il catalogo degli esercizi.</b><br>Sul PC: Impostazioni › Telefono › «Esporta il catalogo per il telefono». Poi qui tocca «Carica il catalogo» e scegli il file da Drive (cartella CarinaFitCards-telefono).<div class="riga-btn" style="margin-top:8px"><button class="btn pri" id="caricaCat">Carica il catalogo</button></div></div>') +
      (L.length ? L.map(s => {
        const n = s.voci.filter(v => v.tipo === "esercizio").length, nuovi = s.voci.filter(v => v.tipo === "esercizio" && !v.codice).length;
        const stato = s.esportata ? (s.esportata >= s.modificata ? '<span class="badge ok">salvata su Drive</span>' : '<span class="badge">modificata dopo il salvataggio</span>') : '';
        return '<button class="scheda-el" data-apri="' + esc(s.id) + '"><b>' + esc(s.titolo || "Senza titolo") + '</b><span>' +
          esc([s.cliente, n + (n === 1 ? " esercizio" : " esercizi"), dataIt(s.modificata)].filter(Boolean).join(" · ")) + '</span>' +
          (nuovi ? '<span class="badge nuovo">' + nuovi + (nuovi === 1 ? " nuovo" : " nuovi") + '</span>' : '') + stato + '</button>';
      }).join("") : '<p class="vuoto">Nessuna scheda sul telefono.<br>Tocca «+ Nuova scheda» per iniziare.</p>');
    this.barra('<button class="btn pri" id="nuova">+ Nuova scheda</button>');
    $("main").onclick = e => {
      const a = e.target.closest("[data-apri]"); if (a) { this.sel = -1; return this.vai("#s/" + a.dataset.apri); }
      if (e.target.id === "caricaCat") this.aggiornaCatalogo();
    };
    $("barra").onclick = e => { if (e.target.id === "nuova") this.nuovaScheda(); };
  },
  nuovaScheda() {
    const s = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titolo: "Scheda di allenamento", cliente: "", versione: "",
                note_iniziali: "", note_generali: "", voci: [], creata: adesso(), modificata: adesso(), esportata: "" };
    this.d.schede.push(s); this.salva(); this.sel = -1;
    this.vai("#s/" + s.id);
    setTimeout(() => { const t = $("sTit"); if (t) { t.focus(); t.select(); } }, 50);
  },

  /* ---------- scheda ---------- */
  esEsercizio(v) { return v.tipo === "esercizio"; },
  dopoGruppo(s, i) {
    const p = s.voci[i - 1];
    return !!p && (p.tipo === "gruppo" || (this.esEsercizio(p) && !!p.sottovoce && this.dopoGruppo(s, i - 1)));
  },
  dosaggio(v) {
    const parti = [];
    if (v.serie || v.ripetizioni) parti.push([v.serie, v.ripetizioni].filter(Boolean).join(" × "));
    if (v.recupero) parti.push("rec. " + v.recupero);
    return parti.join(" · ");
  },
  rigaVoce(s, v, i) {
    const sel = i === this.sel ? " sel" : "";
    if (v.tipo === "sezione") return '<button class="voce sezione' + sel + '" data-i="' + i + '"><span class="t"><b>' + esc(v.titolo || "(sezione senza titolo)") + '</b></span></button>';
    if (v.tipo === "gruppo") return '<button class="voce gruppo' + sel + '" data-i="' + i + '"><span class="t"><b>' + esc(v.titolo || "(gruppo senza titolo)") + '</b><span>gruppo numerato: gli esercizi sotto sono 1. 2. 3.…</span></span></button>';
    if (v.tipo === "testo") return '<button class="voce' + sel + '" data-i="' + i + '"><span class="t"><b style="font-weight:400">– ' + esc(v.testo || "(riga libera vuota)") + '</b></span></button>';
    if (v.tipo === "vuota") return '<button class="voce vuota' + sel + '" data-i="' + i + '">riga vuota</button>';
    let num = "";
    if (v.sottovoce && this.dopoGruppo(s, i)) { let k = 1; for (let j = i - 1; j >= 0 && s.voci[j].tipo !== "gruppo"; j--) k++; num = k + "."; }
    const info = [v.dettaglio, this.dosaggio(v)].filter(Boolean).join(" · ");
    return '<button class="voce' + (num ? " sotto" : "") + sel + '" data-i="' + i + '"><span class="n">' + esc(num) + '</span><span class="t"><b>' + esc(v.nome || "(senza nome)") +
      (v.codice ? '' : ' <span class="badge nuovo">nuovo</span>') + '</b><span>' + esc(info) + '</span></span></button>';
  },
  vistaScheda(s) {
    $("titoloPagina").textContent = s.titolo || "Scheda";
    const n = s.voci.filter(v => v.tipo === "esercizio").length;
    $("main").innerHTML =
      '<div class="card colonna">' +
        '<label class="fl">Titolo<input class="inp titolo-inp" id="sTit" value="' + esc(s.titolo) + '"></label>' +
        '<div class="griglia2"><label class="fl">Cliente (codice o riferimento)<input class="inp" id="sCli" value="' + esc(s.cliente) + '" placeholder="es. C012 o iniziali" autocomplete="off"></label>' +
        '<label class="fl">Formato<select class="inp" id="sVer">' + VERSIONI.map(([v, l]) => '<option value="' + v + '"' + (v === (s.versione || "") ? " selected" : "") + '>' + l + '</option>').join("") + '</select></label></div>' +
        '<p class="muted small" style="margin:0">Niente nome e cognome: il file passa da Google Drive. Il cliente si conferma sul PC.</p>' +
        '<details' + (s.note_iniziali ? " open" : "") + '><summary>Indicazioni iniziali</summary><textarea class="inp" id="sNi" rows="3" placeholder="es. Riscaldamento 10 minuti di cyclette">' + esc(s.note_iniziali) + '</textarea></details>' +
      '</div>' +
      '<div class="voci" id="voci">' + (s.voci.length ? s.voci.map((v, i) => this.rigaVoce(s, v, i)).join("") : '<p class="vuoto">Scheda vuota: tocca «+ Esercizio» per scegliere dal catalogo, o «+ Altro» per sezioni, gruppi, righe ed esercizi nuovi.</p>') + '</div>' +
      '<div class="card colonna"><label class="fl">Note finali<textarea class="inp" id="sNg" rows="3" placeholder="es. Stretching finale, bere acqua…">' + esc(s.note_generali) + '</textarea></label>' +
        '<p class="muted small" style="margin:0">' + n + (n === 1 ? " esercizio" : " esercizi") + ' · creata ' + esc(dataIt(s.creata)) + (s.esportata ? ' · salvata su Drive ' + esc(dataIt(s.esportata)) : '') + '</p>' +
        '<div class="riga-btn"><button class="btn" id="sDup">Duplica scheda</button><button class="btn danger" id="sDel">Elimina scheda</button></div></div>';
    this.barra('<button class="btn" id="bEs">+ Esercizio</button><button class="btn" id="bAltro">+ Altro</button><button class="btn pri" id="bDrive">Salva su Drive</button>');
    const m = $("main");
    m.oninput = e => {
      const k = { sTit: "titolo", sCli: "cliente", sNi: "note_iniziali", sNg: "note_generali" }[e.target.id];
      if (k) { s[k] = e.target.value; if (k === "titolo") $("titoloPagina").textContent = s.titolo || "Scheda"; this.toccata(s); }
    };
    m.onchange = e => { if (e.target.id === "sVer") { s.versione = e.target.value; this.toccata(s); } };
    m.onclick = async e => {
      const b = e.target.closest("[data-i]"); if (b) { this.sel = +b.dataset.i; return this.modificaVoce(s, this.sel); }
      if (e.target.id === "sDel") {
        if (!(await this.conferma("Eliminare la scheda?", "«" + (s.titolo || "Senza titolo") + "» viene tolta dal telefono. Se l'hai salvata su Drive, il file su Drive resta.", "Elimina"))) return;
        this.d.schede = this.d.schede.filter(x => x !== s); this.salvaOra(); history.replaceState(null, "", "#"); this.mostra();
      }
      if (e.target.id === "sDup") {
        const c = JSON.parse(JSON.stringify(s));
        Object.assign(c, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titolo: s.titolo + " (copia)", creata: adesso(), modificata: adesso(), esportata: "" });
        this.d.schede.push(c); this.salva(); this.sel = -1; this.vai("#s/" + c.id); this.avviso("Scheda duplicata.");
      }
    };
    $("barra").onclick = e => {
      if (e.target.id === "bEs") { this.f.mostra = 60; this.vai("#s/" + s.id + "/catalogo"); }
      if (e.target.id === "bAltro") this.aggiungiAltro(s);
      if (e.target.id === "bDrive") this.esporta(s);
    };
    if (this.sel >= 0) { const el = m.querySelector('[data-i="' + this.sel + '"]'); if (el) el.scrollIntoView({ block: "center" }); }
  },
  aggiungi(s, v) {
    if (this.esEsercizio(v) && this.dopoGruppo(s, s.voci.length)) v.sottovoce = true;
    s.voci.push(v); this.sel = s.voci.length - 1; this.toccata(s);
  },
  voceDaCatalogo(e) {
    const P = (this.d.catalogo && this.d.catalogo.predefiniti) || {};
    let serie = P.serie || "", rip = P.ripetizioni || "", rec = P.recupero || "";
    const m = /^\s*(\d+)\s*[x×]\s*([^·]+?)\s*(?:·\s*rec\.?\s*(.+))?$/i.exec(e.dosaggio_tipico || "");
    if (m) { serie = m[1]; rip = m[2].trim(); if (m[3]) rec = m[3].trim(); }
    return { tipo: "esercizio", codice: e.codice, nome: e.nome, distretto: (split(e.distretto)[0] || "").toUpperCase(), dettaglio: "",
             serie, ripetizioni: rip, recupero: rec, note: "", alternativa: "", attenzione: "", sottovoce: false };
  },
  async aggiungiAltro(s) {
    const r = await this.dialogo('<h3>Aggiungi alla scheda</h3>' +
      '<button class="scelta" data-chiudi="nuovo"><b>Esercizio nuovo</b><span>Non è nel catalogo: sul PC andrà in Proposte IA, da approvare.</span></button>' +
      '<button class="scelta" data-chiudi="sezione"><b>Sezione</b><span>Titolo di blocco: A. GAMBE, GIORNO 1…</span></button>' +
      '<button class="scelta" data-chiudi="gruppo"><b>Gruppo numerato</b><span>es. QUADRUPEDIA: gli esercizi aggiunti subito dopo diventano 1. 2. 3.</span></button>' +
      '<button class="scelta" data-chiudi="testo"><b>Riga libera</b><span>Testo senza dosaggio: Camminata 20\'…</span></button>' +
      '<button class="scelta" data-chiudi="vuota"><b>Riga vuota</b><span>Uno spazio nella stampa (chiude un gruppo numerato).</span></button>' +
      '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>');
    if (!r) return;
    if (r === "nuovo") return this.esercizioNuovo(s, "");
    const v = r === "testo" ? { tipo: "testo", testo: "" } : r === "vuota" ? { tipo: "vuota" } : { tipo: r, titolo: "" };
    this.aggiungi(s, v); this.vistaScheda(s);
    if (r !== "vuota") this.modificaVoce(s, this.sel);
  },
  async esercizioNuovo(s, nome) {
    const v = this.voceDaCatalogo({ codice: "", nome: nome || "" });
    Object.assign(v, { codice: "", posizione: "", attrezzi: "", categoria: "", descrizione: "" });
    this.aggiungi(s, v);
    // dal catalogo torno alla scheda prima di aprire la finestra (il cambio di pagina chiude le finestre aperte)
    if (this.rotta().sotto) await new Promise(r => { window.addEventListener("hashchange", r, { once: true }); history.back(); });
    this.vistaScheda(s);
    const ok = await this.modificaVoce(s, this.sel, true);
    if (!ok && !String(v.nome || "").trim()) {
      s.voci.splice(s.voci.indexOf(v), 1); this.sel = -1; this.toccata(s);
      const r = this.rotta(); if (r.vista === "s" && r.id === s.id && !r.sotto) this.vistaScheda(s);
    }
  },
  async modificaVoce(s, i, nuovo) {
    const v = s.voci[i]; if (!v) return;
    const E = this.elenchi(), opz = (vals, cur, vuota) => (vuota ? '<option value="">' + vuota + '</option>' : '') + vals.map(x => '<option' + (x === cur ? " selected" : "") + '>' + esc(x) + '</option>').join("");
    let corpo = "";
    if (v.tipo === "sezione" || v.tipo === "gruppo") corpo = '<label class="fl">' + (v.tipo === "sezione" ? "Titolo della sezione" : "Titolo del gruppo numerato") + '<input class="inp" data-k="titolo" value="' + esc(v.titolo) + '" placeholder="' + (v.tipo === "sezione" ? "es. A. GAMBE" : "es. QUADRUPEDIA") + '"></label>';
    else if (v.tipo === "testo") corpo = '<label class="fl">Testo<textarea class="inp" data-k="testo" rows="3" placeholder="es. Camminata 20\'">' + esc(v.testo) + '</textarea></label>';
    else if (v.tipo === "vuota") corpo = '<p class="muted">Riga vuota: nella stampa lascia uno spazio.</p>';
    else {
      const c = this.esercizio(v.codice);
      corpo = (v.codice ? '<p class="muted small" style="margin:0">' + esc(v.codice) + (c && c.posizione ? " · " + esc(c.posizione) : "") + (c && c.attrezzi ? " · " + esc(c.attrezzi) : "") + '</p>' : '<div class="nota">Esercizio nuovo: sul PC finirà in Proposte IA, da approvare prima che entri nel catalogo.</div>') +
        '<label class="fl">Nome<input class="inp" data-k="nome" value="' + esc(v.nome) + '" placeholder="es. Ponte glutei monopodalico"></label>' +
        (v.codice ? '' :
          '<div class="griglia2"><label class="fl">Posizione<select class="inp" data-k="posizione">' + opz(E.posizione, v.posizione, "—") + '</select></label>' +
          '<label class="fl">Distretto<select class="inp" data-k="distretto">' + opz(E.distretto.map(x => x.toUpperCase()), v.distretto, "—") + '</select></label></div>' +
          '<label class="fl">Attrezzi<input class="inp" data-k="attrezzi" value="' + esc(v.attrezzi) + '" list="lAttr" placeholder="vuoto = corpo libero"></label><datalist id="lAttr">' + E.attrezzi.map(x => '<option value="' + esc(x) + '">').join("") + '</datalist>' +
          '<label class="fl">Descrizione (come si esegue)<textarea class="inp" data-k="descrizione" rows="3">' + esc(v.descrizione) + '</textarea></label>') +
        '<label class="fl">Dettaglio<input class="inp" data-k="dettaglio" value="' + esc(v.dettaglio) + '" placeholder="es. lato destro, elastico verde"></label>' +
        '<div class="griglia3"><label class="fl">Serie<input class="inp" data-k="serie" value="' + esc(v.serie) + '" inputmode="numeric"></label>' +
        '<label class="fl">Ripetizioni<input class="inp" data-k="ripetizioni" value="' + esc(v.ripetizioni) + '"></label>' +
        '<label class="fl">Recupero<input class="inp" data-k="recupero" value="' + esc(v.recupero) + '"></label></div>' +
        '<label class="fl">Note<input class="inp" data-k="note" value="' + esc(v.note) + '"></label>' +
        '<details' + (v.alternativa || v.attenzione ? " open" : "") + '><summary>Alternativa e attenzione</summary><div class="colonna">' +
          '<label class="fl">Alternativa<input class="inp" data-k="alternativa" value="' + esc(v.alternativa) + '"></label>' +
          '<label class="fl">Attenzione<input class="inp" data-k="attenzione" value="' + esc(v.attenzione) + '"></label></div></details>' +
        (this.dopoGruppo(s, i) ? '<label class="check"><input type="checkbox" data-k="sottovoce"' + (v.sottovoce ? " checked" : "") + '> Fa parte del gruppo numerato</label>' : '');
    }
    const muovi = '<div class="riga-btn"><button class="btn" data-m="-1" aria-label="Sposta su">↑ Su</button><button class="btn" data-m="1" aria-label="Sposta giù">↓ Giù</button>' +
      (v.tipo !== "vuota" ? '<button class="btn" data-m="dup">Duplica</button>' : '') + '<button class="btn danger" data-m="del">Togli</button></div>';
    const tit = { sezione: "Sezione", gruppo: "Gruppo numerato", testo: "Riga libera", vuota: "Riga vuota" }[v.tipo] || (nuovo ? "Esercizio nuovo" : "Esercizio");
    const r = await this.dialogo('<h3>' + tit + ' <span class="muted small" id="pos">(' + (i + 1) + ' di ' + s.voci.length + ')</span></h3><div class="colonna">' + corpo + muovi +
      '<div class="azioni"><span class="sp"></span><button class="btn pri" data-chiudi="ok">Fatto</button></div></div>', {
      pronto: d => { const f = d.querySelector('[data-k="' + (nuovo || v.tipo !== "esercizio" ? (v.tipo === "testo" ? "testo" : v.tipo === "esercizio" ? "nome" : "titolo") : "serie") + '"]'); if (f && (nuovo || v.tipo !== "esercizio")) f.focus(); },
      click: (e, chiudi, d) => {
        const b = e.target.closest("[data-m]"); if (!b) return;
        const k = s.voci.indexOf(v), m = b.dataset.m;
        if (m === "del") {
          s.voci.splice(k, 1); this.sel = -1; this.toccata(s); chiudi("del");
          this.vistaScheda(s);
          this.avviso("Riga tolta.", false, ["Annulla", () => { s.voci.splice(k, 0, v); this.sel = k; this.toccata(s); this.vistaScheda(s); }]);
          return false;
        }
        if (m === "dup") { const c = JSON.parse(JSON.stringify(v)); s.voci.splice(k + 1, 0, c); this.sel = k + 1; this.toccata(s); chiudi("dup"); this.vistaScheda(s); this.avviso("Riga duplicata."); return false; }
        const a = k + (+m); if (a < 0 || a >= s.voci.length) return false;
        s.voci.splice(k, 1); s.voci.splice(a, 0, v); this.sel = a; this.toccata(s);
        d.querySelector("#pos").textContent = "(" + (a + 1) + " di " + s.voci.length + ")";
        this.vistaScheda(s);
        return false;
      } });
    // i valori si leggono alla chiusura (anche toccando fuori dalla finestra)
    if (r !== "del" && r !== "dup") {
      for (const el of $("dlg").querySelectorAll("[data-k]")) v[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value.trim();
      if (v.tipo === "esercizio" && !v.nome && !v.codice && nuovo) return false;
      this.toccata(s);
      const r2 = this.rotta();
      if (r2.vista === "s" && r2.id === s.id && !r2.sotto) this.vistaScheda(s);
    }
    return true;
  },
  elenchi() {
    const E = (this.d.catalogo && this.d.catalogo.elenchi) || {};
    return { posizione: E.posizione || ["in piedi", "seduto", "supino", "prono", "quadrupedia", "di fianco"], distretto: E.distretto || [], attrezzi: E.attrezzi || [] };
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
  vistaCatalogo(s) {
    $("titoloPagina").textContent = "Aggiungi esercizi";
    const C = this.d.catalogo, E = this.elenchi(), f = this.f;
    this._aggiunti = 0;
    $("main").innerHTML =
      '<div class="cerca"><input class="inp" id="cQ" type="search" placeholder="Cerca per nome, attrezzo, codice…" value="' + esc(f.q) + '" autocomplete="off">' +
        '<div class="chips" id="cPos">' + ["", ...E.posizione].map(p => '<button class="chip" data-pos="' + esc(p) + '" aria-pressed="' + (f.pos === p) + '">' + esc(p || "tutte") + '</button>').join("") + '</div>' +
        (E.distretto.length ? '<select class="inp" id="cDist"><option value="">Distretto: tutti</option>' + E.distretto.map(x => '<option' + (x === f.dist ? " selected" : "") + '>' + esc(x) + '</option>').join("") + '</select>' : '') +
      '</div><div class="voci" id="cLista"></div>';
    this.barra('<button class="btn" id="cNuovo">Esercizio nuovo</button><button class="btn pri" id="cFine">Fine</button>');
    const lista = () => this.listaCatalogo(s);
    $("cQ").oninput = e => { f.q = e.target.value; f.mostra = 60; lista(); };
    if ($("cDist")) $("cDist").onchange = e => { f.dist = e.target.value; f.mostra = 60; lista(); };
    $("cPos").onclick = e => { const b = e.target.closest("[data-pos]"); if (!b) return; f.pos = b.dataset.pos; f.mostra = 60; for (const x of $("cPos").children) x.setAttribute("aria-pressed", x === b); lista(); };
    $("cLista").onclick = e => {
      const b = e.target.closest("[data-cod]");
      if (b) {
        const es = this.esercizio(b.dataset.cod); if (!es) return;
        this.aggiungi(s, this.voceDaCatalogo(es));
        this.d.recenti = [es.codice, ...this.d.recenti.filter(c => c !== es.codice)].slice(0, 40);
        b.classList.add("aggiunto"); b.querySelector(".piu").textContent = "✓";
        setTimeout(() => { b.classList.remove("aggiunto"); b.querySelector(".piu").textContent = "+"; }, 900);
        this._aggiunti++; this.avviso("Aggiunto: " + es.nome + " (" + this._aggiunti + " in questa ricerca)");
        return;
      }
      if (e.target.id === "cAltri") { f.mostra += 100; lista(); }
      if (e.target.id === "cCrea") this.esercizioNuovo(s, f.q);
    };
    $("barra").onclick = e => {
      if (e.target.id === "cFine") history.back();
      if (e.target.id === "cNuovo") this.esercizioNuovo(s, f.q);
    };
    if (!C) $("cLista").innerHTML = '<div class="nota">Il catalogo non è ancora sul telefono. Puoi aggiungere esercizi nuovi, oppure caricare il catalogo dal menu ☰.</div>';
    else { lista(); if (!f.q) $("cQ").focus(); }
  },
  listaCatalogo(s) {
    const C = this.d.catalogo, f = this.f, rec = this.d.recenti;
    const pos = p => { const i = rec.indexOf(p.codice); return i < 0 ? 999 : i; };
    let L = C.esercizi.filter(e =>
      (!f.pos || split(e.posizione).includes(f.pos) || e.posizione === f.pos) &&
      (!f.dist || split(e.distretto).map(x => x.toLowerCase()).includes(f.dist.toLowerCase())) &&
      this.corrisponde(f.q, [e.nome, e.codice, e.attrezzi, e.tag, e.distretto, e.posizione, e.categoria].join(" ")));
    L.sort((a, b) => (f.q ? 0 : pos(a) - pos(b)) || (b.usi || 0) - (a.usi || 0) || a.nome.localeCompare(b.nome, "it"));
    const tot = L.length; L = L.slice(0, f.mostra);
    $("cLista").innerHTML = (L.length ? L.map(e => '<button class="es" data-cod="' + esc(e.codice) + '"><span class="t"><b>' + esc(e.nome) + '</b><span>' +
        esc([e.posizione, e.attrezzi || "corpo libero", e.codice].filter(Boolean).join(" · ")) + '</span></span><span class="piu" aria-hidden="true">+</span></button>').join("")
      : '<p class="vuoto">Nessun esercizio trovato.</p>') +
      (tot > L.length ? '<button class="btn" id="cAltri">Mostra altri (' + (tot - L.length) + ')</button>' : '') +
      (f.q ? '<button class="btn" id="cCrea">Non c\'è? Crea «' + esc(f.q) + '» come esercizio nuovo</button>' : '');
  },
  async aggiornaCatalogo() {
    const testo = await new Promise(res => {
      const inp = Object.assign(document.createElement("input"), { type: "file" });
      inp.onchange = () => { const f = inp.files[0]; if (!f) return res(null); f.text().then(res, () => res(null)); };
      inp.click();
    });
    if (!testo) return;
    let j = null; try { j = JSON.parse(testo); } catch (_) {}
    if (!j || j.formato !== FORMATO_CATALOGO || !Array.isArray(j.esercizi)) { this.avviso("Il file scelto non è il catalogo di CarinaFitCards (catalogo-per-telefono.cfc.json).", true); return; }
    if ((j.versione_formato || 0) > VERSIONE_FORMATO) { this.avviso("Il catalogo viene da una versione più nuova del programma: aggiorna l'app del telefono (riaprila con la rete).", true); return; }
    this.d.catalogo = { creato_il: j.creato_il || "", esercizi: j.esercizi.filter(e => e && e.codice && e.nome), elenchi: j.elenchi || {}, predefiniti: j.predefiniti || {} };
    this.salvaOra();
    this.avviso("Catalogo caricato: " + this.d.catalogo.esercizi.length + " esercizi.");
    this.mostra();
  },

  /* ---------- file di scambio ---------- */
  fileScambio(s) {
    const cli = (s.cliente || "").trim(), codice = /^c\d{3,5}$/i.test(cli);
    const voci = s.voci.map(v => {
      const o = {};
      for (const [k, x] of Object.entries(v)) if (x !== "" && x !== false && x != null) o[k] = x;
      return o;
    });
    return { formato: FORMATO_SCHEDA, versione_formato: VERSIONE_FORMATO, app: "CarinaFitCards telefono " + VERSIONE_APP, creato_il: adesso(),
             catalogo_del: (this.d.catalogo && this.d.catalogo.creato_il) || "",
             scheda: { titolo: s.titolo, cliente: codice ? cli.toUpperCase() : "", rif_cliente: codice ? "" : cli, versione: s.versione || "",
                       note_iniziali: s.note_iniziali, note_generali: s.note_generali, voci } };
  },
  async esporta(s) {
    if (!s.voci.some(v => v.tipo === "esercizio")) { this.avviso("La scheda non ha esercizi.", true); return; }
    const senzaNome = s.voci.filter(v => v.tipo === "esercizio" && !v.codice && !(v.nome || "").trim()).length;
    if (senzaNome) { this.avviso("C'è un esercizio nuovo senza nome: completalo o toglilo.", true); return; }
    const obj = this.fileScambio(s), d = new Date();
    // .txt: Chrome per Android condivide solo alcuni tipi di file (non .json); il contenuto è comunque JSON
    const nome = "scheda_" + slug(s.titolo) + "_" + d.getFullYear() + due(d.getMonth() + 1) + due(d.getDate()) + "-" + due(d.getHours()) + due(d.getMinutes()) + ".cfc.txt";
    const file = new File([JSON.stringify(obj, null, 1)], nome, { type: "text/plain" });
    let fatto = false;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: s.titolo }); fatto = true; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    if (!fatto) {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: nome });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      this.avviso("File scaricato: caricalo in Drive nella cartella CarinaFitCards-telefono.");
    } else this.avviso("Scegli «Salva su Drive» e la cartella CarinaFitCards-telefono.");
    s.esportata = adesso(); if (s.esportata < s.modificata) s.esportata = s.modificata;
    this.salvaOra();
    if (this.rotta().vista === "s") this.vistaScheda(s);
  },

  /* ---------- menu ---------- */
  async menu() {
    const C = this.d.catalogo;
    const r = await this.dialogo('<h3>CarinaFitCards sul telefono</h3>' +
      '<p class="muted small" style="margin-top:0">' + (C ? 'Catalogo: <b>' + C.esercizi.length + ' esercizi</b>' + (C.creato_il ? ', esportato dal PC il ' + esc(dataIt(C.creato_il)) : '') : '<b>Catalogo non ancora caricato.</b>') + '</p>' +
      '<button class="scelta" data-chiudi="cat"><b>Aggiorna catalogo</b><span>Scegli il file catalogo-per-telefono.cfc.json da Drive (sul PC: Impostazioni › Telefono › Esporta).</span></button>' +
      '<button class="scelta" data-chiudi="aiuto"><b>Come funziona</b><span>Dal telefono al PC in tre passi.</span></button>' +
      '<p class="muted small">Versione ' + VERSIONE_APP + ' · le schede restano su questo telefono finché non le elimini.</p>' +
      '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Chiudi</button></div>');
    if (r === "cat") return this.aggiornaCatalogo();
    if (r === "aiuto") await this.dialogo('<h3>Come funziona</h3><ol style="padding-left:20px;margin:0 0 8px;line-height:1.5">' +
      '<li>Prepara la scheda: «+ Esercizio» per il catalogo, «+ Altro» per esercizi nuovi, sezioni, gruppi numerati e righe.</li>' +
      '<li>Tocca «Salva su Drive», scegli <b>Drive</b> e la cartella <b>CarinaFitCards-telefono</b>.</li>' +
      '<li>Sul PC, in CarinaFitCards: «+ Nuova scheda da…» › «Dal telefono»: la scheda si apre pronta da finire e stampare. Gli esercizi nuovi vanno in Proposte IA.</li></ol>' +
      '<p class="muted small">Per il cliente scrivi il codice (C012) o un riferimento senza cognome.</p><div class="azioni"><span class="sp"></span><button class="btn pri" data-chiudi="">Ho capito</button></div>');
  },

  avvia() {
    this.carica();
    $("indietro").onclick = () => { if (this.rotta().vista === "home") return; history.back(); };
    $("menu").onclick = () => this.menu();
    // cambio di pagina (anche con il tasto Indietro di Android): chiudo la finestra aperta, salvando quello che c'è scritto
    window.addEventListener("hashchange", () => { this.mostra(); if (this._chiudi) this._chiudi(null); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.salvaOra(); });
    // aperta direttamente su una scheda o sul catalogo: «indietro» deve tornare all'elenco
    if (location.hash && location.hash !== "#") { const h = location.hash; history.replaceState(null, "", "#"); history.pushState(null, "", h); }
    this.mostra();
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  },
};
T.avvia();
