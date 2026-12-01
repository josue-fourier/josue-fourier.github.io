// Comprueba que la traducción a JavaScript de la demo de firmas basadas en hash produce
// exactamente los mismos bytes que el código Python del proyecto TEL252.
// Vectores: python scripts/firmas_hash_vectores.py RUTA/Proyecto/codigo
// Uso: node scripts/test_firmas_hash.js
"use strict";
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const S = require("../djangoPortfolio/static/portfolio/demos/firmas-hash/hashsig.js");
const v = require("./firmas_hash_vectores.json");

let contador = 0; // misma regla de azar fijo que firmas_hash_vectores.py
S.setRandom((n) => {
  contador += 1;
  assert.equal(n, 32);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(contador);
  return new Uint8Array(crypto.createHash("sha256").update(Buffer.concat([Buffer.from("tel252-vector"), c])).digest());
});
const hx = (b) => S.hex(S.H(b));
const MSG = S.utf8("Contrato digital TEL252");
const ALT = S.concat(MSG, S.utf8("!"));

for (const [m, esperado] of Object.entries(v.sha256)) assert.equal(S.hex(S.H(S.utf8(m))), esperado, `sha256(${m.length})`);

const lam = new S.Lamport();
let [sk, pk] = lam.keygen();
let sig = lam.sign(sk, MSG);
assert.deepEqual({ sk: hx(sk), pk: hx(pk), sig: hx(sig), ok: lam.verify(pk, MSG, sig), alterado: lam.verify(pk, ALT, sig) }, v.lamport);

for (const w of [4, 16, 256]) {
  const wots = new S.WOTS(w);
  const [skw, pkw] = wots.keygen();
  const sigw = wots.sign(skw, MSG);
  assert.deepEqual({
    l1: wots.l1, l2: wots.l2, l: wots.l, digitos: wots._getDigits(S.H(MSG)), pk: S.hex(pkw), sig: hx(sigw),
    ok: wots.verify(pkw, MSG, sigw), alterado: wots.verify(pkw, ALT, sigw),
  }, v.wots[w], `WOTS w=${w}`);
}

const arbol = new S.MerkleTree(4, 16);
const msgs = Array.from({ length: 16 }, (_, i) => S.utf8(`Transacción #${i + 1}`));
const firmas = msgs.map((m) => arbol.sign(m));
let error17 = null;
try { arbol.sign(S.utf8("Transaccion #17")); } catch (e) { error17 = e.message; }
assert.deepEqual({
  root: S.hex(arbol.root), firmas: firmas.map(hx), ok: firmas.every((f, i) => S.MerkleTree.verify(arbol.root, msgs[i], f)),
  alterado: S.MerkleTree.verify(arbol.root, S.utf8("otro"), firmas[0]), error17,
}, v.merkle);

[sk, pk] = lam.keygen();
const pares = Array.from({ length: 6 }, (_, i) => S.utf8(`Pago autorizado #${i + 1}`)).map((m) => [m, lam.sign(sk, m)]);
const r = S.ataqueReutilizacionLamport(pk, pares);
assert.deepEqual({
  mensaje_falso: new TextDecoder().decode(r.mensaje_falso), firma_falsa: hx(r.firma_falsa),
  acepta: lam.verify(pk, r.mensaje_falso, r.firma_falsa), k: r.k, bits_fijos: r.bits_fijos,
  bits_fijos_esperados: r.bits_fijos_esperados, intentos: r.intentos, intentos_esperados_dado_fijos: r.intentos_esperados_dado_fijos,
  intentos_esperados_teoricos: r.intentos_esperados_teoricos, secretos_revelados: r.secretos_revelados,
  historial_bits_fijos: r.historial_bits_fijos,
}, v.ataque);
assert.equal(contador, v.llamadas_azar);

console.log(`OK: JavaScript = Python (SHA-256, Lamport, WOTS w=4/16/256, Merkle 16+1 y ataque «${v.ataque.mensaje_falso}»)`);
