/*
 * Modo simple: tres laboratorios guiados (estilo PhET). Cada uno tiene una misión con pasos
 * que se marcan solos al cumplirse, manipulación directa y respuesta inmediata.
 * Usa la misma criptografía que la demo (hashsig.js) y el estado de demo.js para las partes 02 y 03.
 */
(function () {
  "use strict";
  const { H, hex, utf8, concat, Lamport, WOTS, MerkleTree } = self.HashSig;
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const miles = (n) => Number(n).toLocaleString("es-CL");
  const ms = (t0) => (performance.now() - t0).toFixed(1).replace(".", ",");

  // Lista de pasos: hechos (✓), el actual (resaltado) y los pendientes.
  function mision(titulo, pasos) {
    const actual = pasos.findIndex((p) => !p.hecho);
    const items = pasos.map((p, i) => `
      <li class="${p.hecho ? "hecho" : i === actual ? "actual" : ""}">
        <span class="marca">${p.hecho ? "✓" : i + 1}</span><span>${p.texto}</span>
      </li>`).join("");
    const fin = actual === -1 ? `<p class="lab-fin">🎉 ¡Laboratorio completo!</p>` : "";
    const prog = actual === -1 ? "" : `<span class="mision-prog">Paso ${actual + 1} de ${pasos.length}</span>`;
    return `<div class="mision"><h3>${titulo} ${prog}</h3><ol>${items}</ol>${fin}</div>`;
  }

  // Huella como tira de 32 colores (un color por byte): se ve cambiar entera con una letra.
  const tira = (h) => `<div class="tira">${Array.from(h, (b) => `<i style="background:hsl(${(b * 360) / 256} 65% 55%)"></i>`).join("")}</div>`;

  // =====================================================================
  // 01 · ¿Detectan el engaño?
  // =====================================================================
  const L1 = { metodo: "lamport", wi: 1, firma: null, hechos: {} };
  const W_PASOS = [4, 16, 256];

  function esquema() {
    if (L1.metodo === "lamport") return { nombre: "Lamport", obj: new Lamport() };
    if (L1.metodo === "wots") return { nombre: `WOTS (w = ${W_PASOS[L1.wi]})`, obj: new WOTS(W_PASOS[L1.wi]) };
    return { nombre: "Árbol de Merkle", obj: null };
  }

  // Firma el mensaje con el método elegido; guarda lo necesario para verificar después.
  function firmar(msgTxt) {
    const t0 = performance.now();
    const msg = utf8(msgTxt);
    let f;
    if (L1.metodo === "merkle") {
      const arbol = new MerkleTree(4, 16);
      const sig = arbol.sign(msg);
      f = { sig, verify: (m, s = sig) => MerkleTree.verify(arbol.root, m, s), otra: () => new MerkleTree(4, 16).sign(msg) };
    } else {
      const e = esquema().obj;
      const [sk, pk] = e.keygen();
      const sig = e.sign(sk, msg);
      f = { sig, verify: (m, s = sig) => e.verify(pk, m, s), otra: () => e.sign(e.keygen()[0], msg) };
    }
    f.nombre = esquema().nombre;
    f.msg = msgTxt;
    f.tiempo = ms(t0);
    return f;
  }

  function lab1() {
    const box = $("#lab1");
    box.innerHTML = `
      <div class="lab-cols">
        <div id="l1-mision"></div>
        <div class="lab-mesa">
          <label class="lab-etq" for="l1-msg">Tu mensaje</label>
          <input id="l1-msg" class="lab-input" value="Pagar $5 000 a Ana" maxlength="60" autocomplete="off">
          <div class="lab-etq">Su huella (SHA-256): cambia una letra y mira</div>
          <div id="l1-huella"></div>

          <div class="lab-etq">Método para firmar</div>
          <div class="segm" id="l1-metodo">
            <button data-m="lamport" class="on">Lamport</button><button data-m="wots">WOTS</button><button data-m="merkle">Merkle</button>
          </div>
          <div id="l1-w" class="lab-w" hidden>
            <input type="range" min="0" max="2" step="1" value="1" id="l1-wr" aria-label="Peldaños por escalera (w)">
            <div class="lab-w-et"><span>w = 4<br><small>firma grande</small></span><span>w = 16</span><span>w = 256<br><small>firma chica</small></span></div>
          </div>
          <button class="btn btn-primary btn-grande" id="l1-firmar">✍ Firmar mensaje</button>

          <div id="l1-res" class="lab-res" hidden></div>
        </div>
      </div>`;
    const input = $("#l1-msg");
    const pintar = () => {
      $("#l1-huella").innerHTML = tira(H(utf8(input.value))) + `<code class="lab-hex">${hex(H(utf8(input.value))).slice(0, 32)}…</code>`;
      const f = L1.firma;
      if (f) {
        const ok = f.verify(utf8(input.value));
        if (!ok && input.value !== f.msg) L1.hechos.cambio = true;
        $("#l1-veredicto").className = "veredicto " + (ok ? "ok" : "no");
        $("#l1-veredicto").innerHTML = ok ? "✓ El banco la acepta: firma válida"
          : "✕ Rechazada: el mensaje ya no es el que se firmó";
      }
      misión1();
    };
    const misión1 = () => {
      $("#l1-mision").innerHTML = mision("Misión: ¿se puede engañar a una firma?", [
        { texto: "Escribe un mensaje y mira su huella de colores.", hecho: !!L1.hechos.escribio },
        { texto: "Elige un método y <b>firma</b> el mensaje.", hecho: !!L1.firma },
        { texto: "Intenta engañarlo: <b>cambia una letra</b> del mensaje.", hecho: !!L1.hechos.cambio },
        { texto: "Prueba con una <b>llave equivocada</b>.", hecho: !!L1.hechos.otra },
        { texto: "Firma con <b>otro método</b> y compara cuánto pesa.", hecho: !!L1.hechos.comparo },
      ]);
    };
    input.addEventListener("input", () => { L1.hechos.escribio = true; pintar(); });
    $("#l1-metodo").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      L1.metodo = b.dataset.m;
      $("#l1-metodo").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      $("#l1-w").hidden = L1.metodo !== "wots";
    });
    $("#l1-wr").addEventListener("input", (e) => { L1.wi = Number(e.target.value); });
    $("#l1-firmar").addEventListener("click", () => {
      if (L1.firma && L1.firma.nombre !== esquema().nombre) L1.hechos.comparo = true;
      L1.hechos.escribio = true;
      const f = L1.firma = firmar(input.value);
      const veces = f.sig.length / 64;
      $("#l1-res").hidden = false;
      $("#l1-res").innerHTML = `
        <div class="lab-firma">
          <div><b>${esc(f.nombre)}</b> firmó «${esc(f.msg)}» en ${f.tiempo} ms</div>
          <div class="peso"><i style="width:${Math.max(1, (f.sig.length / 8192) * 100)}%"></i></div>
          <div>La firma pesa <b>${miles(f.sig.length)} bytes</b>: ${veces.toFixed(0)} veces la firma actual (64 B).</div>
        </div>
        <div id="l1-veredicto" class="veredicto ok"></div>
        <button class="btn" id="l1-otra">🔑 Probar con una llave equivocada</button>
        <div id="l1-otra-res"></div>`;
      $("#l1-otra").addEventListener("click", () => {
        const ok = L1.firma.verify(utf8(L1.firma.msg), L1.firma.otra());
        L1.hechos.otra = true;
        $("#l1-otra-res").innerHTML = `<div class="veredicto ${ok ? "ok" : "no"}">${ok ? "✓ Aceptada (¡esto no debería pasar!)"
          : "✕ Rechazada: esa firma no la hizo la llave de quien firmó"}</div>`;
        misión1();
      });
      pintar();
    });
    pintar();
  }

  // =====================================================================
  // 02 · Eres Mallory
  // =====================================================================
  const UMBRAL = 17; // con hasta 2^17 intentos el navegador falsifica en una fracción de segundo

  function tiempoHumano(bits) {
    if (bits > 120) return "más que la edad del universo";
    const s = 2 ** bits / 1e6; // a un millón de intentos por segundo
    if (s < 1) return "menos de un segundo";
    if (s < 60) return `${Math.ceil(s)} segundos`;
    if (s < 3600) return `${Math.ceil(s / 60)} minutos`;
    if (s < 86400 * 365) return `${Math.ceil(s / 86400)} días`;
    const a = s / (86400 * 365);
    return a < 1e6 ? `${miles(Math.ceil(a))} años` : `${a.toExponential(0).replace("e+", " × 10^")} años`;
  }

  function lab2(d) {
    const box = $("#lab2");
    if (!box) return;
    const listo = d.bits_fijos <= UMBRAL || d.k >= 6;
    const nivel = d.bits_fijos > 60 ? "rojo" : listo ? "verde" : "ambar";
    const pasos = mision("Misión: eres Mallory", [
      { texto: "Quieres que el banco acepte «Transferir $1 000 a Mallory», pero no tienes la llave de la víctima. <b>Intercepta su primera firma.</b>", hecho: d.k >= 1 || !!d.ataque },
      { texto: "La víctima reutiliza su llave. <b>Sigue interceptando</b> y mira cómo se llenan de ✕ las casillas.", hecho: d.k >= 3 || !!d.ataque },
      { texto: "Cuando el medidor llegue a <b>verde</b>, el ataque es alcanzable.", hecho: listo || !!d.ataque },
      { texto: "<b>Falsifica</b> la transferencia.", hecho: !!d.ataque },
    ]);
    const medidor = `
      <div class="medidor ${nivel}">
        <div class="lab-etq">Casillas que ya puedes imitar</div>
        <div class="peso"><i style="width:${(d.bits_comprometidos / 256) * 100}%"></i></div>
        <div><b>${d.bits_comprometidos} de 256</b> · firmas interceptadas: <b>${d.k}</b></div>
        <div class="lab-etq">Para falsificar necesitarías unos</div>
        <div class="medidor-num">${d.bits_fijos > 40 ? `2<sup>${d.bits_fijos}</sup>` : miles(2 ** d.bits_fijos)} intentos</div>
        <div>A un millón por segundo: <b>${tiempoHumano(d.bits_fijos)}</b></div>
      </div>`;
    const acciones = d.ataque
      ? `<div class="lab-firma falsificada">
           <div class="timbre-lab">✓ Aceptada por el banco</div>
           <div>«${esc(d.ataque.mensaje_falso)}»</div>
           <div>Mallory la falsificó en ${miles(d.ataque.intentos)} intentos (${String(d.ataque.tiempo_ms).replace(".", ",")} ms), sin la llave privada.</div>
         </div>
         <p class="lab-leccion"><b>Lección:</b> una llave de un solo uso, usada varias veces, regala sus secretos. Por eso Merkle usa cada llave una sola vez.</p>
         <button class="btn" id="l2-reset">↻ Otra víctima</button>`
      : `<button class="btn btn-amber btn-grande" id="l2-int" ${d.k >= 6 ? "disabled" : ""}>📨 Interceptar firma ${d.k + 1}</button>
         <button class="btn btn-danger btn-grande" id="l2-fals" ${listo ? "" : "disabled"}>⚡ Falsificar</button>
         ${listo ? "" : `<p class="lab-pista">«Falsificar» se activa cuando el medidor esté en verde.</p>`}`;
    box.innerHTML = `<div class="lab-cols"><div>${pasos}</div><div class="lab-mesa">${medidor}<div class="lab-acc">${acciones}</div></div></div>`;
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener("click", fn); };
    on("#l2-int", async () => renderParte2(await demoApi("/api/parte2/intercept")));
    on("#l2-fals", async () => {
      $("#l2-fals").textContent = "⏳ Probando mensajes…";
      const r = await demoApi("/api/parte2/forge", { completar: false });
      if (r.error) { $(".lab-acc", box).insertAdjacentHTML("beforeend", `<p class="lab-pista">Esta vez no calzó ningún mensaje. Intercepta otra firma y reintenta.</p>`); return; }
      renderParte2(r);
    });
    on("#l2-reset", async () => renderParte2(await demoApi("/api/parte2/reset")));
  }

  // =====================================================================
  // 03 · Eres el banco: firma y comprueba subiendo por el árbol
  // =====================================================================
  const L3 = { subidos: 0, firmaVista: -1, intento17: false };
  const deHex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));

  function lab3(d) {
    const box = $("#lab3");
    if (!box) return;
    const f = d.firmas[d.firmas.length - 1];
    if (!f || f.idx !== L3.firmaVista) { L3.subidos = 0; L3.firmaVista = f ? f.idx : -1; }
    if (d.bloqueado) L3.intento17 = true;
    if (d.next_index === 0) L3.intento17 = false;
    const comprobada = f && L3.subidos >= d.h;
    const pasos = mision("Misión: eres el banco", [
      { texto: "Tu árbol tiene 16 hojas (16 llaves de un solo uso) y solo publicas la copa. <b>Firma la transacción 1.</b>", hecho: d.next_index >= 1 },
      { texto: "Ahora eres quien recibe la firma: <b>comprueba</b> que vino de tu árbol subiendo nivel por nivel.", hecho: d.next_index > 1 || comprobada },
      { texto: "<b>Firma hasta gastar las 16 hojas.</b>", hecho: d.next_index >= 16 },
      { texto: "Intenta una <b>firma número 17</b>.", hecho: L3.intento17 },
    ]);

    // Escalera de comprobación con el cálculo real: hoja + pieza de la firma → nodo de arriba.
    let escalera = "";
    if (f) {
      let nodo = deHex(f.leaf_hash);
      const filas = [`<li class="ok"><b>Hoja #${f.idx}</b> (huella de la llave usada) <code>${f.leaf_hash.slice(0, 10)}…</code></li>`];
      f.steps.forEach((s, i) => {
        if (i >= L3.subidos) { filas.push(`<li class="pend">${i === d.h - 1 ? "Copa" : `Nivel ${i + 1}`}: ?</li>`); return; }
        const sib = deHex(s.sibling_hash);
        nodo = s.is_left ? H(concat(nodo, sib)) : H(concat(sib, nodo));
        const nombre = i === d.h - 1 ? "Copa" : `Nivel ${i + 1}`;
        filas.push(`<li class="ok"><b>${nombre}</b> = huella de (abajo + pieza ${i + 1} de la firma) <code>${hex(nodo).slice(0, 10)}…</code></li>`);
      });
      const coincide = comprobada && hex(nodo) === d.root;
      escalera = `
        <div class="lab-etq">Comprobar la firma de «${esc(f.mensaje)}»</div>
        <ol class="escalera-lab">${filas.reverse().join("")}</ol>
        ${comprobada ? `<div class="veredicto ${coincide ? "ok" : "no"}">${coincide
          ? `✓ Coincide con la copa publicada (<code>${d.root.slice(0, 10)}…</code>): la firma es válida`
          : "✕ No coincide con la copa: firma rechazada"}</div>`
          : `<button class="btn btn-primary" id="l3-subir">⬆ Subir un nivel (${L3.subidos} de ${d.h})</button>`}`;
    }
    const hojas = `<div class="hojas-lab">${Array.from({ length: d.num_leaves }, (_, i) =>
      `<i class="${i < d.next_index ? "gastada" : ""}${f && i === f.idx ? " ultima" : ""}"></i>`).join("")}</div>
      <div class="lab-etq">Hojas: ${d.num_leaves - d.next_index} disponibles de ${d.num_leaves}</div>`;
    let accion;
    if (d.bloqueado) {
      accion = `<div class="veredicto no">⛔ El sistema se niega: no quedan hojas. Repetir una sería reutilizar una llave de un solo uso (el ataque de la parte 02).</div>
        <button class="btn" id="l3-reset">↻ Árbol nuevo</button>`;
    } else if (d.next_index >= d.num_leaves) {
      accion = `<button class="btn btn-danger btn-grande" id="l3-firmar">Intentar la firma 17</button>`;
    } else if (d.next_index >= 1 && (d.next_index > 1 || comprobada)) {
      accion = `<button class="btn btn-green btn-grande" id="l3-firmar">✍ Firmar la transacción ${d.next_index + 1}</button>
        <button class="btn" id="l3-todas">Firmar todas las que quedan</button>`;
    } else if (d.next_index === 0) {
      accion = `<button class="btn btn-green btn-grande" id="l3-firmar">✍ Firmar la transacción 1</button>`;
    } else accion = "";
    box.innerHTML = `<div class="lab-cols"><div>${pasos}</div><div class="lab-mesa">${hojas}<div class="lab-acc">${accion}</div>${escalera}</div></div>`;

    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener("click", fn); };
    on("#l3-subir", () => { L3.subidos += 1; lab3(state.p3Data); });
    on("#l3-firmar", () => merkleSignOnce());
    on("#l3-todas", async () => {
      let r = state.p3Data;
      while (r.next_index < r.num_leaves) r = await demoApi("/api/parte3/sign");
      renderParte3(r);
    });
    on("#l3-reset", () => merkleReset());
  }

  self.labP1 = () => {}; // la parte 01 tiene su propio estado (no usa la validación de demo.js)
  self.labP2 = lab2;
  self.labP3 = lab3;
  lab1();
  if (state.p2Data) lab2(state.p2Data);
  if (state.p3Data) lab3(state.p3Data);
})();
