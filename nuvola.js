"use strict";
/* Collegamento continuo con i PC tramite il «ponte» (Google Apps Script nell'account dell'istruttrice).
   Il telefono tiene una copia dei dati pubblicati dal PC e mette in coda le modifiche: un PC le applica e il
   risultato torna qui. Senza rete tutto resta in coda, quindi si può lavorare lo stesso.
   In questo file non c'è nessuna chiave: la riceve il telefono quando lo si collega dal PC. */
const N = {
  conf: null,          // { url, chiave, n, collegato }
  ind: null, pc: "",   // indice in uso e PC che l'ha pubblicato
  parti: {},           // nome della parte -> contenuto
  visti: {},           // operazioni già confermate a questo telefono (id -> giorno)
  indici: {},          // ultimo indice ricevuto da ogni PC
  ops: [],             // operazioni non ancora confermate, in ordine
  rif: {},             // operazione -> { codice, scheda, protocollo } assegnati dal PC
  errori: [],          // operazioni rifiutate dal PC (il contenuto si può riaprire)
  M: null,             // dati mostrati: copia del PC + modifiche in coda
  stato: { quando: "", errore: "", rete: true, visto: 0 },

  get attivo() { return !!(this.conf && this.conf.chiave); },
  get pronto() { return this.attivo && !!this.M; },

  /* ---------- memoria del telefono ---------- */
  async togli(...k) { const db = await Archivio.apri(); return new Promise((ok, no) => { const t = db.transaction("kv", "readwrite"); for (const x of k) t.objectStore("kv").delete(x); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); },
  async chiavi(pref) { const db = await Archivio.apri(); return new Promise((ok, no) => { const r = db.transaction("kv").objectStore("kv").getAllKeys(); r.onsuccess = () => ok(r.result.filter(k => String(k).startsWith(pref))); r.onerror = () => no(r.error); }); },
  async carica() {
    try {
      this.conf = (await Archivio.leggi("n:conf")) || null;
      this.ops = (await Archivio.leggi("n:ops")) || [];
      this.rif = (await Archivio.leggi("n:rif")) || {};
      this.errori = (await Archivio.leggi("n:errori")) || [];
      this.visti = (await Archivio.leggi("n:visti")) || {};
      const u = await Archivio.leggi("n:uso");
      if (u) {
        this.pc = u.pc; this.ind = u.ind; this._impronta = u.h; this.stato.quando = u.quando || "";
        for (const [n, h] of Object.entries(u.ind.parti)) this.parti[n] = await Archivio.leggi("p:" + h);
        if (Object.values(this.parti).some(x => !x)) { this.ind = null; this.parti = {}; }
      }
    } catch (_) {}
    this.componi();
  },
  async salvaOps() { if (T._riparte) return; T._segno = T.segno(nuovoId()); await Archivio.scrivi("n:ops", this.ops); await Archivio.scrivi("n:rif", this.rif); await Archivio.scrivi("n:errori", this.errori); await Archivio.scrivi("n:visti", this.visti); },

  /* ---------- ponte ---------- */
  async chiama(a, dati = {}, conf = this.conf) {
    let r, t;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 60000);
    try {
      // text/plain: è una richiesta semplice, il browser non chiede prima il permesso al server (Apps Script non risponde a OPTIONS)
      r = await fetch(conf.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...dati, k: conf.chiave, a }), signal: stop.signal, credentials: "omit", cache: "no-store" });
      t = await r.text();
    } catch (_) { throw Object.assign(new Error("Manca la rete."), { codice: "rete" }); }
    finally { clearTimeout(timer); }
    let j; try { j = JSON.parse(t); } catch (_) { throw Object.assign(new Error("Il collegamento con Google non risponde come previsto."), { codice: "ponte" }); }
    if (j.errore) throw Object.assign(new Error(j.errore), { codice: j.codice });
    return j;
  },
  urlDa(id) {
    if (/^http:\/\/127\.0\.0\.1:\d+$/.test(id) && location.hostname === "127.0.0.1") return id;   // solo per le prove sul PC
    return /^[\w-]{20,120}$/.test(id) ? "https://script.google.com/macros/s/" + id + "/exec" : "";
  },
  async collega(id, codice) {
    const url = this.urlDa(id); if (!url) throw new Error("Il collegamento non è valido: creane uno nuovo sul PC.");
    const r = await this.chiama("abbina", { codice, nome: this.nomeTelefono() }, { url, chiave: "" });
    this.conf = { url, chiave: r.chiave, n: r.n, collegato: adesso() };
    this.ops = []; this.rif = {}; this.errori = []; this.visti = {}; this.indici = {}; this.ind = null; this.parti = {};
    await Archivio.scrivi("n:conf", this.conf); await this.salvaOps();
  },
  nomeTelefono() { const m = /Android[^;]*;\s*([^;)]+?)(?:\s+Build|\))/.exec(navigator.userAgent); return m && m[1].length > 1 ? m[1] : "Telefono Android"; },
  /* toglie dal telefono tutto ciò che è arrivato dal PC (scollegato qui o dal PC) */
  async dimentica() {
    try { sessionStorage.removeItem("cfc_stampa"); } catch (_) {}
    T._segno = T.segno(nuovoId());
    await this.togli(...(await this.chiavi("p:")), ...(await this.chiavi("f:")), "n:conf", "n:ops", "n:rif", "n:errori", "n:uso", "n:visti");
    Object.assign(this, { conf: null, ind: null, pc: "", parti: {}, ops: [], rif: {}, errori: [], visti: {}, indici: {}, _impronta: "", M: null });
    T.cat = (await Archivio.leggi("catalogo")) || null; T.indice(); T.d.etichette = {};
    T.d.schede = T.d.schede.filter(s => !s.rif && !s.prot);
    for (const x of [...T.d.schede, ...T.d.note]) if (String(x.cliente).startsWith("op:")) x.cliente = "";
    T.salvaOra();
  },

  /* ---------- giro di allineamento ---------- */
  avvia() {
    const ora = () => { if (!document.hidden) this.giro(); };
    document.addEventListener("visibilitychange", ora);
    window.addEventListener("online", ora);
    // di norma ogni 45 secondi; più spesso solo nei primi minuti dopo un salvataggio, per vedere presto la conferma del PC
    setInterval(() => {
      const fresche = this.ops.some(o => o.inviata && Date.now() - new Date(o.inviata.replace(" ", "T")) < 180000);
      if (Date.now() - (this._fine || 0) > (fresche ? 12000 : 45000)) ora();
    }, 4000);
    ora();
  },
  async giro() {
    if (!this.attivo || T._riparte) return;
    if (this._giro) { this._ancora = true; return this._giro; }
    this._giro = this._corri().finally(() => { this._giro = null; this._fine = Date.now(); if (this._ancora) { this._ancora = false; setTimeout(() => this.giro(), 300); } });
    this.disegnaStato();
    return this._giro;
  },
  async _corri() {
    try {
      const daInviare = this.ops.filter(o => !o.inviata);
      for (let i = 0; i < daInviare.length; i += 10) {
        const L = daInviare.slice(i, i + 10), file = {};
        for (const o of L) file["o-" + this.conf.n + "-" + o.op.id] = JSON.stringify(o.op);
        await this.chiama("carica", { file });
        for (const o of L) o.inviata = adesso();
        await this.salvaOps();
      }
      const noto = {}; for (const [pc, x] of Object.entries(this.indici)) noto[pc] = x.h;
      const r = await this.chiama("novita", { indici: noto });
      for (const [pc, x] of Object.entries(r.indici)) this.indici[pc] = x.testo ? { h: x.h, ind: JSON.parse(x.testo) } : this.indici[pc];
      // l'indice pubblicato per ultimo è il più aggiornato, purché contenga già tutto ciò che è stato confermato a questo telefono:
      // con due PC accesi, uno può pubblicare prima di aver ricevuto le modifiche dall'altro
      const recenti = Object.keys(this.visti).filter(k => giorniDa(this.visti[k]) < 14);
      const pc = Object.keys(r.indici).filter(k => this.indici[k] && recenti.every(o => (this.indici[k].ind.fatte || {})[o])).sort((a, b) => r.indici[b].t - r.indici[a].t)[0];
      this.stato.visto = Math.max(0, ...Object.values(r.visti)); this.stato.scarto = Date.now() - r.ora;
      if (pc && (!this.ind || this.pc !== pc || this._impronta !== this.indici[pc].h)) await this.passaA(pc, this.indici[pc].ind, this.indici[pc].h);
      const uso = this.ind ? r : null;
      Object.assign(this.stato, { quando: adesso(), errore: "", rete: true });
      if (this.ind) await Archivio.scrivi("n:uso", { pc: this.pc, ind: this.ind, h: this._impronta, quando: this.stato.quando });
      if (uso) await this.confermate(r);
    } catch (e) {
      if (e.codice === "revocato" || e.codice === "chiave") {
        await this.dimentica(); history.replaceState(null, "", "#"); T.mostra();
        T.avviso("Questo telefono è stato scollegato dal PC: i dati dei clienti sono stati tolti.", true); return;
      }
      this.stato.rete = e.codice !== "rete"; this.stato.errore = e.codice === "rete" ? "" : e.message;
    } finally { this.disegnaStato(); }
  },
  async passaA(pc, ind, h) {
    if (ind.formato !== 1) throw new Error("Aggiorna l'app: i dati del PC sono di una versione più nuova.");
    const nuove = {}, manca = [];
    for (const [n, x] of Object.entries(ind.parti)) {
      if (this.ind && this.ind.parti[n] === x && this.parti[n]) nuove[n] = this.parti[n];
      else { const v = await Archivio.leggi("p:" + x); if (v) nuove[n] = v; else manca.push([n, x]); }
    }
    for (let i = 0; i < manca.length; i += 4) {   // poche alla volta: le icone pesano
      const L = manca.slice(i, i + 4), r = await this.chiama("leggi", { nomi: [...new Set(L.map(x => "p-" + x[1]))] });
      for (const [n, x] of L) {
        const t = r.file["p-" + x]; if (!t) throw new Error("Il PC sta ancora pubblicando i dati: riprovo tra poco.");
        nuove[n] = await this.espandi(t); await Archivio.scrivi("p:" + x, nuove[n]);
      }
      this.stato.scarico = Math.round((i + L.length) / manca.length * 100); this.disegnaStato();
    }
    this.stato.scarico = 0;
    // si cambia tutto insieme, solo quando non manca niente
    Object.assign(this, { pc, ind, parti: nuove, _impronta: h });
    await Archivio.scrivi("n:uso", { pc, ind, h, quando: adesso() });
    const servono = new Set(Object.values(ind.parti).map(x => "p:" + x)), via = (await this.chiavi("p:")).filter(k => !servono.has(k));
    if (via.length) await this.togli(...via);
    this._cambiato = true;
  },
  async espandi(b64) {
    const b = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  },
  /* operazioni già eseguite da un PC: escono dalla coda e si toglie il file dal ponte */
  async confermate(r) {
    const F = this.ind.fatte || {}, via = [], pronte = [];
    for (const o of [...this.ops]) {
      const f = F[o.op.id]; if (!f) continue;
      if (f.file) { const x = await this.chiama("leggi", { nomi: [f.file] }); if (x.file[f.file]) pronte.push([o, f, JSON.parse(x.file[f.file])]); via.push(f.file); }
      this.ops.splice(this.ops.indexOf(o), 1); this.visti[o.op.id] = adesso();
      if (f.codice || f.scheda || f.protocollo) this.rif[o.op.id] = { codice: f.codice, scheda: f.scheda, protocollo: f.protocollo };
      if (f.esito === "errore") { this.errori.push({ op: o.op, nota: f.nota, quando: adesso() }); T.avviso("Il PC non ha potuto salvare una modifica: " + f.nota, true, ["Vedi", () => T.vai("#altro")]); }
      else if (f.nota) T.avviso(f.nota, false, ["OK", () => {}]);
      via.push("o-" + this.conf.n + "-" + o.op.id); this._cambiato = true;
    }
    if (via.length) { this.componi(); await this.salvaOps(); }
    for (const [o, f, dati] of pronte) await this.arrivato(o.op, f, dati);
    // anche i resti di invii precedenti già eseguiti
    for (const x of r.ops) { const id = x.split("-").slice(2).join("-"); if (F[id] && !via.includes(x)) via.push(x); }
    if (this._cambiato) { this._cambiato = false; this.componi(); this.ridisegna(); }
    if (via.length) await this.chiama("togli", { nomi: via.slice(0, 30) });
  },
  async arrivato(op, f, dati) {
    if (op.cosa === "pdf") {
      dati.m = (this.scheda(op.cliente, f.scheda) || {}).modificata_il || "";   // se poi la scheda cambia, questo PDF non vale più
      await Archivio.scrivi("f:" + f.scheda, dati);
      T.avviso("PDF pronto.", false, ["Apri", () => N.apriPdf(f.scheda), 15000]);
    }
    if (op.cosa === "importa") {
      const s = T.creaScheda({ titolo: dati.titolo, cliente: f.codice, note_iniziali: dati.note_iniziali, note_generali: dati.note_generali, voci: dati.voci });
      s.dubbi = dati.dubbi || []; T.salvaOra();
      T.avviso("La nota è diventata una scheda, da controllare.", false, ["Apri", () => T.vai("#s/" + s.id)]);
    }
  },

  /* ---------- dati da mostrare ---------- */
  codice(v) { return String(v || "").startsWith("op:") ? (this.rif[v.slice(3)] || {}).codice || v : v; },
  idScheda(v) { return String(v || "").startsWith("op:") ? (this.rif[v.slice(3)] || {}).scheda || v : v; },
  idProt(v) { return String(v || "").startsWith("op:") ? (this.rif[v.slice(3)] || {}).protocollo || v : v; },
  /* le voci come le numererà il PC dopo aver applicato la modifica */
  rinumera(voci) { return voci.map((v, i) => { const x = { ...v, _i: i }; delete x.nuovo_tel; delete x._d; delete x._pha; return x; }); },
  componi() {
    if (!this.ind || !this.parti.base) { this.M = null; return; }
    for (const id in this.rif) { const f = (this.ind.fatte || {})[id]; if (f) this.rif[id] = { codice: f.codice, scheda: f.scheda, protocollo: f.protocollo }; }   // un codice può essere rinumerato
    const B = this.parti.base, M = { esercizi: new Map(B.esercizi.map(e => [e.codice, e])), clienti: new Map(B.clienti.map(c => [c.codice, c])), schede: new Map(),
      protocolli: new Map(B.protocolli.map(p => [p.id, p])), proposte: { schede: [...B.proposte.schede], esercizi: [...B.proposte.esercizi] }, campi: B.campi_cliente };
    for (const n in this.parti) if (/^s\d/.test(n)) for (const [c, L] of Object.entries(this.parti[n])) M.schede.set(c, new Map(L.map(s => [s.id, s])));
    for (const { op } of this.ops) {
      const attesa = op.id;
      if (op.tipo === "cliente") {
        const c = op.nuovo ? "op:" + op.id : this.codice(op.codice);
        M.clienti.set(c, { ...(M.clienti.get(c) || { stato: "attivo", n: 0 }), ...op.campi, codice: c, attesa });
      } else if (op.tipo === "scheda") {
        const c = this.codice(op.cliente), id = op.rif ? this.idScheda(op.rif) : "op:" + op.id;
        if (!M.schede.has(c)) M.schede.set(c, new Map());
        const L = M.schede.get(c), x = { ...(L.get(id) || {}), ...op.nuova, id, voci: this.rinumera(op.nuova.voci), attesa };
        delete x.da_verificare; delete x.dubbi;
        x.stampa = this.stampaDopo(op.rif ? L.get(id) : null, op.nuova.voci); if (!x.stampa) delete x.stampa;
        if (op.proposta) x.note_sul_pc = true;   // le note della proposta le rimette il PC: fino ad allora la stampa lui
        L.set(id, x);
        if (op.proposta) M.proposte.schede = M.proposte.schede.filter(p => p.id !== op.proposta);
      } else if (op.tipo === "catalogo") M.esercizi.set(op.codice, { ...M.esercizi.get(op.codice), ...op.campi, attesa });
      else if (op.tipo === "protocollo") {
        const id = op.rif ? this.idProt(op.rif) : "op:" + op.id;
        if (op.archivia) M.protocolli.delete(id);
        else M.protocolli.set(id, { ...op.nuovo, id, attesa, fasi: op.nuovo.fasi.map((f, i) => ({ ...f, _f: i, voci: this.rinumera(f.voci) })) });
      } else if (op.tipo === "proposta") M.proposte[op.genere] = M.proposte[op.genere].filter(p => p.id !== op.rif);
    }
    this.M = M;
    const icone = {}; for (const n in this.parti) if (/^i\d/.test(n)) Object.assign(icone, this.parti[n]);
    T.cat = { creato_il: this.stato.quando, esercizi: [...M.esercizi.values()], icone, elenchi: B.elenchi, predefiniti: B.predefiniti, elastici: B.elastici, protocolli: [...M.protocolli.values()],
      clienti: this.clienti().map(c => { const s = this.schede(c.codice)[0]; return { codice: c.codice, versione: c.formato || (c.esperto === "sì" ? "testuale" : ""), ...(s ? { ultima: s } : {}) }; }) };
    T.indice();
    this.segui();
    for (const s of T.d.schede) { s.cliente = this.codice(s.cliente); if (s.rif) s.rif = this.idScheda(s.rif); if (s.prot) s.prot.id = this.idProt(s.prot.id); }
    for (const n of T.d.note) n.cliente = this.codice(n.cliente);
    this.segui();
  },
  /* Se due PC danno lo stesso codice a due persone, l'allineamento ne rinumera una: bozze e note seguono la persona, non il codice */
  segui() {
    if (!this.permesso("nome")) return;
    for (const x of [...T.d.schede, ...T.d.note]) {
      const c = x.cliente && !String(x.cliente).startsWith("op:") && this.M.clienti.get(x.cliente); if (!c && !(x.chi && x.chi[0] === x.cliente)) { if (!x.cliente) delete x.chi; continue; }
      const nome = c ? this.nomeDi(c) : "";
      if (x.chi && x.chi[0] === x.cliente && x.chi[1] !== nome) { const L = [...this.M.clienti.values()].filter(k => this.nomeDi(k) === x.chi[1]); if (L.length === 1) { x.cliente = L[0].codice; x.chi = [L[0].codice, x.chi[1]]; continue; } }
      if (c) x.chi = [x.cliente, nome];
    }
  },
  nomeDi(c) { return ((c.cognome ? c.cognome + " " : "") + (c.nome || "")).trim() || T.d.etichette[c.codice] || ""; },
  cliente(cod) { return this.M && this.M.clienti.get(this.codice(cod)); },
  clienti() { return this.M ? [...this.M.clienti.values()].sort((a, b) => this.nomeDi(a).localeCompare(this.nomeDi(b), "it") || a.codice.localeCompare(b.codice)) : []; },
  schede(cod) { const L = this.M && this.M.schede.get(this.codice(cod)); return L ? [...L.values()].sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.id.startsWith("op:") ? 1 : 0) - (a.id.startsWith("op:") ? 1 : 0) || b.id.localeCompare(a.id)) : []; },
  scheda(cod, id) { const L = this.M && this.M.schede.get(this.codice(cod)); return L && L.get(this.idScheda(id)); },
  permesso(campo) { return !!this.M && this.M.campi.includes(campo); },

  /* ---------- modifiche in coda ---------- */
  async metti(op) {
    const t = Math.max(Date.now(), (this._ultimo || 0) + 1); this._ultimo = t;
    op.id = "t" + this.conf.n + "-" + t.toString(36) + "-" + Math.random().toString(36).slice(2, 6).padEnd(4, "0");
    const k = op.cliente || op.codice, c = op.tipo !== "catalogo" && k && !String(k).startsWith("op:") && this.permesso("nome") && this.cliente(k);
    if (c) op.chi = this.nomeDi(c);   // il PC controlla che il codice sia ancora di questa persona
    op.prec = [...new Set([...(op.prec || []), ...this.precedenti(op)])];
    this.ops.push({ op, creata: adesso() });
    await this.salvaOps();
    this.componi(); this.giro();
    return op.id;
  },
  /* operazioni in coda che riguardano le stesse cose: il PC deve averle già eseguite */
  precedenti(op) {
    const stessa = o => {
      if (["codice", "cliente", "rif", "scheda"].some(k => op[k] === "op:" + o.id)) return true;
      if (o.tipo === "scheda") return o.rif && (this.idScheda(o.rif) === this.idScheda(op.tipo === "scheda" ? op.rif : op.scheda) || "op:" + o.id === op.rif);
      if (o.tipo === "cliente") return [op.codice, op.cliente].some(x => x && this.codice(x) === this.codice(o.codice));
      if (o.tipo === "catalogo") return op.tipo === "catalogo" && o.codice === op.codice;
      if (o.tipo === "protocollo") return op.tipo === "protocollo" && !!op.rif && this.idProt(o.rif) === this.idProt(op.rif);
      return false;
    };
    return this.ops.map(o => o.op).filter(stessa).map(o => o.id);
  },
  vociPerPc(voci) {
    return voci.map(v => {
      const o = {}; for (const [k, x] of Object.entries(v)) if (x !== "" && x !== false && x != null && k !== "_pha" && k !== "_d") o[k] = typeof x === "string" ? x.trim() : x;
      if (v.tipo === "esercizio" && !v.codice && v._i === undefined && !v._d) o.nuovo_tel = true;   // esercizio nuovo: sul PC diventa una proposta da approvare
      return o;
    });
  },
  CAMPI: ["titolo", "data", "versione", "note_iniziali", "note_generali"],
  /* bozza nell'editor -> modifica in coda; dà [cliente, scheda] da aprire */
  async salvaScheda(s) {
    if (!s.voci.some(v => v.tipo === "esercizio")) { T.avviso("La scheda non ha esercizi.", true); return null; }
    if (s.voci.some(v => v.tipo === "esercizio" && !v.codice && !(v.nome || "").trim())) { T.avviso("C'è un esercizio nuovo senza nome: completalo o toglilo.", true); return null; }
    if (s.prot) return this.salvaFase(s);
    if (!s.cliente || !this.cliente(s.cliente)) { T.avviso("Scegli prima il cliente.", true); return null; }
    const nuova = { voci: this.vociPerPc(s.voci) };
    for (const k of this.CAMPI) if (s[k] !== undefined && !(s.base && s.base.note_sul_pc && k.startsWith("note_") && !s[k])) nuova[k] = String(s[k] || "").trim();
    if (!nuova.titolo) nuova.titolo = "Scheda di allenamento";
    if (!nuova.data) nuova.data = adesso().slice(0, 10);
    const op = { tipo: "scheda", cliente: s.cliente, rif: s.rif || "", nuova };
    if (s.rif) op.base = s.base;
    if (s.proposta) op.proposta = s.proposta;
    if (s.dopo) op.prec = [s.dopo];
    const id = await this.metti(op);
    if (s.rif) await this.togli("f:" + this.idScheda(s.rif));   // il PDF era della versione di prima
    T.d.schede = T.d.schede.filter(x => x !== s); T.salvaOra();
    return "#v/" + s.cliente + "/" + (s.rif || "op:" + id);
  },
  async salvaFase(s) {
    const p = this.M.protocolli.get(this.idProt(s.prot.id)); if (!p) { T.avviso("Il protocollo non c'è più.", true); return null; }
    // se nel frattempo è cambiato altro (nome, criteri, altre fasi) parto dalla versione di adesso; se è cambiata proprio questa fase decide il PC
    const ora = this.protPulito(p), i = s.prot.fase, uguale = ora.fasi[i] && JSON.stringify(ora.fasi[i].voci) === JSON.stringify(s.prot.base.fasi[i].voci);
    const base = uguale ? ora : s.prot.base, dopo = uguale ? p.attesa : s.prot.dopo;
    const nuovo = this.protPulito(base), f = nuovo.fasi[i];
    f.nome = s.titolo.trim() || f.nome; f.voci = this.vociPerPc(s.voci);
    const id = await this.metti({ tipo: "protocollo", rif: s.prot.id, base, nuovo, prec: dopo ? [dopo] : [] });
    T.d.schede = T.d.schede.filter(x => x !== s); T.salvaOra();
    return "#p/" + (s.prot.id || "op:" + id);
  },
  protPulito(p) { return { nome: p.nome, descrizione: p.descrizione || "", fasi: (p.fasi || []).map(f => ({ ...f, voci: copia(f.voci || []) })) }; },
  /* apre nell'editor una scheda dello storico (se c'è già una bozza aperta riprende quella) */
  modifica(cod, id) {
    const x = this.scheda(cod, id); if (!x) return null;
    const gia = T.d.schede.find(s => s.rif && s.rif === x.id); if (gia) return gia;
    const base = { voci: copia(x.voci) }; for (const k of this.CAMPI) if (x[k] !== undefined) base[k] = x[k];
    if (x.note_sul_pc) base.note_sul_pc = true;
    return T.creaScheda({ ...copia(base), titolo: x.titolo, cliente: this.codice(cod), rif: x.id, base, dubbi: x.dubbi || [], dopo: x.attesa || "", note_iniziali: x.note_iniziali || "", note_generali: x.note_generali || "" });
  },
  duplica(cod, id) {
    const x = this.scheda(cod, id); if (!x) return null;
    return T.creaScheda({ titolo: x.titolo + " (copia)", cliente: this.codice(cod), versione: x.versione || "", note_iniziali: x.note_iniziali || "", note_generali: x.note_generali || "", voci: this.senzaIndici(x.voci) });
  },
  // voci copiate da una scheda del PC: gli esercizi fuori catalogo restano com'erano, senza diventare proposte
  senzaIndici(voci) { return voci.map(v => { const x = { ...v }; delete x._i; if ((v.tipo || "esercizio") === "esercizio" && !v.codice) x._d = 1; return x; }); },
  riapriErrore(e) {
    const op = e.op;
    if (op.tipo === "scheda") { const s = T.creaScheda({ ...copia(op.nuova), cliente: this.cliente(op.cliente) ? this.codice(op.cliente) : "", voci: op.nuova.voci }); return "#s/" + s.id; }
    return "";
  },
  async pdf(sid, x) { const f = await Archivio.leggi("f:" + this.idScheda(sid)); return f && (!x || (f.m || "") === (x.modificata_il || "") && !x.attesa) ? f : null; },
  async filePdf(sid) { const f = await this.pdf(sid); return f && new File([Uint8Array.from(atob(f.b64), c => c.charCodeAt(0))], f.nome, { type: f.tipo }); },
  async apriPdf(sid) { const f = await this.filePdf(sid); if (f) window.open(URL.createObjectURL(f), "_blank"); },
  async condividiPdf(sid) { const f = await this.filePdf(sid); if (!f) return; if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (_) {} } else this.apriPdf(sid); },

  /* ---------- stampa sul telefono ----------
     Il PC manda, per ogni scheda, l'impaginazione e solo le differenze dal catalogo (icone e descrizioni cambiate lì).
     Se una scheda non ha «stampa» (progressioni rimaste sul PC, programma del PC più vecchio) il PDF lo fa il PC. */
  /* dopo una modifica ancora in coda: le voci non cambiate tengono le loro differenze, le altre prendono icona e testi dal catalogo, come farà il PC */
  stampaDopo(prima, voci) {
    if (prima && !prima.stampa) return null;
    const { voci: V = {}, ...resto } = (prima || {}).stampa || {}, nuove = {};
    voci.forEach((v, i) => {
      const o = prima && Number.isInteger(v._i) ? prima.voci[v._i] : null, tipo = v.tipo || "esercizio";
      if (!o || (o.tipo || "esercizio") !== tipo || (o.codice || "") !== (v.codice || "")) { if (tipo === "esercizio") nuove[i] = { dal_catalogo: true }; return; }
      const d = { ...V[v._i] };
      if (tipo === "esercizio" && v.codice && (o.colore_elastico || "") !== (v.colore_elastico || "")) { delete d.icona; delete d.icone_fasi; d.colore_nuovo = true; }
      if (Object.keys(d).length) nuove[i] = d;
    });
    return { ...resto, voci: nuove };
  },
  /* { motivo } se la deve stampare il PC, altrimenti ciò che serve a stampa.html */
  perStampa(cod, id) {
    const x = this.scheda(cod, id), B = this.parti.base || {};
    if (!x) return { motivo: "" };
    if (!B.stampa) return { motivo: "I dati arrivano dal PC «" + (this.pc || "?") + "» con il programma " + ((this.ind || {}).versione || "vecchio") + ", che non manda ancora le impostazioni di stampa: il PDF lo crea il PC. Aggiorna lì il programma." };
    if (!this.permesso("nome")) return { motivo: "Sul telefono ci sono solo i codici dei clienti: il PDF, con il nome, lo crea il PC." };
    if (x.note_sul_pc) return { motivo: "Ha note che il telefono non ha ancora ricevuto: per ora il PDF lo crea il PC." };
    if (!x.stampa) return { motivo: "Ha progressioni, che restano sul PC: il PDF lo crea il PC." };
    const c = this.cliente(cod) || {}, I = (T.cat && T.cat.icone) || {}, avvisi = [], icone = {}, mancanti = new Set();
    const delPc = new Map((B.esercizi || []).map(e => [e.codice, e])), { voci: V = {}, ...resto } = x.stampa;
    const file = L => L.map(n => n + ".png"), slug = t => t.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    let elastico = false;
    const esercizi = x.voci.map((v, i) => {
      const { dal_catalogo, colore_nuovo, ...d } = V[i] || {};
      if ((v.tipo || "esercizio") !== "esercizio") return { ...v, ...d };
      const e = (dal_catalogo ? this.M.esercizi.get(v.codice) : delPc.get(v.codice)) || {}, ic = file(e.icone || []);
      const y = { ...v, icona: ic[0] || "", icone_fasi: ic.slice(1), etichette_fasi: e.etichette || [], descrizione: e.descrizione || "", ...d };
      if (dal_catalogo && v.codice) { y.nome = y.nome || e.nome || ""; y.distretto = String(v.distretto || split(e.distretto)[0] || "").toUpperCase(); }
      if ((dal_catalogo || colore_nuovo) && v.colore_elastico && /-ia\.png$/.test(y.icona)) {
        const b = y.icona.slice(0, -4) + "-el-" + slug(v.colore_elastico), L = [y.icona, ...y.icone_fasi].map((_, k) => b + (k ? "-f" + (k + 1) : ""));
        if (L.every(n => I[n])) { y.icona = L[0] + ".png"; y.icone_fasi = file(L.slice(1)); } else elastico = true;
      }
      for (const n of [y.icona, ...y.icone_fasi].filter(Boolean)) if (I[n.slice(0, -4)]) icone[n] = I[n.slice(0, -4)]; else mancanti.add(n);
      return y;
    });
    const versione = x.versione || (x.attesa && (c.formato || (c.esperto === "sì" ? "testuale" : ""))) || "illustrata", st = B.stampa.stile_schede || {};
    if (versione === "illustrata") {
      if (mancanti.size) avvisi.push(quanti(mancanti.size, "icona non è", "icone non sono") + " sul telefono: nel PDF " + (mancanti.size > 1 ? "mancano." : "manca."));
      if (elastico) avvisi.push("L'icona con l'elastico del colore scelto arriva quando il PC riceve la modifica.");
    }
    const font = [...new Set(["titolo", "sezione", "nome", "testo"].map(k => (st[k] || {}).font).filter(f => f && f !== "Montserrat"))];
    if (font.length) avvisi.push("Carattere non disponibile sul telefono (" + font.join(", ") + "): il PDF può essere diverso da quello del PC.");
    const cliente = { nome: c.nome || "", cognome: c.cognome || "" }, titolo = x.titolo || "", data = x.data || "";
    return { nome: ["Scheda", cliente.nome, cliente.cognome, titolo, data].join(" ").replace(/[^\p{L}\p{N}_\-. ]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 80), cliente, avvisi, icone,
      impostazioni: B.stampa, scheda: { ...resto, versione, titolo, data, note_iniziali: x.note_iniziali || "", note_generali: x.note_generali || "", esercizi } };
  },
  stampa(cod, id) {
    const d = this.perStampa(cod, id); if (d.motivo !== undefined) return T.avviso(d.motivo || "Il PDF lo crea il PC.", true);
    try { sessionStorage.setItem("cfc_stampa", JSON.stringify(d)); } catch (_) { return T.avviso("Il telefono non ha spazio per preparare la stampa.", true); }
    location.href = "stampa.html";
  },

  /* ---------- stato in parole semplici ---------- */
  testoStato() {
    const n = this.ops.length, coda = n ? quanti(n, "modifica in attesa", "modifiche in attesa") : "";
    if (this.stato.scarico) return ["…", "Scarico i dati dal PC: " + this.stato.scarico + "%"];
    if (!this.stato.rete) return ["!", "Senza rete" + (coda ? " · " + coda : " · puoi lavorare lo stesso")];
    if (this.stato.errore) return ["!", this.stato.errore];
    if (!this.ind) return ["…", this._giro ? "Mi collego al PC…" : "Aspetto i primi dati: tieni aperto CarinaFitCards sul PC"];
    const fermo = this.stato.visto && (Date.now() - (this.stato.scarto || 0) - this.stato.visto) > 15 * 60000;
    if (n) return ["…", coda + (fermo ? ": passano quando un PC è acceso" : " del PC")];
    return ["✓", "Allineato" + (this.stato.quando ? " · " + dataIt(this.stato.quando).slice(11) : "") + (fermo ? " · PC spento" : "")];
  },
  disegnaStato() { const e = document.getElementById("nStato"); if (e) { const [i, t] = this.testoStato(); e.innerHTML = "<b>" + i + "</b> " + esc(t); } },
  /* dati nuovi arrivati: ridisegna solo le pagine di consultazione, mai mentre si scrive o c'è una finestra aperta */
  ridisegna() {
    const r = T.rotta(), scrive = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (document.getElementById("dlg").open || scrive || ["s", "n", "cm", "em", "ia", "collega"].includes(r.vista)) return;
    const y = scrollY; T.mostra(); scrollTo(0, y);
  },
};
