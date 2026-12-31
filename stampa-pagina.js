"use strict";
/* Pagina di stampa: l'app ci lascia la scheda in sessionStorage («cfc_stampa»), qui si impagina e si salva in PDF con la stampa di Android.
   È una pagina a parte perché si stampa il documento intero: gli stili della scheda e quelli dell'app non si devono mescolare. */
(() => {
  let D = null; try { D = JSON.parse(sessionStorage.getItem("cfc_stampa")); } catch (_) {}
  const barra = document.getElementById("barra").attachShadow({ mode: "open" }), $ = id => barra.getElementById(id), R = document.documentElement;
  barra.innerHTML = `<style>
.b{font:600 30px/1.25 "Segoe UI",Roboto,system-ui,sans-serif;color:#1f2730;background:#fff;border-top:2px solid #d5dbe1;padding:18px 20px 30px;display:grid;gap:12px;box-shadow:0 -4px 18px rgba(0,0,0,.12)}
.r{display:flex;gap:16px}
button{font:inherit;min-height:96px;border-radius:20px;border:2px solid #8fb6dd;background:#fff;color:#173d63;padding:6px 28px}
#st{flex:1;background:#2f6aa3;border-color:#2f6aa3;color:#fff}#st:disabled{opacity:.5}
label{display:flex;gap:16px;align-items:center;min-height:88px;font-weight:500}input{width:42px;height:42px;margin:0}
button:focus-visible,input:focus-visible{outline:5px solid #2d7ff9;outline-offset:2px}
p{margin:0;font-size:26px;font-weight:400;color:#5b6670}.av{color:#7a5000}[hidden]{display:none!important}
</style><div class="b"><label id="lu"><input type="checkbox" id="uf">Condensa in un foglio</label>
<div id="avvisi"></div><p role="status" id="msg"></p>
<div class="r"><button id="in">Indietro</button><button id="st" disabled>Salva o stampa il PDF</button></div></div>`;
  const spazio = () => R.style.setProperty("--sotto", $("in").closest(".b").offsetHeight + 40 + "px");   // vale solo a schermo (stampa.html)
  $("in").onclick = () => history.length > 1 ? history.back() : location.replace("./");
  if (!D) { $("lu").hidden = $("st").hidden = true; $("msg").textContent = "Non c'è nessuna scheda da stampare: torna all'app e riaprila da lì."; return; }

  let giro = 0;
  async function mostra() {
    const mio = ++giro; $("st").disabled = true; $("msg").textContent = "Preparo la scheda…"; delete R.dataset.pronto;
    const s = { ...D.scheda, un_foglio: $("uf").checked }, p = Stampa.prepara(s, D.cliente, D.impostazioni);
    document.querySelectorAll(".cfc-avv").forEach(x => x.remove());
    for (const x of ["--sp", "--lhk", "--ik"]) R.style.removeProperty(x);
    delete R.dataset.foglio;
    document.title = D.nome;                                   // Android lo usa come nome del file
    document.getElementById("cfccss").textContent = p.css.replace(/@font-face\{[^}]*\}/g, "");
    document.getElementById("cfcpg").textContent = p.pg;
    const w = document.getElementById("cfcw"); w.style.zoom = "";
    w.innerHTML = p.corpo;
    // le icone vengono dalla copia sul telefono: il percorso del PC non viene mai chiesto alla rete
    for (const im of w.querySelectorAll("img")) { const n = decodeURIComponent(im.getAttribute("src").split("/").pop()), b = D.icone[n]; if (b) im.src = "data:image/png;base64," + b; else im.removeAttribute("src"); }
    await Promise.all([...w.querySelectorAll("img[src]")].map(i => i.decode().catch(() => 0)));
    await Promise.all(['400 10pt "CFC Montserrat"', 'italic 10pt "CFC Montserrat"', '10pt "Nirmala UI"', '700 10pt "Nirmala UI"'].map(x => document.fonts.load(x).catch(() => 0)));
    if (mio !== giro) return;
    if (s.un_foglio) {
      const c = document.createElement("script"); c.textContent = Stampa.script(p.cfg); document.body.append(c); c.remove();
      for (let i = 0; i < 200 && !R.dataset.foglio; i++) await new Promise(r => setTimeout(r, 30));
      if (mio !== giro) return;
    }
    $("msg").textContent = !s.un_foglio ? "Nella finestra di stampa scegli «Salva come PDF»." : R.dataset.foglio === "si" ? "Entra in un foglio. Nella finestra di stampa scegli «Salva come PDF»." : "Non entra in un foglio: resta su più pagine.";
    $("st").disabled = false; R.dataset.pronto = s.un_foglio ? "un-foglio" : "normale"; spazio();
  }
  $("uf").checked = !!D.scheda.un_foglio;
  $("uf").onchange = mostra;
  $("st").onclick = () => print();
  for (const t of D.avvisi || []) { const p = document.createElement("p"); p.className = "av"; p.textContent = t; $("avvisi").append(p); }
  mostra();
})();
