"use strict";
/* Schermate dell'app collegata al PC: clienti, storico, catalogo, protocolli, proposte, richieste all'IA.
   Ogni salvataggio diventa un'operazione in coda (nuvola.js); sullo schermo si vede subito, il PC la registra. */
const CAMPI_CLIENTE = [
  ["", [["nome", "Nome"], ["cognome", "Cognome"], ["livello", "Livello", ["", "Principiante", "Intermedio", "Avanzato"]], ["formato", "Formato scheda preferito", ["", "illustrata", "testuale", "tabellare"]],
    ["limitazioni", "Limitazioni funzionali (essenziali, senza diagnosi)", "area"], ["da_evitare", "Esercizi da evitare"]]],
  ["Obiettivi e organizzazione", [["obiettivo", "Obiettivo principale"], ["obiettivo_secondario", "Obiettivo secondario"], ["allenamenti_settimana", "Allenamenti a settimana"], ["durata_seduta", "Durata della seduta"],
    ["luogo", "Dove si allena", ["", "Casa", "Palestra", "Entrambi"]], ["attrezzatura_casa", "Attrezzatura a casa"], ["lavoro", "Lavoro", ["", "Sedentario", "Attivo", "Misto"]]]],
  ["Esperienza e preferenze", [["anni_allenamento", "Anni di allenamento"], ["sport", "Sport praticati"], ["esperto", "Cliente esperto (scheda testuale)", ["no", "sì"]], ["graditi", "Esercizi graditi"]]],
  ["Contatti", [["telefono", "Telefono", "tel"], ["email", "Email", "email"], ["data_nascita", "Data di nascita", "date"], ["data_consenso", "Data consenso privacy", "date"]]],
  ["Stato e note", [["sesso", "Sesso", ["", "F", "M"]], ["altezza", "Altezza (cm)"], ["peso", "Peso (kg)"], ["data_inizio", "Data inizio", "date"], ["stato", "Stato", ["attivo", "sospeso"]], ["note", "Note", "area"]]],
];
const CAMPI_ESERCIZIO = [["nome", "Nome", "area"], ["dosaggio_tipico", "Dosaggio tipico", "", "es. 3 × 12 · rec. 60 s"], ["posizione", "Posizione"], ["attrezzi", "Attrezzi", "", "vuoto = corpo libero"], ["distretto", "Distretto"], ["categoria", "Categoria"], ["livello", "Livello"],
  ["descrizione", "Descrizione (come si esegue)", "area"], ["attenzione", "Attenzione", "area"], ["tag", "Parole per la ricerca"], ["note", "Note", "area"]];

Object.assign(T, {
  statoCli: "attivo", qCli: "",

  /* ---------- struttura ---------- */
  nav(attiva) {
    const e = $("nav"), si = N.attivo && !!attiva; e.hidden = !si; document.body.classList.toggle("con-nav", si);
    if (!si) return;
    const boz = this.d.schede.filter(s => !s.modello && !s.esportata).length, P = N.M ? N.M.proposte.schede.length + N.M.proposte.esercizi.length : 0;
    e.innerHTML = [["clienti", "#", "Clienti", "☺", 0], ["bozze", "#bozze", "Bozze", "✎", boz], ["cat", "#cat", "Catalogo", "▦", 0], ["altro", "#altro", "Altro", "☰", P + N.errori.length]].map(([k, h, l, i, n]) =>
      '<button data-vai="' + h + '"' + (k === attiva ? ' aria-current="page"' : '') + '><i aria-hidden="true">' + i + '</i>' + l + (n ? '<em>' + n + '</em>' : '') + '</button>').join("");
    e.onclick = x => { const b = x.target.closest("[data-vai]"); if (b) this.vai(b.dataset.vai); };
  },
  rigaStato() { const [i, t] = N.testoStato(); return '<button class="nstato" id="nStato" data-giro="1"><b>' + i + '</b> ' + esc(t) + '</button>'; },
  /* disegna una pagina: contenuto, scheda attiva in basso, azioni sui pulsanti (data-az) */
  pagina(titolo, tab, html, az) {
    this.titolo(titolo); this.barra(""); this.nav(tab);
    const m = $("main"); m.innerHTML = html; m.oninput = m.onchange = null;
    m.onclick = e => {
      if (e.target.closest("[data-giro]")) { N.giro(); return; }
      const v = e.target.closest("[data-vai]"); if (v) return this.vai(v.dataset.vai);
      const b = e.target.closest("[data-az]"); if (b && az && az[b.dataset.az]) return az[b.dataset.az](b.dataset.v, b);
    };
  },
  vistaNuvola(r) {
    const V = { home: "vClienti", bozze: "vBozze", cat: "vCat", altro: "vAltro", c: "vCliente", cm: "vClienteForm", v: "vScheda", e: "vEsercizio", em: "vEsercizioForm", pp: "vProtocolli", p: "vProtocollo", prop: "vProposte", ia: "vIA" }[r.vista];
    if (!V) return false;
    if (!N.M && !["bozze", "altro"].includes(r.vista)) {
      this.pagina("CarinaFitCards", "clienti", this.rigaStato() + '<p class="vuoto">Sto preparando i dati per la prima volta.<br>Tieni aperto CarinaFitCards sul PC: bastano uno o due minuti.</p>'); return true;
    }
    return this[V](r) !== false;
  },
  vBozze() { this.nav("bozze"); this.vistaHome(); const m = $("main"), f = m.onclick; m.onclick = e => e.target.closest("[data-giro]") ? N.giro() : f(e); this.nav("bozze"); },
  vCat() { this.nav("cat"); this.vistaCatalogo({ id: "", voci: [], sola: true }); const m = $("main"), f = m.onclick; m.onclick = e => e.target.closest("[data-giro]") ? N.giro() : f && f(e); this.nav("cat"); },
  attesa(x) { return x && x.attesa ? '<span class="badge nuovo">in attesa del PC</span>' : ""; },
  sostituisci(h) { history.replaceState(null, "", h); this.mostra(); },

  /* ---------- clienti ---------- */
  rigaCliente(c) {
    const L = N.schede(c.codice), u = L[0], n = N.nomeDi(c);
    return '<button class="scheda-el" data-vai="#c/' + esc(c.codice) + '"><b>' + esc(n || c.codice) + '</b><span>' + esc([n && !c.codice.startsWith("op:") ? c.codice : "", quanti(L.length, "scheda", "schede"), u && u.data ? "ultima " + dataIt(u.data) : ""].filter(Boolean).join(" · ")) + '</span>' +
      '<span class="badges">' + this.attesa(c) + ((c.stato || "attivo") !== "attivo" ? '<span class="badge">' + esc(c.stato) + '</span>' : '') + (L.some(s => s.da_verificare) ? '<span class="badge nuovo">schede da verificare</span>' : '') + '</span></button>';
  },
  vClienti() {
    const lista = () => {
      const L = N.clienti().filter(c => (this.statoCli === "tutti" || (c.stato || "attivo") === this.statoCli) && this.corrisponde(this.qCli, N.nomeDi(c) + " " + c.codice));
      return L.map(c => this.rigaCliente(c)).join("") || '<p class="vuoto">Nessun cliente trovato.</p>';
    };
    this.pagina("Clienti", "clienti", this.rigaStato() + '<div class="cerca"><input class="inp" id="kq" type="search" placeholder="Cerca un cliente" value="' + esc(this.qCli) + '" autocomplete="off" enterkeyhint="search">' +
      '<div class="seg" role="tablist">' + [["attivo", "Attivi"], ["sospeso", "Sospesi"], ["tutti", "Tutti"]].map(([k, l]) => '<button role="tab" data-az="stato" data-v="' + k + '" aria-selected="' + (this.statoCli === k) + '">' + l + '</button>').join("") + '</div></div>' +
      '<div class="voci" id="lCli">' + lista() + '</div>' + (N.permesso("nome") ? '<button class="btn" data-vai="#cm/nuovo">+ Nuovo cliente</button>' : '<p class="muted small m0">I clienti nuovi si creano sul PC.</p>'),
      { stato: v => { this.statoCli = v; this.vClienti(); } });
    $("main").oninput = e => { if (e.target.id === "kq") { this.qCli = e.target.value; $("lCli").innerHTML = lista(); } };
  },
  /* un cliente o una scheda creati qui cambiano indirizzo quando il PC assegna il codice */
  rottaVera(r) {
    const c = N.codice(r.id), s = r.sotto && N.idScheda(r.sotto);
    if (c !== r.id || (r.sotto && s !== r.sotto)) history.replaceState(null, "", "#" + r.vista + "/" + c + (s ? "/" + s : ""));
    return [c, s];
  },
  vCliente(r) {
    const [cod] = this.rottaVera(r), c = N.cliente(cod); if (!c) return false;
    const L = N.schede(cod), info = [["obiettivo", "Obiettivo"], ["livello", "Livello"], ["allenamenti_settimana", "Allenamenti a settimana"], ["luogo", "Si allena"], ["limitazioni", "Limitazioni"], ["da_evitare", "Da evitare"], ["telefono", "Telefono"]].filter(([k]) => c[k]);
    const rs = s => '<button class="scheda-el" data-vai="#v/' + esc(cod) + "/" + esc(s.id) + '"><b>' + esc(s.titolo || "Senza titolo") + '</b><span>' + esc([dataIt(s.data) || "senza data", quanti((s.voci || []).filter(v => v.tipo === "esercizio").length, "esercizio", "esercizi")].join(" · ")) + '</span><span class="badges">' + this.attesa(s) + (s.da_verificare ? '<span class="badge nuovo">da verificare</span>' : '') + (T.d.schede.some(x => x.rif === s.id) ? '<span class="badge">modifica da salvare</span>' : '') + '</span></button>';
    this.pagina(N.nomeDi(c) || c.codice, "clienti", '<div class="card colonna"><div class="testa-cli"><h2>' + esc(N.nomeDi(c) || c.codice) + '</h2><span class="muted small">' + esc([c.codice.startsWith("op:") ? "codice in arrivo dal PC" : c.codice, c.eta ? c.eta + " anni" : ""].filter(Boolean).join(" · ")) + '</span></div>' +
      (info.length ? '<div>' + info.map(([k, l]) => '<p class="m0 small"><span class="muted">' + l + ':</span> ' + esc(c[k]) + '</p>').join("") + '</div>' : '') + (c.attesa ? '<div class="badges">' + this.attesa(c) + '</div>' : '') +
      '<div class="riga-btn"><button class="btn pri" data-az="nuova">+ Nuova scheda</button><button class="btn" data-vai="#cm/' + esc(cod) + '">Profilo</button><button class="btn" data-vai="#ia/' + esc(cod) + '">Chiedi all\'IA</button></div></div>' +
      '<h3 class="tit">Schede</h3>' + (L.map(rs).join("") || '<p class="vuoto">Nessuna scheda.</p>'),
      { nuova: () => this.nuovaPerCliente(cod) });
  },
  async nuovaPerCliente(cod) {
    const u = N.schede(cod)[0]; let s;
    if (u) {
      const r = await this.dialogo('<h3>Nuova scheda</h3><button class="scelta" data-chiudi="ult"><b>Parti dall\'ultima</b><span>«' + esc(u.titolo) + '» del ' + esc(dataIt(u.data)) + ': la copi e la fai progredire.</span></button><button class="scelta" data-chiudi="vuota"><b>Vuota</b><span>Parti da zero.</span></button>' +
        '<button class="scelta" data-chiudi="altro"><b>Da un modello o un protocollo</b><span>Scegli tra quelli pronti.</span></button><div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>');
      if (!r) return;
      if (r === "ult") { s = N.duplica(cod, u.id); s.titolo = u.titolo; }
      if (r === "altro") { const prima = this.d.schede.length; await this.nuovaScheda(); if (this.d.schede.length > prima) { const x = this.d.schede[this.d.schede.length - 1]; if (!x.cliente) { x.cliente = cod; this.toccata(x); this.mostra(); } } return; }
    }
    s = s || this.creaScheda({ cliente: cod, versione: (N.cliente(cod) || {}).formato || "" });
    this.vai("#s/" + s.id);
  },
  campoForm([k, l, t, p], v) {
    if (Array.isArray(t)) return '<label class="fl">' + esc(l) + '<select class="inp" data-k="' + k + '">' + (t.includes(v) ? t : [...t, v]).map(o => '<option value="' + esc(o) + '"' + (o === v ? " selected" : "") + '>' + esc(o || "—") + '</option>').join("") + '</select></label>';
    if (t === "area") return '<label class="fl">' + esc(l) + '<textarea class="inp cresce" rows="1" data-k="' + k + '">' + esc(v) + '</textarea></label>';
    return '<label class="fl">' + esc(l) + '<input class="inp" type="' + (t || "text") + '" data-k="' + k + '" value="' + esc(v) + '" placeholder="' + esc(p || "") + '" autocomplete="off"></label>';
  },
  leggiForm() { const o = {}; for (const e of $("main").querySelectorAll("[data-k]")) o[e.dataset.k] = e.value.trim(); return o; },
  /* solo i campi cambiati, con il valore di partenza: il PC vede se nel frattempo è cambiato anche lì */
  cambi(da, a) { const campi = {}, base = {}; for (const [k, v] of Object.entries(a)) if (v !== String(da[k] || "")) { campi[k] = v; base[k] = String(da[k] || ""); } return Object.keys(campi).length ? { campi, base } : null; },
  modulo(titolo, html, salva) {
    this.pagina(titolo, "", html);
    for (const t of $("main").querySelectorAll("textarea.cresce")) this.cresci(t);
    $("main").oninput = e => { if (e.target.classList.contains("cresce")) this.cresci(e.target); };
    this.barra('<button class="btn" id="fNo">Annulla</button><button class="btn pri largo" id="fSi">Salva</button>').onclick = async e => {
      if (e.target.id === "fNo") history.back();
      if (e.target.id === "fSi" && !this._salvo) { this._salvo = true; try { await salva(this.leggiForm()); } finally { this._salvo = false; } }
    };
  },
  vClienteForm(r) {
    const nuovo = r.id === "nuovo", c = nuovo ? { stato: "attivo", esperto: "no", data_inizio: adesso().slice(0, 10) } : N.cliente(r.id); if (!c) return false;
    const def = { esperto: "no", stato: "attivo" }, val = k => String(c[k] || def[k] || "");
    const sez = CAMPI_CLIENTE.map(([t, L]) => { const X = L.filter(x => N.permesso(x[0])); if (!X.length) return ""; const h = '<div class="colonna">' + X.map(x => this.campoForm(x, val(x[0]))).join("") + '</div>'; return t ? '<details class="card dati"><summary><b>' + t + '</b></summary>' + h + '</details>' : '<div class="card">' + h + '</div>'; }).join("");
    this.modulo(nuovo ? "Nuovo cliente" : "Profilo di " + (N.nomeDi(c) || c.codice), sez + (N.permesso("telefono") ? '' : '<p class="muted small m0">Contatti, limitazioni e note del cliente restano solo sul PC.</p>'), async f => {
      if (N.permesso("nome") && !f.nome) return this.avviso("Il nome è obbligatorio.", true);
      if (nuovo) {
        const g = N.clienti().find(x => this.norm(N.nomeDi(x)) === this.norm((f.cognome ? f.cognome + " " : "") + f.nome));
        if (g && !(await this.conferma("C'è già " + N.nomeDi(g), "Un cliente con lo stesso nome è già in elenco (" + g.codice + "). È un'altra persona?", "Sì, crea"))) return;
        const id = await N.metti({ tipo: "cliente", nuovo: true, campi: Object.fromEntries(Object.entries(f).filter(x => x[1])) });
        this.sostituisci("#c/op:" + id); return this.avviso("Cliente creato. Il codice lo assegna il PC.");
      }
      const prima = {}; for (const k in f) prima[k] = val(k);
      const x = this.cambi(prima, f); if (x) { await N.metti({ tipo: "cliente", codice: c.codice, ...x }); this.avviso("Profilo salvato."); }
      history.back();
    });
  },
  async scegliClienteNuvola(attuale, soloUltime) {
    let q = "", nuovo = null;
    const C = N.clienti().filter(c => (c.stato || "attivo") === "attivo" && (!soloUltime || N.schede(c.codice).length));
    const lista = () => C.filter(c => this.corrisponde(q, N.nomeDi(c) + " " + c.codice)).slice(0, 80).map(c => '<button class="scelta" data-chiudi="c:' + esc(c.codice) + '"' + (c.codice === attuale ? ' aria-current="true"' : '') + '><b>' + esc(N.nomeDi(c) || c.codice) + '</b><span>' + esc([c.codice.startsWith("op:") ? "nuovo" : c.codice, quanti(N.schede(c.codice).length, "scheda", "schede")].join(" · ")) + '</span></button>').join("") || '<p class="vuoto">Nessun cliente trovato.</p>';
    const r = await this.dialogo('<h3>Cliente</h3><div class="colonna"><input class="inp" id="kq" type="search" placeholder="Cerca" autocomplete="off"><div id="kl">' + lista() + '</div>' +
      (soloUltime || !N.permesso("nome") ? '' : '<details><summary>+ Nuovo cliente</summary><div class="colonna"><label class="fl">Nome<input class="inp" id="kn" autocomplete="off"></label><label class="fl">Cognome<input class="inp" id="kc" autocomplete="off"></label><button class="btn pri" id="kok">Crea e usa</button></div></details>') +
      '<div class="azioni">' + (attuale ? '<button class="btn" data-chiudi="n:">Nessun cliente</button>' : '') + '<span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div></div>', {
      input: (e, d) => { if (e.target.id === "kq") { q = e.target.value; d.querySelector("#kl").innerHTML = lista(); } },
      click: (e, chiudi, d) => { if (e.target.id === "kok") { nuovo = { nome: d.querySelector("#kn").value.trim(), cognome: d.querySelector("#kc").value.trim() }; if (!nuovo.nome) { this.avviso("Scrivi il nome.", true); return false; } chiudi("nuovo"); return false; } } });
    if (!r) return null;
    if (r === "nuovo") {
      const g = N.clienti().find(x => this.norm(N.nomeDi(x)) === this.norm((nuovo.cognome ? nuovo.cognome + " " : "") + nuovo.nome));
      if (g && !(await this.conferma("C'è già " + N.nomeDi(g), "Un cliente con lo stesso nome è già in elenco (" + g.codice + "). È un'altra persona?", "Sì, crea"))) return null;
      return "op:" + await N.metti({ tipo: "cliente", nuovo: true, campi: nuovo });
    }
    return r[0] === "n" ? { togli: true } : r.slice(2);
  },

  /* ---------- scheda salvata ---------- */
  async salvaNuvola(s) {
    if (this._salvo) return; this._salvo = true;
    try {
      if (!s.prot && !s.cliente) { await this.cambiaCliente(s, () => { if (this._scheda === s.id) this.mostra(); }); if (!s.cliente) return; }
      const h = await N.salvaScheda(s); if (!h) return;
      this.sostituisci(h);
      this.avviso(N.stato.rete ? "Salvata. Il PC la riceve da solo." : "Salvata. Passerà al PC appena torna la rete.");
    } finally { this._salvo = false; }
  },
  vScheda(r) {
    const [cod, id] = this.rottaVera(r), x = N.scheda(cod, id); if (!x) return false;
    const c = N.cliente(cod) || {}, ver = x.versione || c.formato || "illustrata", boz = this.d.schede.find(s => s.rif === x.id);
    const tel = N.perStampa(cod, x.id), qui = tel.motivo === undefined;
    const chiesto = N.ops.some(o => o.op.cosa === "pdf" && N.idScheda(o.op.scheda) === x.id);
    this.pagina(x.titolo || "Scheda", "clienti", '<div class="card colonna"><div class="testa-cli"><h2>' + esc(x.titolo || "Scheda") + '</h2><span class="muted small">' + esc([N.nomeDi(c) || cod, dataIt(x.data), (VERSIONI.find(v => v[0] === ver) || ["", ""])[1]].filter(Boolean).join(" · ")) + '</span></div>' +
        '<div class="badges">' + this.attesa(x) + (x.da_verificare ? '<span class="badge nuovo">da verificare</span>' : '') + '</div>' +
        '<div class="riga-btn"><button class="btn pri" data-az="mod">' + (boz ? "Continua la modifica" : "Modifica") + '</button><button class="btn" data-az="dup">Duplica</button></div>' +
        (qui ? '<div class="riga-btn"><button class="btn pri" data-az="stampa">Crea il PDF</button></div>' : tel.motivo ? '<p class="muted small m0">' + esc(tel.motivo) + '</p>' : '') +
        '<div class="riga-btn" id="rPdf">' + (chiesto ? '<p class="m0 small" role="status">… <b>PDF in preparazione sul PC.</b> Di solito basta un minuto: qui comparirà «Apri il PDF».</p>' : '<button class="btn' + (qui ? ' link' : '') + '" data-az="pdf">' + (qui ? 'Fallo creare dal PC' : 'Crea il PDF') + '</button>') + '</div>' +
        '<button class="btn link" data-vai="#ia/' + esc(cod) + "/" + esc(x.id) + '">Chiedi all\'IA una progressione</button></div>' +
      ((x.dubbi || []).length ? '<div class="nota"><b>Da controllare</b><br>' + x.dubbi.map(esc).join("<br>") + '</div>' : '') + (x.note_sul_pc ? '<p class="muted small m0">Questa scheda ha anche note che restano solo sul PC.</p>' : '') +
      this.foglio({ ...x, note_iniziali: x.note_iniziali || "", note_generali: x.note_generali || "" }, ver), {
      mod: () => { const s = N.modifica(cod, x.id); if (s) this.vai("#s/" + s.id); },
      dup: async () => { const s = N.duplica(cod, x.id); const k = await this.scegliCliente(cod); if (k === null) { this.d.schede = this.d.schede.filter(y => y !== s); return this.salvaOra(); } s.cliente = typeof k === "object" ? "" : k; if (s.cliente !== cod) s.titolo = x.titolo; this.salvaOra(); this.vai("#s/" + s.id); },
      pdf: async () => { await N.metti({ tipo: "richiesta", cosa: "pdf", cliente: cod, scheda: x.id }); this.mostra(); },
      stampa: () => N.stampa(cod, x.id),
      pdfApri: () => N.apriPdf(x.id), pdfCond: () => N.condividiPdf(x.id),
      });
    // il PDF è già sul telefono e vale per questa versione della scheda: si apre e si condivide da qui
    const riga = document.getElementById("rPdf");
    if (!chiesto) N.pdf(x.id, x).then(f => { if (f) riga.innerHTML = '<button class="btn' + (qui ? '' : ' pri') + '" data-az="pdfApri">Apri il PDF' + (qui ? ' del PC' : '') + '</button><button class="btn" data-az="pdfCond">Condividi il PDF</button>'; }).catch(() => {});
  },

  /* ---------- catalogo ---------- */
  vEsercizio(r) {
    const e = this.esercizio(r.id); if (!e) return false;
    const riga = (l, t) => t ? '<p class="m0"><span class="muted small">' + l + '</span><br>' + esc(t) + '</p>' : "", pref = this.d.preferiti.includes(e.codice);
    this.pagina(e.nome, "cat", '<div class="card colonna"><div class="testa-cli"><h2>' + esc(e.nome) + '</h2><span class="muted small">' + esc([e.codice, e.posizione, e.attrezzi || "corpo libero"].filter(Boolean).join(" · ")) + '</span></div>' + (this.iconeGrandi(e) || '<p class="muted m0">Nessuna icona: si disegna sul PC.</p>') + '<div class="badges">' + this.attesa(e) + '</div>' +
      riga("Descrizione", e.descrizione) + riga("Dosaggio tipico", e.dosaggio_tipico) + riga("Distretto", e.distretto) + riga("Categoria", e.categoria) + riga("Livello", e.livello) + riga("Attenzione", e.attenzione) + riga("Parole per la ricerca", e.tag) + riga("Note", e.note) +
      '<div class="riga-btn"><button class="btn pri" data-vai="#em/' + esc(e.codice) + '">Modifica</button><button class="btn" data-az="pref">' + (pref ? "★ Preferito" : "☆ Preferito") + '</button></div></div>', { pref: () => { this.preferito(e.codice); this.vEsercizio(r); } });
  },
  elenchiLiberi(L) { const E = (this.cat && this.cat.elenchi) || {}; return ["posizione", "attrezzi", "distretto", "categoria", "livello"].map(k => '<datalist id="dl_' + k + '">' + (E[k] || L[k] || []).map(x => '<option value="' + esc(x) + '">').join("") + '</datalist>').join(""); },
  campiEsercizio(e) { return CAMPI_ESERCIZIO.map(x => this.campoForm(x, String(e[x[0]] || "")).replace(/data-k="(posizione|attrezzi|distretto|categoria|livello)"/, 'data-k="$1" list="dl_$1"')).join("") + this.elenchiLiberi({}); },
  vEsercizioForm(r) {
    const e = this.esercizio(r.id); if (!e) return false;
    this.modulo("Modifica esercizio", '<div class="card colonna">' + this.campiEsercizio(e) + '</div><p class="muted small m0">Più valori si separano con la virgola. Le schede già salvate non cambiano. L\'icona si disegna sul PC.</p>', async f => {
      if (!f.nome) return this.avviso("Il nome è obbligatorio.", true);
      const x = this.cambi(e, f); if (x) { await N.metti({ tipo: "catalogo", codice: e.codice, ...x }); this.avviso("Esercizio salvato."); }
      history.back();
    });
  },

  /* ---------- protocolli ---------- */
  vProtocolli() {
    const L = [...N.M.protocolli.values()];
    this.pagina("Protocolli", "altro", (L.map(p => '<button class="scheda-el" data-vai="#p/' + esc(p.id) + '"><b>' + esc(p.nome) + '</b><span>' + quanti((p.fasi || []).length, "fase", "fasi") + '</span><span class="badges">' + this.attesa(p) + '</span></button>').join("") || '<p class="vuoto">Nessun protocollo.</p>') + '<button class="btn" data-az="nuovo">+ Nuovo protocollo</button>', {
      nuovo: async () => { const x = await this.finestraTesti("Nuovo protocollo", [["nome", "Nome"], ["descrizione", "Descrizione", "area"]], {}); if (!x) return; if (!x.nome) return this.avviso("Il nome è obbligatorio.", true);
        const id = await N.metti({ tipo: "protocollo", rif: "", nuovo: { ...x, fasi: [{ nome: "Fase 1", criteri: "", voci: [] }] } }); this.vai("#p/op:" + id); } });
  },
  /* finestra con pochi campi; dà i valori, null se annullata, oppure { azione } */
  async finestraTesti(titolo, campi, v, extra = "") {
    let out = null;
    const r = await this.dialogo('<h3>' + esc(titolo) + '</h3><div class="colonna">' + campi.map(c => this.campoForm(c, String(v[c[0]] || ""))).join("") + extra + '<div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button><button class="btn pri" id="ftOk">Salva</button></div></div>', {
      input: e => { if (e.target.classList.contains("cresce")) this.cresci(e.target); },
      click: (e, chiudi, d) => { if (e.target.id === "ftOk") { out = {}; for (const x of d.querySelectorAll("[data-k]")) out[x.dataset.k] = x.value.trim(); chiudi("ok"); return false; } } });
    return r === "ok" ? out : r ? { azione: r } : null;
  },
  vProtocollo(r) {
    const id = N.idProt(r.id), p = N.M.protocolli.get(id); if (!p) return false;
    if (id !== r.id) history.replaceState(null, "", "#p/" + id);
    const salva = async f => { const base = N.protPulito(p), nuovo = N.protPulito(p); f(nuovo); await N.metti({ tipo: "protocollo", rif: p.id, base, nuovo }); this.mostra(); };
    this.pagina(p.nome, "altro", '<div class="card colonna"><div class="testa-cli"><h2>' + esc(p.nome) + '</h2></div>' + (p.descrizione ? '<p class="m0 pre">' + esc(p.descrizione) + '</p>' : '') + '<div class="badges">' + this.attesa(p) + '</div><div class="riga-btn"><button class="btn" data-az="testi">Nome e descrizione</button><button class="btn danger" data-az="arch">Archivia</button></div></div>' +
      p.fasi.map((f, i) => '<div class="card colonna"><b>' + esc(f.nome || "Fase " + (i + 1)) + '</b>' + (f.criteri ? '<p class="m0 small muted pre">' + esc(f.criteri) + '</p>' : '') + '<p class="m0 small">' + (f.voci.filter(v => v.tipo === "esercizio").map(v => esc(v.nome)).join("<br>") || '<span class="muted">Nessun esercizio.</span>') + '</p>' +
        '<div class="riga-btn"><button class="btn pri" data-az="es" data-v="' + i + '">Esercizi</button><button class="btn" data-az="fase" data-v="' + i + '">Nome e criteri</button><button class="btn" data-az="usa" data-v="' + i + '">Usa in una scheda</button></div></div>').join("") + '<button class="btn" data-az="piu">+ Aggiungi una fase</button>', {
      testi: async () => { const x = await this.finestraTesti("Protocollo", [["nome", "Nome"], ["descrizione", "Descrizione", "area"]], p); if (x && !x.nome) return this.avviso("Il nome è obbligatorio.", true); if (x) await salva(n => Object.assign(n, x)); },
      arch: async () => { if (await this.conferma("Archiviare il protocollo?", "«" + p.nome + "» non compare più in elenco. Sul PC resta una copia nell'archivio.", "Archivia")) { await N.metti({ tipo: "protocollo", rif: p.id, archivia: true }); history.back(); } },
      piu: () => salva(n => n.fasi.push({ nome: "Fase " + (n.fasi.length + 1), criteri: "", voci: [] })),
      fase: async v => {
        const i = +v, x = await this.finestraTesti("Fase", [["nome", "Nome"], ["criteri", "Criteri per passare alla fase dopo", "area"]], p.fasi[i], '<div class="riga-btn piccoli"><button class="btn" data-chiudi="su"' + (i ? '' : ' disabled') + '>↑ Prima</button><button class="btn" data-chiudi="giu"' + (i < p.fasi.length - 1 ? '' : ' disabled') + '>↓ Dopo</button><button class="btn danger" data-chiudi="via">Togli la fase</button></div>');
        if (!x) return;
        if (x.azione === "via") { if (await this.conferma("Togliere la fase?", "«" + p.fasi[i].nome + "» e i suoi esercizi vengono tolti dal protocollo.", "Togli")) await salva(n => n.fasi.splice(i, 1)); return; }
        if (x.azione) return salva(n => { const [f] = n.fasi.splice(i, 1); n.fasi.splice(i + (x.azione === "su" ? -1 : 1), 0, f); });
        await salva(n => Object.assign(n.fasi[i], x));
      },
      es: v => {
        const i = +v, gia = this.d.schede.find(s => s.prot && s.prot.id === p.id && s.prot.fase === i);
        const s = gia || this.creaScheda({ titolo: p.fasi[i].nome, voci: p.fasi[i].voci, prot: { id: p.id, fase: i, base: N.protPulito(p), dopo: p.attesa || "" } }); this.vai("#s/" + s.id);
      },
      usa: v => { const f = p.fasi[+v], s = this.creaScheda({ titolo: p.nome + (f.nome ? " – " + f.nome : ""), voci: N.senzaIndici(f.voci) }); this.vai("#s/" + s.id); } });
  },

  /* ---------- proposte da approvare ---------- */
  vProposte() {
    const P = N.M.proposte;
    this.pagina("Proposte", "altro", '<h3 class="tit">Schede preparate dall\'IA</h3>' + (P.schede.map((s, i) => '<div class="card colonna"><div class="testa-cli"><h2>' + esc(s.titolo) + '</h2><span class="muted small">' + esc([this.nomeCliente(s.cliente), s.creata_il].filter(Boolean).join(" · ")) + '</span></div>' + (s.spiegazione ? '<p class="m0 small">' + esc(s.spiegazione) + '</p>' : '') +
        '<div class="riga-btn"><button class="btn danger" data-az="via" data-v="schede:' + esc(s.id) + '">Scarta</button><button class="btn pri" data-az="apri" data-v="' + i + '">Apri e rivedi</button></div></div>').join("") || '<p class="muted m0">Nessuna.</p>') +
      '<h3 class="tit">Esercizi nuovi</h3>' + (P.esercizi.map((e, i) => { const ic = e.icona && this.cat.icone[e.icona]; return '<div class="card colonna"><div class="testa-cli"><h2>' + esc(e.nome) + '</h2><span class="muted small">' + esc([e.origine === "telefono" ? "dal telefono" : "dall'IA", e.posizione, e.attrezzi || "corpo libero"].filter(Boolean).join(" · ")) + '</span></div>' + (ic ? '<div class="grandi"><img src="data:image/png;base64,' + ic + '" alt=""></div>' : '') + (e.descrizione ? '<p class="m0 small">' + esc(e.descrizione) + '</p>' : '') +
        '<div class="riga-btn"><button class="btn danger" data-az="via" data-v="esercizi:' + esc(e.id) + '">Scarta</button><button class="btn pri" data-az="appr" data-v="' + i + '">Controlla e approva</button></div></div>'; }).join("") || '<p class="muted m0">Nessuno.</p>'), {
      via: async v => { const [genere, rif] = v.split(":"); if (await this.conferma("Scartare la proposta?", "La bozza viene eliminata anche dal PC.", "Scarta")) { await N.metti({ tipo: "proposta", genere, rif }); this.mostra(); } },
      apri: v => { const s = P.schede[+v], gia = this.d.schede.find(x => x.proposta === s.id), x = gia || this.creaScheda({ titolo: s.titolo, cliente: N.cliente(s.cliente) ? s.cliente : "", note_iniziali: s.note_iniziali || "", note_generali: s.note_generali || "", voci: N.senzaIndici(s.voci), proposta: s.id }); this.vai("#s/" + x.id); },
      appr: async v => {
        const e = P.esercizi[+v], C = CAMPI_ESERCIZIO.filter(x => !["livello", "tag", "note"].includes(x[0]));
        const x = await this.finestraTesti("Approva nel catalogo", C, e); if (!x) return; if (!x.nome) return this.avviso("Il nome è obbligatorio.", true);
        await N.metti({ tipo: "proposta", genere: "esercizi", rif: e.id, approva: true, dati: x }); this.mostra(); this.avviso("Approvato: entra nel catalogo.");
      } });
  },

  /* ---------- richieste all'IA (le esegue il PC con Claude Code) ---------- */
  vIA(r) {
    const cod = r.id && r.id !== "-" ? N.codice(r.id) : "", c = cod ? N.cliente(cod) : null, L = cod ? N.schede(cod) : [], prog = r.sotto && L.some(s => s.id === r.sotto);
    const tipi = c ? [["scheda", "Nuova scheda"], ...(L.length ? [["progressione", "Progressione di una scheda"]] : [])] : [["esercizio", "Nuovo esercizio"], ["scheda", "Scheda generica"]];
    this.pagina("Chiedi all'IA", "", '<div class="card colonna">' + (c ? '<p class="m0">Per <b>' + esc(N.nomeDi(c) || cod) + '</b></p>' : '') + '<label class="fl">Che cosa<select class="inp" id="iaT">' + tipi.map(([v, l]) => '<option value="' + v + '"' + (prog && v === "progressione" ? " selected" : "") + '>' + l + '</option>').join("") + '</select></label>' +
      (L.length ? '<label class="fl" id="iaS"' + (prog ? '' : ' hidden') + '>Scheda di partenza<select class="inp">' + L.map(s => '<option value="' + esc(s.id) + '"' + (s.id === r.sotto ? " selected" : "") + '>' + esc(dataIt(s.data) + " · " + s.titolo) + '</option>').join("") + '</select></label>' : '') +
      '<label class="fl">Indicazioni<textarea class="inp" id="iaR" rows="4" placeholder="es. 3 sedute a casa, più lavoro sulle spalle"></textarea></label><label class="check"><input type="checkbox" id="iaN"> Può proporre esercizi nuovi</label></div>' +
      '<p class="muted small m0">Non scrivere nome e cognome: all\'IA arriva solo il profilo anonimo. La lavora il PC con Claude Code' + (N.ind.ia ? "" : ", quando è acceso") + '. La risposta è una bozza da rivedere, in Altro › Proposte.</p>');
    $("main").onchange = e => { if (e.target.id === "iaT" && $("iaS")) $("iaS").hidden = e.target.value !== "progressione"; };
    this.barra('<button class="btn" id="fNo">Annulla</button><button class="btn pri largo" id="fSi">Invia la richiesta</button>').onclick = async e => {
      if (e.target.id === "fNo") history.back();
      if (e.target.id === "fSi" && !this._salvo) {
        const t = $("iaT").value; if (!$("iaR").value.trim() && t !== "progressione") return this.avviso("Scrivi qualche indicazione.", true);
        this._salvo = true;
        try { await N.metti({ tipo: "richiesta", cosa: "proponi", tipo_req: t, cliente: cod, scheda: t === "progressione" ? $("iaS").querySelector("select").value : "", richiesta: $("iaR").value.trim(), consenti_nuovi: $("iaN").checked }); } finally { this._salvo = false; }
        history.back(); this.avviso("Richiesta in coda: la proposta arriva in Altro › Proposte.");
      }
    };
  },
  async notaInScheda(n) {
    if (!n.testo.trim()) return this.avviso("La nota è vuota.", true);
    await N.metti({ tipo: "richiesta", cosa: "importa", cliente: N.cliente(n.cliente) ? n.cliente : "", testo: n.testo.trim() });
    n.esportata = adesso(); if (n.esportata < n.modificata) n.esportata = n.modificata; n.modo = "inviata"; this.salvaOra(); this.esci();
    this.avviso("La nota è in coda: il PC con Claude Code la trasforma in scheda.");
  },

  /* ---------- altro ---------- */
  descrOp(op) {
    const cl = c => { const k = N.cliente(c); return k ? N.nomeDi(k) || k.codice : ""; };
    if (op.tipo === "scheda") return "Scheda «" + op.nuova.titolo + "»" + (cl(op.cliente) ? " di " + cl(op.cliente) : "");
    if (op.tipo === "cliente") return (op.nuovo ? "Nuovo cliente " : "Profilo di ") + (op.nuovo ? N.nomeDi(op.campi) : cl(op.codice));
    if (op.tipo === "catalogo") return "Esercizio " + ((this.esercizio(op.codice) || {}).nome || op.codice);
    if (op.tipo === "protocollo") return op.archivia ? "Protocollo da archiviare" : "Protocollo «" + op.nuovo.nome + "»";
    if (op.tipo === "proposta") return op.approva ? "Esercizio approvato: " + op.dati.nome : "Proposta scartata";
    return { pdf: "PDF di una scheda", proponi: "Richiesta all'IA", importa: "Nota da trasformare in scheda" }[op.cosa] || "Richiesta";
  },
  vAltro() {
    const P = N.M ? N.M.proposte.schede.length + N.M.proposte.esercizi.length : 0, lav = new Set((N.ind && N.ind.lavori) || []), temi = [["", "Automatico"], ["chiaro", "Chiaro"], ["scuro", "Scuro"]];
    const voce = (h, t, s) => '<button class="scelta m0" data-vai="' + h + '"><b>' + t + '</b><span>' + s + '</span></button>';
    this.pagina("Altro", "altro", this.rigaStato() +
      N.errori.map((e, i) => '<div class="nota"><b>Non salvata: ' + esc(this.descrOp(e.op)) + '</b><br>' + esc(e.nota || "") + '<div class="riga-btn">' + (e.op.tipo === "scheda" ? '<button class="btn" data-az="riapri" data-v="' + i + '">Riapri come bozza</button>' : '') + '<button class="btn" data-az="errVia" data-v="' + i + '">Ho visto</button></div></div>').join("") +
      (N.ops.length ? '<div class="card"><b>In attesa del PC</b>' + N.ops.map(o => '<p class="m0 small">' + (lav.has(o.op.id) ? "⚙ " : "• ") + esc(this.descrOp(o.op)) + (lav.has(o.op.id) ? ' <span class="muted">in lavorazione</span>' : o.inviata ? '' : ' <span class="muted">da inviare</span>') + '</p>').join("") + '</div>' : '') +
      (N.M ? voce("#prop", "Proposte" + (P ? " (" + P + ")" : ""), "Schede dell'IA ed esercizi nuovi da approvare.") + voce("#pp", "Protocolli", "Percorsi a fasi, da consultare e modificare.") + voce("#ia/-", "Chiedi all'IA", "Un esercizio nuovo o una scheda generica.") : '') +
      '<div class="card colonna"><div class="fl">Aspetto<div class="seg">' + temi.map(([v, l]) => '<button data-az="tema" data-v="' + v + '" aria-selected="' + (this.d.tema === v) + '">' + l + '</button>').join("") + '</div></div>' +
      '<div class="riga-btn"><button class="btn" data-az="copia">Copia delle bozze</button><button class="btn" data-az="rip">Ripristina</button></div>' +
      '<p class="muted small m0">Sul telefono ci sono ' + (N.permesso("nome") ? 'nome e cognome dei clienti e le note delle schede: tieni attivo il blocco schermo.' : 'i codici dei clienti e le note delle schede.') + ' Clienti da unire, icone, import di file e impostazioni restano sul PC.</p>' +
      '<button class="btn danger" data-az="scoll">Scollega questo telefono</button><p class="muted small m0">Versione ' + VERSIONE_APP + (N.ind ? ' · PC ' + esc(N.ind.versione) + (N.pc ? ' (' + esc(N.pc) + ')' : '') : '') + '</p></div>', {
      riapri: v => { const h = N.riapriErrore(N.errori[+v]); N.errori.splice(+v, 1); N.salvaOps(); if (h) this.vai(h); },
      errVia: v => { N.errori.splice(+v, 1); N.salvaOps(); this.vAltro(); },
      tema: v => { this.d.tema = v; this.salva(); this.tema(); this.vAltro(); },
      copia: () => this.faiCopia(), rip: () => this.ripristina(),
      scoll: async () => {
        const n = N.ops.length;
        if (!(await this.conferma("Scollegare il telefono?", (n ? "Attenzione: " + quanti(n, "modifica non è ancora arrivata al PC e si perde. ", "modifiche non sono ancora arrivate al PC e si perdono. ") : "") + "I dati dei clienti vengono tolti da questo telefono. Sul PC non cambia nulla.", "Scollega"))) return;
        try { await N.chiama("scollega"); } catch (e) { if (e.codice === "rete") return this.avviso("Serve la rete per scollegarlo.", true); }
        await N.dimentica(); this.esci("#"); this.avviso("Telefono scollegato.");
      } });
  },

  /* ---------- collegarsi da dentro l'app: inquadrando il codice o incollando il collegamento ---------- */
  async vistaInquadra() {
    let foto = false; try { foto = !!navigator.mediaDevices && "BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code"); } catch (_) {}
    if (this.rotta().vista !== "collega" || this.rotta().id) return;
    const segui = t => { const m = /#collega\/([^\/\s]+)\/([A-Za-z0-9]{6,12})/.exec(t || ""); if (m) this.sostituisci("#collega/" + m[1] + "/" + m[2]); else this.avviso("Non è il collegamento di CarinaFitCards: usa quello mostrato dal PC.", true); };
    this.pagina("Collega al PC", "", '<div class="card colonna"><h2 class="m0">Collega questo telefono</h2><p class="m0">Sul PC apri <b>Impostazioni › Telefono</b> e premi <b>Collega un telefono</b>. ' + (foto ? 'Poi inquadra il codice che compare.' : 'Inquadra il codice con la fotocamera del telefono, scegli «Copia il collegamento» nella pagina che si apre e torna qui.') + '</p>' +
      (foto ? '<button class="btn pri" data-az="foto">Inquadra il codice</button>' : '') +
      '<label class="fl">' + (foto ? 'Oppure incolla il collegamento' : 'Collegamento') + '<input class="inp" id="cLink" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…"></label>' +
      '<div class="riga-btn"><button class="btn" data-az="incolla">Incolla</button><button class="btn' + (foto ? '' : ' pri') + '" data-az="avanti">Continua</button></div></div>', {
      avanti: () => segui(document.getElementById("cLink").value),
      incolla: async () => { try { const t = await navigator.clipboard.readText(); document.getElementById("cLink").value = t; segui(t); } catch (_) { this.avviso("Tieni premuto sul campo e scegli Incolla.", true); } },
      foto: async () => { const t = await this.inquadra(); if (t) segui(t); } });
  },
  async inquadra() {
    let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); } catch (_) { this.avviso("Non posso usare la fotocamera: consentila nelle impostazioni del telefono, oppure incolla il collegamento.", true); return null; }
    let timer;
    try {
      return await this.dialogo('<h3>Inquadra il codice sul PC</h3><video id="qrVideo" playsinline muted style="width:100%;max-height:60vh;object-fit:cover;border-radius:12px;background:#000"></video><div class="azioni"><span class="sp"></span><button class="btn" data-chiudi="">Annulla</button></div>', { pronto: async (d, chiudi) => {
        const v = d.querySelector("#qrVideo"), D = new BarcodeDetector({ formats: ["qr_code"] }); v.srcObject = s; try { await v.play(); } catch (_) {}
        const guarda = async () => { if (!v.isConnected || !d.open) return; try { const q = (await D.detect(v))[0]; if (q) return chiudi(q.rawValue); } catch (_) {} timer = setTimeout(guarda, 250); };
        guarda();
      } });
    } finally { clearTimeout(timer); for (const t of s.getTracks()) t.stop(); }
  },

  /* ---------- collegamento (dal codice QR del PC: #collega/<indirizzo>/<codice>) ---------- */
  vistaCollega(r) {
    if (!r.id) return this.vistaInquadra();
    const id = decodeURIComponent(r.id), cod = r.sotto, gia = N.attivo, browser = !matchMedia("(display-mode: standalone)").matches;
    this.pagina("Collega al PC", "", '<div class="card colonna"><div class="testa-cli"><h2>Collega questo telefono</h2></div><p class="m0">' + (gia ? 'Questo telefono è già collegato. Se continui, il collegamento viene rifatto.' : 'Clienti, schede, catalogo e protocolli del PC compaiono qui e restano allineati da soli.') + '</p>' +
      '<p class="m0 small muted">Sul telefono arrivano i nomi dei clienti: usa solo il tuo telefono, con il blocco schermo attivo. Le bozze che hai già qui restano.</p><button class="btn pri" data-az="si" id="cSi">Collega</button><button class="btn" data-vai="#">Non ora</button></div>' +
      (browser && !gia ? '<div class="card colonna"><b>Hai già l\'app sulla schermata Home?</b><p class="m0 small muted">Collega quella: copia il collegamento, apri l\'app e scegli ☰ › Collega al PC › Incolla. Vale per un solo collegamento: non toccare «Collega» qui.</p><button class="btn" data-az="copiaColl">Copia il collegamento</button></div>' : ''), {
      copiaColl: async () => { try { await navigator.clipboard.writeText(location.href); this.avviso("Copiato. Ora apri l'app dalla schermata Home."); } catch (_) { this.avviso("Non riesco a copiare: usa «Inquadra il codice» dentro l'app.", true); } },
      si: async (_, b) => {
        if (gia && N.ops.length && !(await this.conferma("Ci sono modifiche in attesa", "Rifacendo il collegamento si perdono. Continuare?", "Continua"))) return;
        b.disabled = true; b.textContent = "Mi collego…";
        try { await N.collega(id, cod); this.sostituisci("#"); await N.giro(); this.mostra(); this.avviso("Telefono collegato."); }
        catch (e) { b.disabled = false; b.textContent = "Riprova"; this.avviso(e.message, true); }
      } });
  },
});
T.avvia();
