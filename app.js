// ============================================================
//  De quiz-machine. Inhoud staat in quiz.js.
// ============================================================

const KLEUREN = ["#e9b949", "#d83a2c", "#4fb37a", "#6fa8dc", "#c27ba0", "#f08a4b", "#9fc5a8", "#f4ecdc", "#b4a7d6", "#e06666"];
const OPSLAG = "kerstquiz-staat-v2";
const TIMER_SEC = 30;
const PIXEL_DUUR = 30;
const PIXEL_MAX_BLOK = 90; // grootte van de blokjes aan het begin (px)

// ---------- staat ----------
// spelers: {id, naam, kleur, correctie}
// uitslag: { "r-v": [id1, id2, id3] }  wie riep het eerst
const nieuweSpeler = (naam, i) => ({ id: Date.now().toString(36) + i, naam, kleur: KLEUREN[i % KLEUREN.length], correctie: 0 });
let staat = laad() || { spelers: (QUIZ.deelnemers || []).map(nieuweSpeler), dia: 0, onthuld: {}, uitslag: {} };
function bewaar() { localStorage.setItem(OPSLAG, JSON.stringify(staat)); }
function laad() { try { return JSON.parse(localStorage.getItem(OPSLAG)); } catch { return null; } }

// ---------- dia's opbouwen ----------
const dias = [{ soort: "start" }];
let vraagTeller = 0;
QUIZ.rondes.forEach((ronde, r) => {
  dias.push({ soort: "ronde", r });
  ronde.vragen.forEach((_, v) => dias.push({ soort: "vraag", r, v, nr: vraagTeller++ }));
  dias.push({ soort: "scores", r });
});
dias.push({ soort: "einde" });
const TOTAAL_VRAGEN = vraagTeller;
if (staat.dia >= dias.length) staat.dia = 0;

// ---------- hulpjes ----------
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const speler = (id) => staat.spelers.find((s) => s.id === id);
const vraagVan = (d) => QUIZ.rondes[d.r].vragen[d.v];

// Slokken lopen op van slokkenStart naar slokkenEind over de hele quiz
function slokkenVoor(d) {
  const q = vraagVan(d);
  if (q.slokken) return q.slokken;
  if (TOTAAL_VRAGEN <= 1) return QUIZ.slokkenEind;
  const t = d.nr / (TOTAAL_VRAGEN - 1);
  return Math.round(QUIZ.slokkenStart + (QUIZ.slokkenEind - QUIZ.slokkenStart) * t);
}

// Punten en slokken worden altijd opnieuw uitgerekend uit de uitslagen,
// zodat je een uitslag achteraf nog kunt aanpassen.
function totalen() {
  const t = {};
  staat.spelers.forEach((s) => (t[s.id] = { punten: s.correctie || 0, slokken: 0, gewonnen: 0 }));
  dias.filter((d) => d.soort === "vraag").forEach((d) => {
    const top = staat.uitslag[`${d.r}-${d.v}`];
    if (!top) return;
    const slok = slokkenVoor(d);
    if (vraagVan(d).wijs) { top.forEach((id) => { if (t[id]) t[id].slokken += slok; }); return; }
    top.forEach((id, plek) => {
      if (!t[id]) return;
      t[id].punten += QUIZ.punten[plek] || 0;
      if (plek === 0) t[id].gewonnen++;
    });
    staat.spelers.forEach((s) => { if (!top.includes(s.id)) t[s.id].slokken += slok; });
  });
  return t;
}
function gesorteerd() {
  const t = totalen();
  return staat.spelers.map((s) => ({ ...s, ...t[s.id] })).sort((a, b) => b.punten - a.punten);
}

// ---------- weergave ----------
let timer = null;
let pixel = null;

function toon() {
  stopTimer();
  stopPixel();
  const d = dias[staat.dia];
  const podium = $("#podium");
  podium.innerHTML = "";
  const el = document.createElement("section");
  el.className = "dia";
  podium.appendChild(el);

  if (d.soort === "start") startDia(el);
  if (d.soort === "ronde") rondeDia(el, d.r);
  if (d.soort === "vraag") vraagDia(el, d);
  if (d.soort === "scores") scoreDia(el, d.r);
  if (d.soort === "einde") eindDia(el);

  const pos = $("#positie");
  if (d.soort === "start") pos.innerHTML = `${esc(QUIZ.titel)} <b>${esc(QUIZ.jaar)}</b>`;
  else if (d.soort === "einde") pos.innerHTML = "Einde";
  else pos.innerHTML = `Ronde <b>${d.r + 1}</b> / ${QUIZ.rondes.length} &nbsp;·&nbsp; ${esc(QUIZ.rondes[d.r].titel)}`;
  $("#voortgang").style.width = (staat.dia / (dias.length - 1)) * 100 + "%";
  $("#vorige").disabled = staat.dia === 0;
  $("#volgende").disabled = staat.dia === dias.length - 1;
  tekenPaneel();
  bewaar();
}

// ---------- start ----------
function startDia(el) {
  const titel = esc(QUIZ.titel).replace(/(\S+)$/, "<em>$1</em>");
  el.innerHTML = `
    <div class="start">
      <div>
        <span class="label">Kerst ${esc(QUIZ.jaar)}</span>
        <h1>${titel}</h1>
        <p class="sub">${esc(QUIZ.ondertitel)}</p>
        <ul class="regels">
          <li><b>Niks typen.</b> Weet je het? Schreeuw het.</li>
          <li><b>Snelste drie</b> krijgen ${QUIZ.punten.join(", ")} punten en hoeven niet te drinken.</li>
          <li><b>De nummer 1</b> deelt de slokken uit. De rest drinkt.</li>
          <li><b>Het loopt op:</b> ${QUIZ.slokkenStart} slokken bij de eerste vraag, ${QUIZ.slokkenEind} bij de laatste.</li>
        </ul>
      </div>
      <div class="teams">
        <div class="spelers-kop">
          <h2>Spelers</h2>
          ${QUIZ.deelnemers?.length ? `<button class="knopje" id="vaste-groep">Deelnemers terugzetten</button>` : ""}
        </div>
        <div id="spelerlijst" class="spelerlijst"></div>
        <form class="team-toevoegen" id="spelerform">
          <input id="spelernaam" placeholder="Naam…" autocomplete="off">
          <button class="grote-knop stil" type="submit">Voeg toe</button>
        </form>
        <button class="grote-knop breed" id="begin">Start de quiz</button>
      </div>
    </div>`;
  tekenSpelers();
  $("#spelerform").onsubmit = (e) => {
    e.preventDefault();
    const naam = $("#spelernaam").value.trim();
    if (!naam) return;
    staat.spelers.push({ id: Date.now().toString(36), naam, kleur: KLEUREN[staat.spelers.length % KLEUREN.length], correctie: 0 });
    $("#spelernaam").value = "";
    tekenSpelers(); bewaar();
  };
  $("#begin").onclick = volgende;
  const vast = $("#vaste-groep");
  if (vast) vast.onclick = () => {
    if (Object.keys(staat.uitslag).length && !confirm("Alle scores worden gewist. Doorgaan?")) return;
    staat.spelers = QUIZ.deelnemers.map(nieuweSpeler);
    staat.uitslag = {};
    tekenSpelers(); bewaar();
  };
}

function tekenSpelers() {
  const lijst = $("#spelerlijst");
  if (!lijst) return;
  lijst.innerHTML = staat.spelers.length ? "" : `<p class="leeg-tekst">Nog geen spelers. Zet iedereen die meedoet hieronder.</p>`;
  staat.spelers.forEach((s, i) => {
    const rij = document.createElement("div");
    rij.className = "team-rij";
    rij.innerHTML = `<span class="stip" style="background:${s.kleur}"></span><input value="${esc(s.naam)}"><button title="Verwijder">&times;</button>`;
    rij.querySelector("input").oninput = (e) => { s.naam = e.target.value; bewaar(); };
    rij.querySelector("button").onclick = () => { staat.spelers.splice(i, 1); tekenSpelers(); bewaar(); };
    lijst.appendChild(rij);
  });
}

// ---------- ronde ----------
function rondeDia(el, r) {
  const ronde = QUIZ.rondes[r];
  const vragen = dias.filter((d) => d.soort === "vraag" && d.r === r);
  const s1 = slokkenVoor(vragen[0]), s2 = slokkenVoor(vragen[vragen.length - 1]);
  el.innerHTML = `
    <div class="ronde">
      <div class="nummer">Ronde ${r + 1}</div>
      <h2>${esc(ronde.titel)}</h2>
      <p>${esc(ronde.omschrijving)}</p>
      <div class="ronde-info">
        <span>${ronde.vragen.length} ${ronde.vragen.length === 1 ? "vraag" : "vragen"}</span>
        <span class="slok-pil">${s1 === s2 ? s1 : `${s1} tot ${s2}`} slokken per vraag</span>
      </div>
    </div>`;
}

// ---------- vraag ----------
function mediaHtml(q) {
  if (q.type === "vraag" || q.type === "opdracht") return "";
  const soort = q.type === "video" ? "Filmpje" : "Foto";
  if (!q.src) {
    return `<div class="media leeg"><div><span>${soort} komt hier</span>vul <code>src</code> in quiz.js</div></div>`;
  }
  if (q.type === "video") return `<div class="media"><video src="${esc(q.src)}" controls playsinline preload="metadata"></video></div>`;
  if (q.type === "pixel") return `
    <div class="media pixel" id="pixel">
      <canvas></canvas>
      <button class="pixel-knop" id="pixel-knop" title="Start / pauze (spatie)"></button>
      <div class="pixel-balk"><div class="pixel-vul" id="pixel-vul"></div></div>
    </div>`;
  return `<div class="media"><img src="${esc(q.src)}" alt=""></div>`;
}

function vraagDia(el, d) {
  const q = vraagVan(d);
  const sleutel = `${d.r}-${d.v}`;
  const opdracht = q.type === "opdracht";
  const onthuld = opdracht || !!staat.onthuld[sleutel];
  const slok = slokkenVoor(d);
  const letters = "ABCDEF";

  const opties = q.opties ? `<div class="opties">${q.opties.map((o, i) =>
    `<div class="optie ${o === q.antwoord ? "juist" : ""}"><span class="letter">${letters[i]}</span>${esc(o)}</div>`).join("")}</div>` : "";

  el.innerHTML = `
    <div class="vraag ${q.type === "vraag" || opdracht ? "zonder-media" : ""} ${onthuld ? "onthuld" : ""} ${opdracht ? "is-opdracht" : ""}">
      ${mediaHtml(q)}
      <div class="vraag-kant">
        <div class="vraag-kop">
          <div class="vraag-nr">${opdracht ? `<span class="opdracht-label">Opdracht</span>` : `Vraag ${d.v + 1} van ${QUIZ.rondes[d.r].vragen.length}`}</div>
          <div class="kop-rechts">
            <div class="slokmeter" title="Slokken voor deze vraag">
              ${slokjes(slok)}<span>${slok} slokken</span>
            </div>
            ${q.type === "pixel" ? "" : `<button class="timer" id="timer" title="Start timer (T)">
              <svg viewBox="0 0 80 80"><circle class="baan" cx="40" cy="40" r="34"/><circle class="rest" cx="40" cy="40" r="34" stroke-dasharray="213.6" stroke-dashoffset="0"/></svg>
              <span class="tijd">${TIMER_SEC}</span>
            </button>`}
          </div>
        </div>
        <h2>${esc(q.vraag)}</h2>
        ${opties}
        ${opdracht ? `<p class="uitleg">${esc(q.uitleg)}</p>` : onthuld ? `<div class="antwoord-blok"><small>Antwoord</small>${esc(q.antwoord)}${q.droog ? `<span class="droog">${esc(q.droog)}</span>` : ""}</div>` : ""}
        ${onthuld ? uitslagHtml(sleutel, slok) : `
          <div class="vraag-acties">
            <button class="grote-knop" id="onthul">Toon antwoord</button>
            ${q.type === "pixel" ? `<span class="hint">Spatie = start / pauze</span>` : ""}
          </div>`}
      </div>
    </div>`;

  if (!onthuld) $("#onthul").onclick = onthul;
  else koppelUitslag(el, sleutel);
  if ($("#timer")) $("#timer").onclick = startTimer;
  if (q.type === "pixel" && q.src) startPixel(q, onthuld);
}

function slokjes(n) {
  return `<span class="glaasjes">${Array.from({ length: n }, () => `<i></i>`).join("")}</span>`;
}

// ---------- uitslag: wie was 1e, 2e, 3e ----------
function uitslagHtml(sleutel, slok) {
  const top = staat.uitslag[sleutel] || [];
  if (!staat.spelers.length) return `<p class="leeg-tekst">Voeg spelers toe op het startscherm om de snelste drie aan te klikken.</p>`;
  const chips = staat.spelers.map((s) => {
    const plek = top.indexOf(s.id);
    return `<button class="chip ${plek >= 0 ? "plek" + (plek + 1) : ""}" data-id="${s.id}">
      ${plek >= 0 ? `<b>${plek + 1}</b>` : `<span class="stip" style="background:${s.kleur}"></span>`}${esc(s.naam)}</button>`;
  }).join("");

  const wijs = vraagVan(dias[staat.dia]).wijs;
  const rest = staat.spelers.filter((s) => !top.includes(s.id));
  const eerste = top[0] ? speler(top[0]) : null;
  const resultaat = !top.length ? "" : wijs ? `
    <div class="slok-uitslag">
      <div>${top.map((id) => esc(speler(id)?.naam)).join(", ")} ${top.length === 1 ? "drinkt" : "drinken"} <b>${slok} slokken</b></div>
    </div>` : `
    <div class="slok-uitslag">
      <div><b>${esc(eerste?.naam)}</b> deelt ${slok} slokken uit</div>
      <div>${rest.length ? `${rest.map((s) => esc(s.naam)).join(", ")} ${rest.length === 1 ? "drinkt" : "drinken"} <b>${slok} slokken</b>` : "Niemand hoeft te drinken"}</div>
    </div>`;

  return `
    <div class="uitslag">
      <div class="uitslag-kop">
        <span>${wijs ? "Wie kreeg de meeste vingers? Gelijkspel: klik ze allebei aan." : vraagVan(dias[staat.dia]).type === "opdracht" ? "Wie won? Klik de top 3 op volgorde aan." : "Wie riep het eerst? Klik ze op volgorde aan."}</span>
        ${top.length ? `<button class="knopje" id="wis-uitslag">Opnieuw</button>` : ""}
      </div>
      <div class="chips">${chips}</div>
      ${resultaat}
    </div>`;
}

function koppelUitslag(el, sleutel) {
  el.querySelectorAll(".chip").forEach((c) => {
    c.onclick = () => {
      const top = staat.uitslag[sleutel] || [];
      const i = top.indexOf(c.dataset.id);
      if (i >= 0) top.splice(i, 1);
      else if (top.length < 3) top.push(c.dataset.id);
      staat.uitslag[sleutel] = top;
      if (!top.length) delete staat.uitslag[sleutel];
      herteken();
    };
  });
  const wis = el.querySelector("#wis-uitslag");
  if (wis) wis.onclick = () => { delete staat.uitslag[sleutel]; herteken(); };
}

// Alleen het uitslag-deel opnieuw tekenen (zodat foto/filmpje blijft staan)
function herteken() {
  const d = dias[staat.dia];
  const sleutel = `${d.r}-${d.v}`;
  const oud = $(".uitslag");
  const tmp = document.createElement("div");
  tmp.innerHTML = uitslagHtml(sleutel, slokkenVoor(d));
  oud.replaceWith(tmp.firstElementChild);
  koppelUitslag($(".vraag"), sleutel);
  tekenPaneel();
  bewaar();
}

function onthul() {
  const d = dias[staat.dia];
  if (d.soort !== "vraag") return;
  const k = `${d.r}-${d.v}`;
  staat.onthuld[k] = !staat.onthuld[k];
  toon();
}

// ---------- pixel-onthulling ----------
function startPixel(q, scherp) {
  const box = $("#pixel");
  const canvas = box.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const klein = document.createElement("canvas");
  const kctx = klein.getContext("2d");
  const img = new Image();
  const duur = (q.duur || PIXEL_DUUR) * 1000;

  pixel = { verstreken: scherp ? duur : 0, loopt: false, vorige: 0, raf: 0, klaar: scherp };

  function maat() {
    const r = box.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = r.width * dpr; canvas.height = r.height * dpr;
    teken();
  }

  function teken() {
    if (!img.complete || !img.naturalWidth) return;
    const p = Math.min(1, pixel.verstreken / duur);
    const cw = canvas.width, ch = canvas.height;
    const schaal = Math.min(cw / img.naturalWidth, ch / img.naturalHeight);
    const dw = img.naturalWidth * schaal, dh = img.naturalHeight * schaal;
    const dx = (cw - dw) / 2, dy = (ch - dh) / 2;
    ctx.clearRect(0, 0, cw, ch);
    // blokgrootte zakt exponentieel: lang grof, op het eind snel scherp
    const dpr = window.devicePixelRatio || 1;
    const blok = Math.max(1, Math.pow(PIXEL_MAX_BLOK * dpr, 1 - p));
    if (blok <= 1.05) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      const w = Math.max(1, Math.ceil(dw / blok)), h = Math.max(1, Math.ceil(dh / blok));
      klein.width = w; klein.height = h;
      kctx.imageSmoothingEnabled = true;
      kctx.drawImage(img, 0, 0, w, h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(klein, 0, 0, w, h, dx, dy, dw, dh);
    }
    $("#pixel-vul").style.width = p * 100 + "%";
    const knop = $("#pixel-knop");
    knop.className = "pixel-knop " + (pixel.klaar ? "weg" : pixel.loopt ? "pauze" : "speel");
    knop.innerHTML = pixel.loopt ? "" : (pixel.verstreken === 0 ? "Start" : "Verder");
  }

  function stap(t) {
    if (!pixel || !pixel.loopt) return;
    pixel.verstreken += t - pixel.vorige;
    pixel.vorige = t;
    if (pixel.verstreken >= duur) { pixel.verstreken = duur; pixel.loopt = false; pixel.klaar = true; }
    teken();
    if (pixel.loopt) pixel.raf = requestAnimationFrame(stap);
  }

  pixel.wissel = () => {
    if (pixel.klaar) return;
    pixel.loopt = !pixel.loopt;
    if (pixel.loopt) { pixel.vorige = performance.now(); pixel.raf = requestAnimationFrame(stap); }
    teken();
  };
  pixel.opruimen = () => { cancelAnimationFrame(pixel.raf); window.removeEventListener("resize", maat); };

  $("#pixel-knop").onclick = pixel.wissel;
  canvas.onclick = pixel.wissel;
  window.addEventListener("resize", maat);
  img.onload = maat;
  img.src = q.src;
  maat();
}
function stopPixel() { if (pixel) { pixel.opruimen(); pixel = null; } }

// ---------- scorebord ----------
function scoreRijen(metBalk) {
  const lijst = gesorteerd();
  const max = Math.max(1, ...lijst.map((t) => t.punten));
  return lijst.map((t, i) => `
    <div class="score-rij">
      <span class="plek">${i + 1}</span>
      <span class="naam">${esc(t.naam)}<small>${t.slokken} slokken gedronken</small></span>
      ${metBalk ? `<div class="baan"><div class="vul" style="width:${(t.punten / max) * 100}%;background:${t.kleur}"></div></div>` : ""}
      <span class="punten">${t.punten}</span>
      <span class="plusmin"><button data-id="${t.id}" data-d="-1">&minus;</button><button data-id="${t.id}" data-d="1">+</button></span>
    </div>`).join("") || `<p class="leeg-tekst">Nog geen spelers. Voeg ze toe op het startscherm.</p>`;
}

function koppelPlusMin(root) {
  root.querySelectorAll(".plusmin button").forEach((b) => {
    b.onclick = () => {
      const s = speler(b.dataset.id);
      if (!s) return;
      s.correctie = (s.correctie || 0) + Number(b.dataset.d);
      bewaar();
      if (dias[staat.dia].soort === "scores") toon(); else tekenPaneel();
    };
  });
}

function scoreDia(el, r) {
  el.innerHTML = `
    <div class="scorebord">
      <div class="vraag-nr" style="margin-bottom:8px">Na ronde ${r + 1}</div>
      <h2>Tussenstand</h2>
      <div>${scoreRijen(true)}</div>
    </div>`;
  koppelPlusMin(el);
}

function eindDia(el) {
  const lijst = gesorteerd();
  const winnaar = lijst[0];
  const zuiper = [...lijst].sort((a, b) => b.slokken - a.slokken)[0];
  el.innerHTML = `
    <div class="einde">
      <div class="label">De winnaar van ${esc(QUIZ.jaar)}</div>
      <h2>${winnaar ? esc(winnaar.naam) : "Iedereen"}</h2>
      <p>${winnaar ? `${winnaar.punten} punten` : "Vrolijk kerstfeest. Proost."}</p>
      ${zuiper && zuiper.slokken ? `<div class="zuiper"><small>Grootste zuiper</small><b>${esc(zuiper.naam)}</b> met ${zuiper.slokken} slokken</div>` : ""}
    </div>`;
}

// ---------- scorepaneel ----------
function tekenPaneel() {
  const lijst = $("#scorelijst");
  lijst.innerHTML = scoreRijen(false);
  koppelPlusMin(lijst);
}
function wisselPaneel(open) {
  const p = $("#scorepaneel");
  const nu = open ?? !p.classList.contains("open");
  p.classList.toggle("open", nu);
  p.setAttribute("aria-hidden", String(!nu));
  if (nu) tekenPaneel();
}

// ---------- timer ----------
function startTimer() {
  const knop = $("#timer");
  if (!knop) return;
  stopTimer();
  let rest = TIMER_SEC;
  const ring = knop.querySelector(".rest");
  const tijd = knop.querySelector(".tijd");
  const tik = () => {
    tijd.textContent = rest;
    ring.style.strokeDashoffset = 213.6 * (1 - rest / TIMER_SEC);
    knop.classList.toggle("bijna", rest <= 5);
    if (rest <= 0) { stopTimer(); return; }
    rest--;
  };
  tik();
  timer = setInterval(tik, 1000);
}
function stopTimer() { clearInterval(timer); timer = null; }

// ---------- navigatie ----------
// Shift+pijl: naar de intro van de volgende/vorige ronde (of het einde)
function springRonde(richting) {
  const intros = dias.map((d, i) => (d.soort === "ronde" || d.soort === "einde" || d.soort === "start") ? i : -1).filter((i) => i >= 0);
  const doel = richting > 0 ? intros.find((i) => i > staat.dia) : intros.reverse().find((i) => i < staat.dia);
  if (doel !== undefined) { staat.dia = doel; toon(); }
}
function volgende() { if (staat.dia < dias.length - 1) { staat.dia++; toon(); } }
function vorige() { if (staat.dia > 0) { staat.dia--; toon(); } }

$("#volgende").onclick = volgende;
$("#vorige").onclick = vorige;
$("#knop-scores").onclick = () => wisselPaneel();
$("#sluit-scores").onclick = () => wisselPaneel(false);
$("#knop-full").onclick = volledig;

function volledig() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea")) return;
  const k = e.key.toLowerCase();
  if (k === " ") {
    e.preventDefault();
    if (pixel) pixel.wissel();
    else { const v = $("video"); if (v) (v.paused ? v.play() : v.pause()); else volgende(); }
  }
  else if (k === "arrowright" && e.shiftKey) springRonde(1);
  else if (k === "arrowleft" && e.shiftKey) springRonde(-1);
  else if (k === "arrowright" || k === "pagedown") volgende();
  else if (k === "arrowleft" || k === "pageup") vorige();
  else if (k === "r") onthul();
  else if (k === "t") startTimer();
  else if (k === "s") wisselPaneel();
  else if (k === "f") volledig();
  else if (k === "escape") wisselPaneel(false);
});

// ---------- sneeuw ----------
(function sneeuw() {
  const box = $("#sneeuw");
  for (let i = 0; i < 45; i++) {
    const v = document.createElement("span");
    v.className = "vlok";
    const s = 2 + Math.random() * 4;
    v.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;opacity:${0.2 + Math.random() * 0.5};animation-duration:${10 + Math.random() * 14}s;animation-delay:-${Math.random() * 20}s;--drift:${(Math.random() - 0.5) * 80}px`;
    box.appendChild(v);
  }
})();

toon();
