"use strict";
/* Le quattro impaginazioni di app\stampa.py portate in JavaScript, funzione per funzione.
   CSS e «Condensa in un foglio» stanno in stampa-modelli.js, ricavato da stampa.py: se cambia stampa.py vanno aggiornati tutti e due
   (app\test\estrai_modelli.py e app\test\test_stampa_telefono.py nel programma del PC). */
const Stampa = (() => {
  const MESI = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];
  const ICONA_PT = { piccola: 44, media: 60, grande: 80 };
  const str = x => x == null || x === false ? "" : String(x), st = x => str(x).trim();
  const h = t => str(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  const br = t => h(t).replace(/\n/g, "<br>");
  const togliPunti = t => t.replace(/\.+$/, "");
  // come «testo % valori» di Python
  const f = (t, v) => t.replace(/%(?:%|\((\w+)\)(?:\.(\d))?([sdf]))/g, (m, k, dec, tipo) => m === "%%" ? "%" : tipo === "f" ? v[k].toFixed(+dec) : tipo === "d" ? String(Math.trunc(v[k])) : String(v[k]));

  function meseAnno(d) { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(d || ""); return m && +m[2] >= 1 && +m[2] <= 12 ? MESI[m[2] - 1] + " " + +m[1] : d || ""; }
  function recupero(r) {
    r = st(r);
    let m = /^(\d+)\s*(?:s|sec|secondi|"|”)?$/i.exec(r);
    if (m) { const s = +m[1]; return s >= 60 ? Math.floor(s / 60) + "’" + (s % 60 ? String(s % 60).padStart(2, "0") : "") : s + "”"; }
    m = /^(\d+)\s*(?:min|minuti|'|’)$/i.exec(r);
    return m ? m[1] + "’" : r;
  }
  function dose(e, rec = "rec.") {
    const s = st(e.serie), r = st(e.ripetizioni), q = recupero(e.recupero);
    let out = s && r ? s + "x" + r : s || r;
    if (q) out += /^(no|nessuno|senza)$/i.test(q) ? (rec === "rec." ? " NO rec." : " senza recupero") : (out ? " " : "") + rec + " " + q;
    return out.trim();
  }
  const tipo = v => v.tipo || "esercizio";
  function raggruppa(voci) {
    const out = [];
    for (let i = 0; i < voci.length; i++) {
      const v = voci[i]; let sub = null;
      if (tipo(v) === "gruppo") { sub = []; while (i + 1 < voci.length && ["esercizio", "cardio"].includes(tipo(voci[i + 1])) && voci[i + 1].sottovoce) sub.push(voci[++i]); }
      out.push([v, sub]);
    }
    return out;
  }

  /* ---------- PHA ---------- */
  const FORMATI_PHA = { triset: "TRISET", superset: "SUPER SET", giantset: "GIANT SET", circuito: "CIRCUITO" };
  const SENZA_REC = ["", "no", "0", "senza", "senza recupero", "nessuno", "nessun recupero"];
  function lettera(n) { let s = ""; n++; while (n) { const r = (n - 1) % 26; n = Math.floor((n - 1) / 26); s = String.fromCharCode(65 + r) + s; } return s; }
  function roundTxt(r, circ) {
    r = st(r); const m = /^(\d+)\s*(?:-|–|\/|o|a)\s*(\d+)$/.exec(r), uno = /^\d+$/.test(r);
    if (circ) return m ? "Ripetere " + m[1] + " o " + m[2] + " volte" : uno ? "Ripetere " + r + " volt" + (r === "1" ? "a" : "e") : r ? "Ripetere " + r : "";
    return m ? "da " + m[1] + " a " + m[2] + " round" : uno ? r + " round" : r;
  }
  function rigaPha(p, n) {
    if (!p || typeof p !== "object") return "";
    if (st(p.testo)) return st(p.testo);
    const fo = st(p.formato || "triset").toLowerCase(), circ = fo === "circuito", rt = roundTxt(p.round, circ), rec = st(p.recupero), senza = SENZA_REC.includes(rec.toLowerCase()), parti = [];
    if (circ) { parti.push("CIRCUITO"); if (rt) parti.push(rt + (senza ? "" : ", recupero " + recupero(rec) + " tra un giro e l'altro")); }
    else { const nome = FORMATI_PHA[fo] || fo.toUpperCase(); parti.push((n ? n + " " + nome : nome) + ", " + [rt, senza ? "senza recupero" : "recupero " + recupero(rec) + " tra i round"].filter(Boolean).join(" ")); }
    if (st(p.pausa)) parti.push("Pausa di " + st(p.pausa) + " tra gli esercizi");
    if (st(p.nota)) parti.push(togliPunti(st(p.nota)));
    return parti.join(". ");
  }
  const durata = d => { d = st(d); return /^\d+$/.test(d) ? d + "'" : d; };
  const testoCardio = v => [durata(v.durata), st(v.attivita || "CARDIO").toUpperCase(), st(v.note)].filter(Boolean).join(" ");
  function conEtichetta(e, et) {
    if (tipo(e) === "cardio") return { tipo: "testo", testo: testoCardio(e), etichetta: et, cardio: true };
    const x = { ...e, etichetta: et }; delete x.sottovoce; return x;
  }
  function espandiPha(voci) {
    const el = raggruppa(voci || []), out = []; let inPha = false, n = 0;
    el.forEach(([v, sub], i) => {
      const t = tipo(v);
      if (t === "sezione") {
        out.push(v); inPha = !!v.pha && typeof v.pha === "object"; n = 0;
        if (inPha) {
          let ng = 0;
          for (const [w, sw] of el.slice(i + 1)) { if (tipo(w) === "sezione") break; if (tipo(w) === "gruppo" && sw.length) ng++; }
          const r = rigaPha(v.pha, ng); if (r) out.push({ tipo: "riga_pha", testo: r });
        }
      } else if (!inPha) {
        if (t === "cardio") out.push({ tipo: "testo", testo: testoCardio(v), cardio: true });
        else { out.push(v); for (const e of sub || []) out.push(tipo(e) === "cardio" ? { tipo: "esercizio", nome: testoCardio(e), sottovoce: true } : e); }
      } else if (t === "gruppo") { if (sub.length) { const L = lettera(n++); sub.forEach((e, k) => out.push(conEtichetta(e, L + (k + 1)))); } }
      else if (t === "esercizio" || t === "cardio") out.push(conEtichetta(v, lettera(n++)));
      else out.push(v);
    });
    return out;
  }
  const elementi = s => raggruppa(espandiPha(s.esercizi));

  /* ---------- testi ---------- */
  const eti = v => st(v.etichetta) ? h(st(v.etichetta) + ".") : "";
  function sp(...p) { let out = ""; for (const x of p) if (x) out += !out || ",.;:".includes(x[0]) ? x : " " + x; return out; }
  function dettaglio(e) { const d = st(e.dettaglio), c = st(e.colore_elastico); return c && !d.toLowerCase().includes(c.toLowerCase()) ? sp(d + (d ? "," : ""), "elastico " + c) : d; }
  const distretto = (e, punto = true) => { const d = togliPunti(st(e.distretto)).toUpperCase(); return d ? h(d) + (punto ? "." : "") : ""; };
  const distPunto = v => st(v.distretto) ? h(togliPunti(st(v.distretto)).toUpperCase()) + "." : "";
  const sottovoce = (e, rec = "rec.", dist = true) => sp(dist ? distretto(e, dist !== "senza punto") : "", '<span class="nms">' + h(e.nome) + "</span>", h(dettaglio(e)), h(dose(e, rec)), h(e.note));
  const conIcona = e => !!e.icona && ![false, "no", ""].includes(e.mostra_icona === undefined ? true : e.mostra_icona);
  function attenzione(a) { a = st(a); return a && !a.toUpperCase().startsWith("ATTENZIONE") ? "ATTENZIONE: " + a : a; }
  function titoloSezione(t) { t = st(t); const m = /^([A-Za-z0-9]{1,3}\.)\s*(.*)$/.exec(t); return m ? '<span class="lt">' + h(m[1]) + "</span> " + h(m[2]) : h(t); }
  const nomeCliente = (s, c) => c && Object.keys(c).length ? (str(c.nome) + " " + str(c.cognome)).trim() : str(s.cliente);
  const clsSez = v => v.nuova_pagina ? "sez pb" : "sez";

  /* ---------- icone ---------- */
  const srcFile = (x, base) => x ? base + "/dati/icone/png/" + encodeURIComponent(x).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase()) : "";
  function fasi(v) {
    if (!v.icona) return [];
    const L = x => typeof x === "string" ? x.split("|") : x || [], et = L(v.etichette_fasi);
    return [v.icona, ...L(v.icone_fasi).map(st).filter(Boolean)].slice(0, 5).map((x, i) => [x, i < et.length ? st(et[i]) : ""]);
  }
  function htmlFasi(v, base) {
    const F = fasi(v); if (!F.length) return "";
    if (F.length === 1 && !F[0][1]) return '<img src="' + h(srcFile(F[0][0], base)) + '" alt="">';
    const lab = F.some(x => x[1]), w = Math.trunc(97 / F.length);
    return '<span class="fs' + (lab ? " lab" : "") + '">' + F.map(([x, et]) => '<span class="f" style="max-width:' + w + '%">' + (lab ? '<span class="et">' + h(et) + "</span>" : "") + '<img src="' + h(srcFile(x, base)) + '" alt=""></span>').join("") + "</span>";
  }
  const cssFasi = ih => f(TPL.CSS_FASI, { ih, ihl: ih - 10 });
  function filaIcone(sub, base) {
    const el = sub.map((e, i) => conIcona(e) ? '<div class="fi-c' + (fasi(e).length > 1 ? " multi" : "") + '">' + htmlFasi(e, base) + "<b>" + (i + 1) + "</b></div>" : "").join("");
    return el ? '<div class="fila">' + el + "</div>" : "";
  }

  /* ---------- stile dalle Impostazioni ---------- */
  const FONT = ["Montserrat", "Arial", "Calibri", "Cambria", "Georgia", "Times New Roman", "Trebuchet MS", "Verdana"];
  const BASE = { testuale: 10, tabellare: 8, griglia: 8, elenco: 12 };
  const SEL = {
    testuale: { titolo: ".cl, .dt", sezione: ".sez", nome: ".nm, .nms", testo: "body" },
    tabellare: { titolo: "th.tit .cl, th.tit .dt", sezione: "tr.sez td", nome: "td.ex > b:first-of-type, .nms", testo: "body, td.ex" },
    griglia: { titolo: ".cl, .ti", sezione: ".sez, .grp .gt", nome: ".tx > b:first-child, .nms", testo: ".tx, .lib, .in, .fi, .grp .gl" },
    elenco: { titolo: ".hd", sezione: ".sez", nome: ".nmb b, #cfcw > p:not(.sv) > b:first-of-type, .nms", testo: "body" } };
  const SEL_DIM = { testuale: { titolo: ".cl" }, tabellare: { titolo: "th.tit .cl" } };
  const numero = (v, lo, hi) => { const t = str(v).replace(",", ".").trim(), x = t ? Number(t) : NaN; return x >= lo && x <= hi ? x : null; };
  function cssStile(imp, fmt) {
    const S = imp.stile_schede || {}, out = [];
    for (const k of ["titolo", "sezione", "nome", "testo"]) {
      const x = S[k] && typeof S[k] === "object" ? S[k] : {}, sel = SEL[fmt][k], d = numero(x.dimensione, 6, 30);
      if (FONT.includes(x.font)) out.push(sel + "{font-family:" + (x.font === "Montserrat" ? '"CFC Montserrat","Montserrat",sans-serif' : '"' + x.font + '",sans-serif') + "}");
      if (["sì", "no"].includes(x.grassetto)) out.push(sel + "{font-weight:" + (x.grassetto === "sì" ? 700 : 400) + "}");
      if (d) out.push(((SEL_DIM[fmt] || {})[k] || sel) + "{font-size:" + d + "pt}");
    }
    const il = numero(S.interlinea, 0.9, 3), n = numero(S.paragrafi, 0, 40);
    if (il) out.push(SEL[fmt].testo + "{line-height:calc(" + il + " * var(--lhk,1))}");
    if (n !== null) out.push({
      testuale: "#cfcw p:not(.cl):not(.dt){margin-top:calc(" + n + "pt * var(--sp,1))}",
      tabellare: "td.ex{padding-top:calc(" + n + "pt * var(--sp,1) / 2);padding-bottom:calc(" + n + "pt * var(--sp,1) / 2)}",
      griglia: ".g{row-gap:calc(" + n + "pt * var(--sp,1))}.sez + .g{margin-top:calc(" + n + "pt * var(--sp,1))}.g + .sez,.sez + .sez{margin-top:calc(" + n + "pt * var(--sp,1) + 6pt)}",
      elenco: "#cfcw > p:not(.in), #cfcw > .blk{margin-top:calc(" + n + "pt * var(--sp,1))}#cfcw > .blk{margin-bottom:0}" }[fmt]);
    return out.join("\n");
  }
  function pagina(s, cli, imp, fmt, base, css, corpo, m, mc, ico) {
    const mm = m.map(x => x + "mm").join(" "), dim = numero(((imp.stile_schede || {}).testo || {}).dimensione, 6, 30) || BASE[fmt];
    return { titolo: "Scheda " + nomeCliente(s, cli), css: f(TPL.font_face, { b: base }) + css + "\n" + cssStile(imp, fmt) + TPL.avviso,
      pg: "@page{size:A4;margin:" + mm + "}@media screen{body{padding:" + mm + "}}", corpo,
      cfg: { on: !!s.un_foglio, m, mc: mc || null, zmin: Math.round(Math.min(1, 9 / dim) * 1e4) / 1e4, ico: !!ico, min: 9 } };
  }

  /* ---------- 1. solo testo ---------- */
  function testuale(s, cli, imp, base) {
    const righe = elementi(s).map(([v, sub]) => {
      const t = tipo(v);
      if (t === "sezione") return '<p class="' + clsSez(v) + '">' + h(v.titolo) + "</p>";
      if (t === "riga_pha") return '<p class="pha">' + h(v.testo) + "</p>";
      if (t === "gruppo") return '<p>- <span class="nm">' + h(v.titolo) + "</span></p>" + sub.map((e, i) => '<p class="sv"><b>' + (i + 1) + ".</b> " + sottovoce(e) + "</p>").join("");
      if (t === "testo") return "<p>- " + sp(eti(v), '<span class="nm">' + h(v.testo) + "</span>") + "</p>";
      if (t === "vuota") return '<p class="vu">&nbsp;</p>';
      const alt = st(v.alternativa), att = attenzione(v.attenzione);
      return "<p>- " + sp(eti(v), distPunto(v), '<span class="nm">' + h(v.nome) + "</span>", h(dettaglio(v)), h(dose(v)), h(v.note),
        alt && '<i>alternativa:</i> <span class="nm">' + h(alt) + "</span>", att && '<span class="att">' + h(att) + "</span>") + "</p>";
    });
    const intro = st(s.note_iniziali), fine = st(s.note_generali), LH = 1.35, PASSO = 1.83;
    return pagina(s, cli, imp, "testuale", base, f(TPL.testuale, { fs: 10, fn: 13, fd: 11, lh: LH, gap: PASSO - LH, riga: PASSO + (PASSO - LH), dopo_data: 10 * PASSO }),
      '<p class="cl">' + h(nomeCliente(s, cli)) + '</p><p class="dt">' + h(meseAnno(s.data)) + "</p>" + (intro && '<p class="in">' + br(intro) + "</p>") + righe.join("") + (fine && '<p class="fi">' + br(fine) + "</p>"),
      [24, 25.4, 24, 25.4], [17.6, 17.6, 17.6, 17.6]);
  }

  /* ---------- 2. tabella ---------- */
  function tabellare(s, cli, imp, base) {
    let cols = str(s.colonne).split(/[,;\s]+/).filter(Boolean); if (!cols.length) cols = ["1", "2", "3", "4", "5", "6", "7", "8"];
    const nc = cols.length, tot = nc + 1, lab = str(s.colonne_titolo || "Settimane").trim(), vuote = '<td class="w"></td>'.repeat(nc);
    const prog = p => (p.startsWith("+") ? "" : "+ ") + h(p);
    const righe = elementi(s).map(([v, sub]) => {
      const t = tipo(v);
      if (t === "sezione") return '<tr class="' + clsSez(v) + '"><td colspan="' + tot + '">' + titoloSezione(v.titolo) + "</td></tr>";
      if (t === "riga_pha") return '<tr class="pha"><td colspan="' + tot + '">' + h(v.testo) + "</td></tr>";
      if (t === "gruppo") return '<tr class="grp"><td class="ex"><b>' + h(v.titolo) + "</b></td>" + vuote + "</tr>" + sub.map((e, i) => { const p = st(e.progressione);
        return '<tr class="grp"><td class="ex sv"><b>' + (i + 1) + ".</b> " + sottovoce(e) + (p && ' <span class="pr">' + prog(p) + "</span>") + "</td>" + vuote + "</tr>"; }).join("");
      const et = eti(v) && "<b>" + eti(v) + "</b>";
      if (t === "testo") return '<tr><td class="ex lib">' + sp(et, h(v.testo)) + "</td>" + vuote + "</tr>";
      if (t === "vuota") return '<tr class="vu"><td colspan="' + tot + '">&nbsp;</td></tr>';
      const alt = st(v.alternativa), att = attenzione(v.attenzione), p = st(v.progressione);
      return '<tr><td class="ex">' + sp(et, distPunto(v), "<b>" + h(v.nome) + "</b>", h(dettaglio(v)), alt && '<i>alternativa:</i> <b class="alt">' + h(alt) + "</b>",
        h(dose(v)), h(v.note), att && '<span class="pr">' + h(att) + "</span>", p && '<span class="pr">' + prog(p) + "</span>") + "</td>" + vuote + "</tr>";
    });
    const intro = st(s.note_iniziali), fine = st(s.note_generali);
    if (fine) { const i = fine.indexOf("\n"), prima = i < 0 ? fine : fine.slice(0, i), resto = i < 0 ? "" : fine.slice(i + 1);
      righe.push('<tr class="fine"><td colspan="' + tot + '"><b>' + h(prima) + "</b>" + (resto && "<br>" + br(resto)) + "</td></tr>"); }
    const testa = '<thead><tr><th class="tit" colspan="' + tot + '"><span class="cl">' + h(nomeCliente(s, cli)) + '</span> <span class="dt">' + h(meseAnno(s.data)) + '</span></th></tr><tr><th class="es" rowspan="2">ESERCIZIO</th><th class="lab" colspan="' + nc + '">' + h(lab) + "</th></tr><tr>" +
      cols.map(c => '<th class="num">' + h(c) + "</th>").join("") + "</tr></thead>";
    return pagina(s, cli, imp, "tabellare", base, f(TPL.tabellare, { cw: nc > 5 ? 160 / nc : 24, lf: lab.length <= 14 ? 8 : 7, lw: lab.length <= 14 ? 400 : 500 }),
      "<table><colgroup><col>" + '<col class="w">'.repeat(nc) + "</colgroup>" + testa + "<tbody>" + (intro && '<tr class="in"><td colspan="' + tot + '">' + br(intro) + "</td></tr>") + righe.join("") + "</tbody></table>", [10, 10, 12, 10]);
  }

  /* ---------- 3. icone a griglia ---------- */
  function griglia(s, cli, imp, base) {
    const ih = ICONA_PT[imp.dimensione_icone] || 60;
    // una griglia per sezione, con i titoli fuori: così il salto pagina non sposta tutta la griglia
    const cella = ([v, sub]) => {
      const t = tipo(v), et = eti(v) && "<b>" + eti(v) + "</b>";
      if (t === "sezione") return '<div class="' + clsSez(v) + '">' + h(v.titolo) + "</div>";
      if (t === "riga_pha") return '<div class="lib pha">' + h(v.testo) + "</div>";
      if (t === "gruppo") return '<div class="grp"><div class="gt">' + h(v.titolo) + "</div>" + filaIcone(sub, base) + '<div class="gl">' + sub.map((e, i) => "<b>" + (i + 1) + ".</b> " + sottovoce(e, "recupero", false)).join("<br>") + "</div></div>";
      if (t === "testo") return '<div class="lib">' + sp(et, br(v.testo)) + "</div>";
      if (t === "vuota") return '<div class="lib">&nbsp;</div>';
      const descr = st(v.descrizione), att = attenzione(v.attenzione), alt = st(v.alternativa), coda = sp(h(dettaglio(v)), h(dose(v, "recupero")), h(v.note));
      let x = descr ? sp(et, br(descr)) + (coda && "<br>" + coda) : sp(et, "<b>" + h(v.nome) + "</b>", coda);
      if (alt) x += "<br>alternativa: " + h(alt);
      if (att) x += "<br><b>" + h(att) + "</b>";
      return '<div class="c' + (fasi(v).length >= 3 ? " w2" : "") + '"><div class="im">' + htmlFasi(v, base) + '</div><div class="tx">' + x + "</div></div>";
    };
    let blocchi = "", celle = "";
    const chiudi = () => { if (celle) blocchi += '<div class="g">' + celle + "</div>"; celle = ""; };
    for (const e of elementi(s)) if (tipo(e[0]) === "sezione") { chiudi(); blocchi += cella(e); } else celle += cella(e);
    chiudi();
    const intro = st(s.note_iniziali), fine = st(s.note_generali), tit = st(s.titolo);
    return pagina(s, cli, imp, "griglia", base, f(TPL.griglia, { ih }) + cssFasi(ih) + f(TPL.CSS_FILA, { ih }),
      '<div class="cl">' + h(nomeCliente(s, cli)) + "</div>" + (tit && '<div class="ti">' + h(tit) + "</div>") + (intro && '<div class="in">' + br(intro) + "</div>") + blocchi + (fine && '<div class="fi">' + br(fine) + "</div>"),
      [15, 16, 14, 16], null, true);
  }

  /* ---------- 4. elenco con icone ---------- */
  function elenco(s, cli, imp, base) {
    const ih = ICONA_PT[imp.dimensione_icone] || 60, i2 = Math.trunc(ih * 1.15);
    const blocchi = elementi(s).map(([v, sub]) => {
      const t = tipo(v);
      if (t === "sezione") return '<p class="' + clsSez(v) + '">' + h(v.titolo) + "</p>";
      if (t === "riga_pha") return '<p class="pha">' + h(v.testo) + "</p>";
      if (t === "gruppo") return "<p>- " + h(str(v.titolo).toUpperCase()) + "</p>" + sub.map((e, i) => '<p class="sv"><b>' + (i + 1) + ".</b> " + sottovoce(e, "rec.", "senza punto") + "</p>").join("") + filaIcone(sub, base);
      if (t === "testo") return "<p>- " + sp(eti(v), h(v.testo)) + "</p>";
      if (t === "vuota") return "<p>&nbsp;</p>";
      const dist = distretto(v, false), alt = st(v.alternativa), att = attenzione(v.attenzione), altH = alt && "<i>alternativa:</i> <b>" + h(alt) + "</b>", descr = st(v.descrizione);
      if (!conIcona(v)) return "<p>- " + sp(eti(v), dist, "<b>" + h(v.nome) + "</b>", h(dettaglio(v)), altH, h(dose(v)), h(v.note), att && '<span class="att">' + h(att) + "</span>") + "</p>";
      return '<div class="blk' + (fasi(v).length > 1 ? " multi" : "") + '"><div class="sx">' + (dist || eti(v) ? "<p>- " + sp(eti(v), dist) + "</p>" : "") + '<p class="nmb"><b>' + h(v.nome) + "</b></p>" + (descr && "<p>" + br(descr) + "</p>") + (att && '<p class="att">' + h(att) + "</p>") +
        "<p>" + sp(h(dettaglio(v)), altH, h(dose(v)), h(v.note)) + '</p></div><div class="dx">' + htmlFasi(v, base) + "</div></div>";
    });
    const intro = st(s.note_iniziali), fine = st(s.note_generali);
    return pagina(s, cli, imp, "elenco", base, f(TPL.elenco, { ih: i2 }) + cssFasi(i2) + f(TPL.CSS_FILA, { ih }),
      '<div class="hd"><span>' + h(nomeCliente(s, cli)) + "</span><span>" + h(meseAnno(s.data)) + "</span></div>" + (intro && '<p class="in">' + br(intro) + "</p>") + blocchi.join("") + (fine && '<p class="fi">' + br(fine) + "</p>"),
      [22, 15, 18, 15], [14, 14, 12, 14], true);
  }

  function prepara(s, cli, imp, base = "") {
    const v = s.versione || "illustrata";
    return (v === "testuale" ? testuale : v === "tabellare" ? tabellare : (s.impaginazione || "griglia") === "elenco" ? elenco : griglia)(s, cli, imp || {}, base);
  }
  const script = cfg => TPL.FIT_JS.replace("%s", () => JSON.stringify(cfg));
  return { prepara, script };
})();
