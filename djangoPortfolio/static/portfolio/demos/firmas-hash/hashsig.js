/*
 * Firmas basadas en hash (Lamport, WOTS y árbol de Merkle) con SHA-256.
 *
 * Traducción a JavaScript, línea por línea, de lamport.py y merkle_wots.py del proyecto
 * TEL252 del equipo Hashquantum (grupo 12, UTFSM):
 * https://github.com/josue-fourier/Tareas-TEL252-Crypto-2026-2/tree/main/Proyecto/codigo
 * scripts/test_firmas_hash.js comprueba que produce los mismos bytes que el Python.
 *
 * Funciona en el navegador (window.HashSig) y en Node (module.exports).
 */
(function (root) {
  "use strict";

  // ---------------- SHA-256 (FIPS 180-4) ----------------
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const W = new Uint32Array(64);

  function H(data) {
    const len = data.length;
    const total = ((len + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(total);
    buf.set(data);
    buf[len] = 0x80;
    const bits = len * 8;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, Math.floor(bits / 0x100000000));
    dv.setUint32(total - 4, bits >>> 0);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    for (let off = 0; off < total; off += 64) {
      for (let t = 0; t < 16; t++) W[t] = dv.getUint32(off + 4 * t);
      for (let t = 16; t < 64; t++) {
        const a = W[t - 15], b = W[t - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[t] + W[t]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    const out = new Uint8Array(32);
    const ov = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((v, i) => ov.setUint32(4 * i, v >>> 0));
    return out;
  }

  // ---------------- Utilidades de bytes ----------------
  const utf8 = (s) => new TextEncoder().encode(s);
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  function concat(...arrs) {
    const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
    let o = 0;
    for (const a of arrs) { out.set(a, o); o += a.length; }
    return out;
  }
  function equal(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // os.urandom(n); se puede reemplazar solo para las pruebas con vectores fijos.
  let urandom = (n) => {
    const b = new Uint8Array(n);
    (root.crypto || globalThis.crypto).getRandomValues(b);
    return b;
  };
  const setRandom = (fn) => { urandom = fn; };

  function chain(X, steps) {
    let out = X;
    for (let i = 0; i < steps; i++) out = H(out);
    return out;
  }

  // ---------------- lamport.py ----------------
  class Lamport {
    static NUM_BITS = 256;
    static HASH_BYTES = 32;
    static SK_SIZE = 2 * 256 * 32;
    static PK_SIZE = 2 * 256 * 32;
    static SIG_SIZE = 256 * 32;

    // Los 256 bits del resumen en orden big-endian.
    static hashToBits(msgHash) {
      const bits = new Array(256);
      for (let i = 0; i < 256; i++) bits[i] = (msgHash[i >> 3] >> (7 - (i & 7))) & 1;
      return bits;
    }

    keygen() {
      const sk = new Uint8Array(Lamport.SK_SIZE);
      const pk = new Uint8Array(Lamport.PK_SIZE);
      const blocks = [];
      for (let i = 0; i < 2 * Lamport.NUM_BITS; i++) blocks.push(urandom(32));
      blocks.forEach((s, i) => { sk.set(s, i * 32); pk.set(H(s), i * 32); });
      return [sk, pk];
    }

    sign(sk, msg) {
      if (sk.length !== Lamport.SK_SIZE) throw new Error("Tamaño de clave privada inválido.");
      const bits = Lamport.hashToBits(H(msg));
      const sig = new Uint8Array(Lamport.SIG_SIZE);
      for (let i = 0; i < 256; i++) {
        const o = (2 * i + bits[i]) * 32;
        sig.set(sk.subarray(o, o + 32), i * 32);
      }
      return sig;
    }

    verify(pk, msg, sig) {
      if (pk.length !== Lamport.PK_SIZE || sig.length !== Lamport.SIG_SIZE) return false;
      const bits = Lamport.hashToBits(H(msg));
      for (let i = 0; i < 256; i++) {
        const o = (2 * i + bits[i]) * 32;
        if (!equal(H(sig.subarray(i * 32, (i + 1) * 32)), pk.subarray(o, o + 32))) return false;
      }
      return true;
    }
  }

  // Falsifica una firma Lamport a partir de k firmas hechas con la misma clave.
  function ataqueReutilizacionLamport(pk, firmasObservadas, prefijo = "Transferir $1000 a Mallory #", maxIntentos = 1000000) {
    if (!firmasObservadas.length) throw new Error("Se requiere al menos una firma observada para el ataque.");
    if (pk.length !== Lamport.PK_SIZE) throw new Error("Clave pública Lamport inválida.");
    const esquema = new Lamport();
    const secretos = Array.from({ length: 256 }, () => [null, null]);
    const legitimos = new Set(firmasObservadas.map(([m]) => hex(m)));
    const historialBitsFijos = [];

    for (const [msg, sig] of firmasObservadas) {
      if (!esquema.verify(pk, msg, sig)) throw new Error("Una de las firmas observadas no es válida bajo pk.");
      const bits = Lamport.hashToBits(H(msg));
      bits.forEach((b, i) => { secretos[i][b] = sig.slice(i * 32, (i + 1) * 32); });
      historialBitsFijos.push(secretos.filter((p) => p[0] === null || p[1] === null).length);
    }

    // Posiciones donde el atacante conoce un solo secreto: el bit del resumen debe coincidir.
    const fijos = [];
    secretos.forEach(([s0, s1], i) => {
      if (s0 === null || s1 === null) fijos.push([i >> 3, 1 << (7 - (i & 7)), s1 !== null]);
    });
    const k = firmasObservadas.length;
    const bitsFijosEsperados = 256 / 2 ** (k - 1);

    for (let intentos = 1; intentos <= maxIntentos; intentos++) {
      const candidato = utf8(prefijo + intentos);
      if (legitimos.has(hex(candidato))) continue;
      const resumen = H(candidato);
      if (fijos.every(([byte, mask, uno]) => ((resumen[byte] & mask) !== 0) === uno)) {
        const bits = Lamport.hashToBits(resumen);
        return {
          k,
          mensaje_falso: candidato,
          firma_falsa: concat(...bits.map((b, i) => secretos[i][b])),
          bits_fijos: fijos.length,
          bits_fijos_esperados: bitsFijosEsperados,
          intentos,
          intentos_esperados_dado_fijos: 2 ** fijos.length,
          intentos_esperados_teoricos: 2 ** Math.round(bitsFijosEsperados),
          secretos_revelados: secretos.reduce((n, [a, b]) => n + (a !== null) + (b !== null), 0),
          historial_bits_fijos: historialBitsFijos,
        };
      }
    }
    throw new Error(`No se encontró mensaje falsificable tras ${maxIntentos} intentos (${fijos.length} bits fijos).`);
  }

  // ---------------- merkle_wots.py ----------------
  class WOTS {
    constructor(w = 16) {
      this.w = w;
      this.log_w = Math.trunc(Math.log2(w));
      this.l1 = Math.ceil(256 / this.log_w);
      this.max_c = this.l1 * (w - 1);
      this.l2 = Math.floor(Math.log2(this.max_c) / this.log_w) + 1;
      this.l = this.l1 + this.l2;
    }

    // Dígitos base w, big-endian (BigInt para replicar exactamente int.from_bytes).
    _intToDigits(val, numDigits) {
      const digits = [];
      const mask = BigInt(this.w - 1), shift = BigInt(this.log_w);
      for (let i = 0; i < numDigits; i++) { digits.push(Number(val & mask)); val >>= shift; }
      return digits.reverse();
    }

    _getDigits(msgHash) {
      const dMsg = this._intToDigits(BigInt("0x" + hex(msgHash)), this.l1);
      const checksum = dMsg.reduce((s, d) => s + (this.w - 1 - d), 0);
      return dMsg.concat(this._intToDigits(BigInt(checksum), this.l2));
    }

    keygen() {
      const sk = [];
      for (let i = 0; i < this.l; i++) sk.push(urandom(32));
      const pk = H(concat(...sk.map((s) => chain(s, this.w - 1))));
      return [sk, pk];
    }

    sign(sk, msg) {
      const digits = this._getDigits(H(msg));
      return concat(...sk.map((s, i) => chain(s, digits[i])));
    }

    verify(pk, msg, sig) {
      if (sig.length !== this.l * 32) return false;
      const digits = this._getDigits(H(msg));
      const ends = digits.map((d, i) => chain(sig.subarray(i * 32, (i + 1) * 32), this.w - 1 - d));
      return equal(H(concat(...ends)), pk);
    }
  }

  class MerkleTree {
    constructor(h = 4, w = 16) {
      this.h = h;
      this.num_leaves = 1 << h;
      this.w = w;
      this.wots = new WOTS(w);
      this.next_index = 0;
      this.sk_list = [];
      this.pk_list = [];
      this.leaves = [];
      for (let i = 0; i < this.num_leaves; i++) {
        const [sk, pk] = this.wots.keygen();
        this.sk_list.push(sk);
        this.pk_list.push(pk);
        this.leaves.push(H(pk)); // La hoja es el hash de la clave pública
      }
      this.tree = [this.leaves];
      for (let level = 1; level <= h; level++) {
        const prev = this.tree[level - 1], cur = [];
        for (let i = 0; i < prev.length; i += 2) cur.push(H(concat(prev[i], prev[i + 1])));
        this.tree.push(cur);
      }
      this.root = this.tree[h][0];
    }

    getAuthPaths(idx) {
      const path = [];
      for (let level = 0; level < this.h; level++) { path.push(this.tree[level][idx ^ 1]); idx >>= 1; }
      return path;
    }

    // Firma: [4 B idx] + [firma WOTS] + [32 B pk WOTS] + [h·32 B camino de autenticación]
    sign(msg) {
      if (this.next_index >= this.num_leaves) throw new Error("¡ERROR! Claves Merkle agotadas.");
      const idx = this.next_index++;
      const header = new Uint8Array(4);
      new DataView(header.buffer).setUint32(0, idx);
      const wotsSig = this.wots.sign(this.sk_list[idx], msg);
      return concat(header, wotsSig, this.pk_list[idx], ...this.getAuthPaths(idx));
    }

    static verify(root, msg, sig, h = 4, w = 16) {
      const wots = new WOTS(w);
      if (sig.length !== 4 + wots.l * 32 + 32 + h * 32) return false;
      const idx = new DataView(sig.buffer, sig.byteOffset, 4).getUint32(0);
      if (idx >= 1 << h) return false;
      let off = 4;
      const wotsSig = sig.subarray(off, off + wots.l * 32); off += wots.l * 32;
      const wotsPk = sig.subarray(off, off + 32); off += 32;
      if (!wots.verify(wotsPk, msg, wotsSig)) return false;
      let node = H(wotsPk), cur = idx;
      for (let level = 0; level < h; level++) {
        const sib = sig.subarray(off + level * 32, off + (level + 1) * 32);
        node = (cur & 1) === 0 ? H(concat(node, sib)) : H(concat(sib, node));
        cur >>= 1;
      }
      return equal(node, root);
    }
  }

  const HashSig = { H, chain, utf8, hex, concat, equal, setRandom, Lamport, WOTS, MerkleTree, ataqueReutilizacionLamport };
  if (typeof module !== "undefined" && module.exports) module.exports = HashSig;
  else root.HashSig = HashSig;
})(typeof self !== "undefined" ? self : this);
