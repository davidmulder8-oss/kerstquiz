// ============================================================
//  Codescherm. Ontsleutelt de quiz en de media met de code,
//  en start daarna de quiz (app.js).
// ============================================================
(function () {
  const form = document.getElementById("slot-form");
  const invoer = document.getElementById("slot-code");
  const knop = document.getElementById("slot-knop");
  const melding = document.getElementById("slot-melding");
  const BEWAAR = "kerstquiz-code";

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const zeg = (tekst, fout) => { melding.textContent = tekst; melding.classList.toggle("fout", !!fout); };

  async function sleutelVoor(code) {
    const meta = await (await fetch("data/sleutel.json", { cache: "no-store" })).json();
    const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64(meta.salt), iterations: meta.iter, hash: "SHA-256" },
      basis, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  }

  async function ontsleutel(sleutel, url) {
    const buf = new Uint8Array(await (await fetch("data/" + url)).arrayBuffer());
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, sleutel, buf.slice(12));
  }

  async function open(code) {
    knop.disabled = true;
    zeg("Code checken…");
    let sleutel, quiz;
    try {
      sleutel = await sleutelVoor(code);
      quiz = JSON.parse(new TextDecoder().decode(await ontsleutel(sleutel, "quiz.bin")));
    } catch {
      sessionStorage.removeItem(BEWAAR);
      knop.disabled = false;
      zeg("Foute code.", true);
      form.classList.remove("slot-schud"); void form.offsetWidth; form.classList.add("slot-schud");
      invoer.select();
      return;
    }
    sessionStorage.setItem(BEWAAR, code);

    // Alle media vooraf ophalen, zodat er tijdens de quiz niets hapert
    const urls = {};
    let klaar = 0;
    zeg(`Foto's en filmpjes laden… 0 / ${quiz.media.length}`);
    await Promise.all(quiz.media.map(async (m) => {
      const data = await ontsleutel(sleutel, m.bestand);
      urls[m.bestand] = URL.createObjectURL(new Blob([data], { type: m.type }));
      zeg(`Foto's en filmpjes laden… ${++klaar} / ${quiz.media.length}`);
    }));
    quiz.rondes.forEach((r) => r.vragen.forEach((v) => { if (v.src) v.src = urls[v.src]; }));

    window.QUIZ = quiz;
    const s = document.createElement("script");
    s.src = "app.js";
    s.onload = () => document.getElementById("slot").classList.add("weg");
    document.body.appendChild(s);
  }

  form.onsubmit = (e) => { e.preventDefault(); if (invoer.value.trim()) open(invoer.value.trim()); };
  const onthouden = sessionStorage.getItem(BEWAAR);
  if (onthouden) open(onthouden); else invoer.focus();
})();
