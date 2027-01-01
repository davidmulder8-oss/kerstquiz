// ============================================================
//  Versleutelt quiz.js en alle gebruikte media naar data/.
//  Gebruik:  node bouw.js <code>
//  Alleen data/ gaat online. quiz.js en media/ blijven lokaal.
// ============================================================
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const code = process.argv[2];
if (!code) { console.error("Gebruik: node bouw.js <code>"); process.exit(1); }

const ITER = 600000;
const salt = crypto.randomBytes(16);
const sleutel = crypto.pbkdf2Sync(code, salt, ITER, 32, "sha256");

function versleutel(buf) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", sleutel, iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([iv, ct, c.getAuthTag()]);
}

const bron = fs.readFileSync(path.join(__dirname, "quiz.js"), "utf8");
const QUIZ = new Function(bron + ";return QUIZ;")();

const uit = path.join(__dirname, "data");
fs.rmSync(uit, { recursive: true, force: true });
fs.mkdirSync(path.join(uit, "m"), { recursive: true });

const gezien = new Map();
const media = [];
for (const ronde of QUIZ.rondes) {
  for (const v of ronde.vragen) {
    if (!v.src) continue;
    if (!gezien.has(v.src)) {
      const naam = `m/${String(gezien.size + 1).padStart(2, "0")}.bin`;
      const type = v.src.endsWith(".mp4") ? "video/mp4" : "image/jpeg";
      fs.writeFileSync(path.join(uit, naam), versleutel(fs.readFileSync(path.join(__dirname, v.src))));
      gezien.set(v.src, naam);
      media.push({ bestand: naam, type });
    }
    v.src = gezien.get(v.src);
  }
}

QUIZ.media = media;
fs.writeFileSync(path.join(uit, "quiz.bin"), versleutel(Buffer.from(JSON.stringify(QUIZ), "utf8")));
fs.writeFileSync(path.join(uit, "sleutel.json"), JSON.stringify({ salt: salt.toString("base64"), iter: ITER }));
console.log(`Klaar: quiz + ${media.length} mediabestanden versleuteld in data/`);
