/*
 * Estado de la demo en el navegador: traducción de DemoSession (demo_web.py, de Bastián Reyes).
 * Responde las mismas rutas /api/... con los mismos datos, pero cada visitante tiene su sesión
 * y nada se calcula en el servidor.
 */
(function (root) {
  "use strict";
  const { H, hex, utf8, Lamport, WOTS, MerkleTree, ataqueReutilizacionLamport } = root.HashSig;
  const ms = (t0) => Math.round((performance.now() - t0) * 100) / 100;
  const sp = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  function pruebas(valida, alterado, otra) {
    return { valida, alterado_rechazado: alterado, otra_clave_rechazada: otra };
  }

  class DemoSession {
    constructor() {
      this.lamport = new Lamport();
      this._resetLamport();
      this._resetMerkle();
    }

    // ---------------- Parte 1: validación ----------------
    parte1(mensaje = "Contrato digital TEL252") {
      const msg = utf8(mensaje);
      const altStr = `${mensaje} (alterado)`;
      const alt = utf8(altStr);
      const esquemas = [];

      let t0 = performance.now();
      const [sk, pk] = this.lamport.keygen();
      const [skOtra] = this.lamport.keygen();
      const sig = this.lamport.sign(sk, msg);
      const sigOtra = this.lamport.sign(skOtra, msg);
      esquemas.push({
        id: "lamport", nombre: "Lamport SHA-256", etiqueta: "One-Time (base 2)",
        pk_size: pk.length, pk_extra: "512 hashes de 32 B", sk_size: sk.length, sig_size: sig.length,
        detalle: "256 secretos revelados (1 por bit)", pk_preview: hex(pk).slice(0, 24), sig_preview: hex(sig).slice(0, 24),
        pruebas: pruebas(this.lamport.verify(pk, msg, sig), !this.lamport.verify(pk, alt, sig), !this.lamport.verify(pk, msg, sigOtra)),
        tiempo_ms: ms(t0),
      });

      for (const w of [4, 16, 256]) {
        const wots = new WOTS(w);
        t0 = performance.now();
        const [skw, pkw] = wots.keygen();
        const [skwOtra] = wots.keygen();
        const sigw = wots.sign(skw, msg);
        const sigwOtra = wots.sign(skwOtra, msg);
        esquemas.push({
          id: `wots_${w}`, nombre: `WOTS (w = ${w})`, etiqueta: w === 16 ? "Equilibrio" : `Base ${w}`,
          destacado: w === 16, w, l1: wots.l1, l2: wots.l2, l: wots.l,
          pk_size: pkw.length, pk_extra: `Comprimida (${sp(wots.l * 32)} B sin comprimir)`, sk_size: wots.l * 32,
          sig_size: sigw.length, detalle: `l = ${wots.l1} + ${wots.l2} = ${wots.l} cadenas (máx. ${w - 1} pasos)`,
          pk_preview: hex(pkw).slice(0, 24), sig_preview: hex(sigw).slice(0, 24),
          pruebas: pruebas(wots.verify(pkw, msg, sigw), !wots.verify(pkw, alt, sigw), !wots.verify(pkw, msg, sigwOtra)),
          tiempo_ms: ms(t0),
        });
      }

      t0 = performance.now();
      const arbol = new MerkleTree(4, 16);
      const otro = new MerkleTree(4, 16);
      const sigm = arbol.sign(msg);
      const sigmOtro = otro.sign(msg);
      esquemas.push({
        id: "merkle", nombre: "Árbol de Merkle (h = 4, w = 16)", etiqueta: "Multi-firma con estado (16 hojas)",
        destacado: true, pk_size: arbol.root.length, pk_extra: "Raíz única global (32 B)", sk_size: 16 * arbol.wots.l * 32,
        sig_size: sigm.length, detalle: "4 B idx + 2 144 B WOTS + 32 B PK + 128 B AuthPath",
        pk_preview: hex(arbol.root).slice(0, 24), sig_preview: hex(sigm).slice(0, 24),
        pruebas: pruebas(MerkleTree.verify(arbol.root, msg, sigm), !MerkleTree.verify(arbol.root, alt, sigm), !MerkleTree.verify(arbol.root, msg, sigmOtro)),
        tiempo_ms: ms(t0),
      });

      return { mensaje, mensaje_alterado: altStr, hash_original: hex(H(msg)), hash_alterado: hex(H(alt)), esquemas };
    }

    // ---------------- Parte 2: ataque a Lamport ----------------
    _resetLamport() {
      [this.l_sk, this.l_pk] = this.lamport.keygen();
      this.l_pares = [];
      this.l_secretos = Array.from({ length: 256 }, () => [false, false]);
      this.l_historial = [];
      this.l_nuevos = [];
      this.l_ataque = null;
    }

    lamportReset() { this._resetLamport(); return this.lamportState(); }

    lamportIntercept() {
      if (this.l_pares.length >= 6) return this.lamportState();
      const k = this.l_pares.length + 1;
      const msgStr = `Pago autorizado #${k}`;
      const msg = utf8(msgStr);
      const sig = this.lamport.sign(this.l_sk, msg);
      const nuevos = [];
      Lamport.hashToBits(H(msg)).forEach((b, i) => {
        const s = this.l_secretos[i];
        const yaAmbos = s[0] && s[1];
        s[b] = true;
        if (!yaAmbos && s[0] && s[1]) nuevos.push(i);
      });
      this.l_pares.push([msg, sig]);
      this.l_nuevos = nuevos;
      this.l_historial.push({
        k, mensaje: msgStr, hash_hex: hex(H(msg)),
        bits_fijos_esperados: Math.round((256 / 2 ** (k - 1)) * 10) / 10,
        bits_fijos_observados: this.l_secretos.filter(([a, b]) => !(a && b)).length,
        secretos_revelados: this.l_secretos.reduce((n, [a, b]) => n + a + b, 0),
        nuevos_comprometidos: nuevos.length,
      });
      this.l_ataque = null;
      return this.lamportState();
    }

    // completar = false (laboratorio): Mallory falsifica con las firmas que ya tiene.
    lamportForge(completar = true) {
      while (completar && this.l_pares.length < 6) this.lamportIntercept();
      const t0 = performance.now();
      const r = ataqueReutilizacionLamport(this.l_pk, this.l_pares, "Transferir $1000 a Mallory #");
      const dt = ms(t0);
      const hashFalso = H(r.mensaje_falso);
      this.l_ataque = {
        k: r.k, mensaje_falso: new TextDecoder().decode(r.mensaje_falso), hash_falso: hex(hashFalso),
        bits_falso: Lamport.hashToBits(hashFalso), firma_size: r.firma_falsa.length, firma_preview: hex(r.firma_falsa).slice(0, 32),
        secretos_revelados: r.secretos_revelados, bits_fijos: r.bits_fijos, bits_fijos_esperados: r.bits_fijos_esperados,
        intentos: r.intentos, intentos_esperados_teoricos: r.intentos_esperados_teoricos,
        intentos_esperados_dado_fijos: r.intentos_esperados_dado_fijos,
        verificada: this.lamport.verify(this.l_pk, r.mensaje_falso, r.firma_falsa), tiempo_ms: dt,
      };
      return this.lamportState();
    }

    // 0 = ninguno, 1 = solo bit 0, 2 = solo bit 1, 3 = ambos (comprometido)
    lamportState() {
      const celdas = this.l_secretos.map(([a, b]) => (a && b ? 3 : a ? 1 : b ? 2 : 0));
      const fijos = celdas.filter((c) => c !== 3).length;
      return {
        pk_preview: hex(this.l_pk).slice(0, 32), k: this.l_pares.length, celdas, nuevos_comprometidos: this.l_nuevos,
        bits_fijos: fijos, bits_comprometidos: 256 - fijos,
        secretos_revelados: this.l_secretos.reduce((n, [a, b]) => n + a + b, 0),
        historial: this.l_historial, ataque: this.l_ataque,
      };
    }

    // ---------------- Parte 3: árbol de Merkle con estado ----------------
    _resetMerkle() {
      const t0 = performance.now();
      this.arbol = new MerkleTree(4, 16);
      this.m_keygen_ms = ms(t0);
      this.m_firmas = [];
      this.m_error_17 = null;
      this.m_ultimo_idx = null;
    }

    merkleReset() { this._resetMerkle(); return this.merkleState(); }

    merkleSign() {
      const a = this.arbol;
      const num = a.next_index + 1;
      if (a.next_index >= a.num_leaves) {
        const msgStr = `Transacción #${num} - Ilegal`;
        try { a.sign(utf8(msgStr)); } catch (e) { this.m_error_17 = e.message; }
        return this.merkleState(true, msgStr);
      }
      const msgStr = `Transacción #${num}`;
      const msg = utf8(msgStr);
      const t0 = performance.now();
      const sig = a.sign(msg);
      const ok = MerkleTree.verify(a.root, msg, sig);
      const dt = ms(t0);
      const idx = new DataView(sig.buffer, sig.byteOffset, 4).getUint32(0);
      const off = 4 + a.wots.l * 32;
      const steps = [];
      for (let level = 0, cur = idx; level < a.h; level++, cur >>= 1) {
        steps.push({
          level, node_idx: cur, sibling_idx: cur ^ 1, sibling_hash: hex(a.tree[level][cur ^ 1]),
          parent_level: level + 1, parent_idx: cur >> 1, parent_hash: hex(a.tree[level + 1][cur >> 1]), is_left: (cur & 1) === 0,
        });
      }
      this.m_firmas.push({
        numero: num, idx, mensaje: msgStr, msg_hash: hex(H(msg)), wots_pk_hash: hex(sig.subarray(off, off + 32)),
        leaf_hash: hex(a.tree[0][idx]), sig_size: sig.length, wots_sig_size: a.wots.l * 32, auth_path_size: a.h * 32,
        verificada: ok, tiempo_ms: dt, steps,
      });
      this.m_ultimo_idx = idx;
      this.m_error_17 = null;
      return this.merkleState();
    }

    merkleState(bloqueado = false, mensajeIntentado = null) {
      const a = this.arbol;
      return {
        h: a.h, w: a.w, num_leaves: a.num_leaves, next_index: a.next_index, root: hex(a.root), keygen_ms: this.m_keygen_ms,
        levels: a.tree.map((lvl) => lvl.map(hex)), firmas: this.m_firmas, ultimo_idx: this.m_ultimo_idx,
        agotado: a.next_index >= a.num_leaves, bloqueado, mensaje_intentado: mensajeIntentado, error_17: this.m_error_17,
      };
    }
  }

  const sesion = new DemoSession();
  const rutas = {
    "/api/state": () => ({ lamport: sesion.lamportState(), merkle: sesion.merkleState() }),
    "/api/parte1/run": (b) => sesion.parte1(String(b.mensaje || "").trim() || "Contrato digital TEL252"),
    "/api/parte2/reset": () => sesion.lamportReset(),
    "/api/parte2/intercept": () => sesion.lamportIntercept(),
    "/api/parte2/forge": (b) => sesion.lamportForge(b.completar !== false),
    "/api/parte3/reset": () => sesion.merkleReset(),
    "/api/parte3/sign": () => sesion.merkleSign(),
  };

  // Misma forma que el fetch del servidor original: devuelve una promesa con el JSON.
  root.demoApi = async function (ruta, cuerpo = {}) {
    try { return rutas[ruta](cuerpo); } catch (e) { return { error: e.message }; }
  };
})(self);
