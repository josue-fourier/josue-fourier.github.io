/* Interfaz de la demo, de Bastián Reyes (demo_ui.html del proyecto TEL252). */
    const fmtNum = (n) => Number(n).toLocaleString("es-CL");

    const state = {
      activeTab: "p1",
      p1Data: null,
      p2Data: null,
      p2Running: false,
      p3Data: null,
      p3SelectedIdx: null,
      p3AutoTimer: null,
      sourceCache: null,
    };

    // ---------------- Navigation ----------------
    function switchTab(tabId) {
      state.activeTab = tabId;
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.tab === tabId);
      });
      document.querySelectorAll(".view").forEach((v) => {
        v.classList.toggle("active", v.id === "view-" + tabId);
      });
      if (document.getElementById("code-drawer").classList.contains("open")) {
        renderCodeDrawer();
      }
    }

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    async function apiPost(url, payload = {}) {
      return demoApi(url, payload); // api.js: corre en el navegador, sin servidor
    }

    function escapeHtml(str) {
      return str.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    // ---------------- PARTE 1 ----------------
    async function runParte1() {
      const btn = document.getElementById("btn-p1-run");
      const msg = document.getElementById("p1-msg-input").value.trim() || "Contrato digital TEL252";
      btn.disabled = true;
      btn.textContent = "⏳ Validando...";
      try {
        const data = await apiPost("/api/parte1/run", { mensaje: msg });
        state.p1Data = data;
        renderParte1(data);
      } finally {
        btn.disabled = false;
        btn.textContent = "▶ Ejecutar validación";
      }
    }

    function renderParte1(data) {
      document.getElementById("p1-orig-msg").textContent = `"${data.mensaje}"`;
      document.getElementById("p1-orig-hash").textContent = data.hash_original;
      document.getElementById("p1-alt-msg").innerHTML = `"${escapeHtml(data.mensaje)}<span class="diff-hl"> (alterado)</span>"`;
      document.getElementById("p1-alt-hash").textContent = data.hash_alterado;

      const cardClasses = {
        lamport: "card-lamport",
        wots_4: "card-w4",
        wots_16: "card-w16",
        wots_256: "card-w256",
        merkle: "card-merkle",
      };

      const grid = document.getElementById("p1-schemes-grid");
      grid.innerHTML = data.esquemas
        .map((e) => {
          const p = e.pruebas || {};
          const passedCount = [p.valida, p.alterado_rechazado, p.otra_clave_rechazada].filter(Boolean).length;
          const allOk = passedCount === 3;
          const etiqueta = { lamport: "1 solo uso", wots_4: "Escalera corta", wots_16: "Equilibrio", wots_256: "Escalera larga", merkle: "16 firmas, 1 llave" }[e.id] || e.etiqueta;
          const otra = e.id === "merkle" ? "Firma de otro árbol" : "Llave equivocada";
          const prueba = (ok, txt, res) => `
              <div class="test-pill ${ok ? "test-pass" : "test-fail"}">
                <span>${ok ? "✓" : "✕"} ${txt}</span><span class="ok-tag">${ok ? res : "¡falló!"}</span>
              </div>`;
          const tecnico = [
            e.id === "lamport" ? `Llave privada (SK): ${fmtNum(e.sk_size)} B` : "",
            e.w ? `Llave pública sin comprimir: ${fmtNum(e.l * 32)} B` : "",
            escapeHtml(e.detalle),
            `PK: ${e.pk_preview}…`,
            `Tiempo en tu navegador: ${e.tiempo_ms} ms`,
          ].filter(Boolean).map((t) => `<li>${t}</li>`).join("");

          return `
          <article class="scheme-card ${cardClasses[e.id] || ""}">
            <div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                <span class="scheme-tag">${escapeHtml(etiqueta)}</span>
                <span class="pass-summary-badge ${allOk ? "" : "fail"}">${allOk ? "✓ 3 de 3" : `${passedCount} de 3`}</span>
              </div>
              <h3 style="margin-top:6px;">${escapeHtml(e.nombre)}</h3>
            </div>
            <div>
              <div class="metric-row"><span>Firma</span><strong style="color:var(--blue-dark);">${fmtNum(e.sig_size)} B</strong></div>
              <div class="metric-row"><span>Llave pública</span><strong>${fmtNum(e.pk_size)} B</strong></div>
            </div>
            <div class="tests-list">
              ${prueba(p.valida, "Firma correcta", "aceptada")}
              ${prueba(p.alterado_rechazado, "Mensaje cambiado", "rechazado")}
              ${prueba(p.otra_clave_rechazada, otra, "rechazada")}
            </div>
            <details class="tecnico"><summary>Detalle técnico</summary><ul>${tecnico}</ul></details>
          </article>
        `;
        })
        .join("");

      renderParte1Chart(data.esquemas);
      renderP1Simple(data);
    }

    function renderParte1Chart(esquemas) {
      const svg = document.getElementById("p1-chart-svg");
      const maxVal = Math.max(...esquemas.map((e) => e.sig_size), 8192);
      const barColors = ["#C44E52", "#D97706", "#4C72B0", "#7C69A8", "#2E7D5B"];
      const leftPad = 230;
      const rightPad = 148;
      const plotW = 1100 - leftPad - rightPad;

      let out = "";
      esquemas.forEach((e, idx) => {
        const y = 14 + idx * 38;
        const w = Math.max(8, (e.sig_size / maxVal) * plotW);
        const color = barColors[idx % barColors.length];
        const ratio = ((e.sig_size / 8192) * 100).toFixed(1);
        out += `
          <text x="${leftPad - 14}" y="${y + 18}" text-anchor="end" fill="#1E293B" font-size="13.5" font-weight="700" font-family="Calibri, Segoe UI, sans-serif">${escapeHtml(e.nombre)}</text>
          <rect x="${leftPad}" y="${y + 3}" width="${plotW}" height="22" rx="6" fill="#F1F5F9" stroke="#E2E8F0"/>
          <rect x="${leftPad}" y="${y + 3}" width="${w.toFixed(1)}" height="22" rx="6" fill="${color}"/>
          <text x="${leftPad + w + 10}" y="${y + 18}" fill="#1E293B" font-size="13" font-weight="700" font-family="Consolas, monospace">${fmtNum(e.sig_size)} B (${ratio}%)</text>
        `;
      });
      svg.innerHTML = out;
    }

    // ---------------- PARTE 2 ----------------
    function initMatrixCells() {
      const container = document.getElementById("p2-matrix");
      container.innerHTML = "";
      for (let i = 0; i < 256; i++) {
        const el = document.createElement("div");
        el.className = "bit-cell";
        el.id = "bit-cell-" + i;
        el.textContent = "·";
        el.title = `Bit #${i}: sin secretos revelados`;
        container.appendChild(el);
      }
    }

    function renderParte2(data) {
      state.p2Data = data;
      narrarP2(data);
      document.getElementById("p2-pk-lbl").textContent = `PK víctima: ${data.pk_preview}… (16 384 B)`;
      document.getElementById("p2-k-badge").textContent = `k = ${data.k} / 6`;

      const hitSet = new Set(data.nuevos_comprometidos || []);
      const forgedBits = data.ataque ? data.ataque.bits_falso : null;

      for (let i = 0; i < 256; i++) {
        const el = document.getElementById("bit-cell-" + i);
        const c = data.celdas[i];
        el.className = "bit-cell";
        if (c === 1) {
          el.classList.add("fixed-0");
          el.textContent = "0";
          el.title = `Bit #${i}: solo secreto 0 revelado (bit fijo = 0)`;
        } else if (c === 2) {
          el.classList.add("fixed-1");
          el.textContent = "1";
          el.title = `Bit #${i}: solo secreto 1 revelado (bit fijo = 1)`;
        } else if (c === 3) {
          el.classList.add("compromised");
          el.textContent = "✕";
          el.title = `Bit #${i}: ambos secretos (0 y 1) expuestos — libre para falsificar`;
        } else {
          el.textContent = "·";
          el.title = `Bit #${i}: sin secretos revelados`;
        }
        if (hitSet.has(i)) el.classList.add("just-hit");
        if (forgedBits && c !== 3) el.classList.add("forged-match");
      }

      document.getElementById("p2-kpi-sec").textContent = `${data.secretos_revelados} / 512`;
      document.getElementById("p2-kpi-sec-pct").textContent = `${((data.secretos_revelados / 512) * 100).toFixed(1)} % de SK expuesta`;
      document.getElementById("p2-kpi-fijos").textContent = `${data.bits_fijos}`;
      const esp = data.k > 0 ? (256 / (2 ** (data.k - 1))).toFixed(1) : "256.0";
      document.getElementById("p2-kpi-fijos-esp").textContent = data.k > 0 ? `Teórico: ${esp} bits` : "Sin firmas aún";
      document.getElementById("p2-kpi-comp").textContent = `${data.bits_comprometidos} / 256`;

      const chips = document.getElementById("p2-msg-chips");
      chips.innerHTML = "";
      for (let idx = 1; idx <= 6; idx++) {
        const seen = idx <= data.k;
        const div = document.createElement("div");
        div.className = "msg-chip" + (seen ? " seen" : "");
        div.innerHTML = `<span>"Pago autorizado #${idx}"</span><span class="tag-k">${seen ? "INTERCEPTADA" : "k=" + idx}</span>`;
        chips.appendChild(div);
      }

      const tbody = document.getElementById("p2-hist-body");
      if (!data.historial.length) {
        tbody.innerHTML = `<tr><td colspan="4" style="color:var(--text-muted); padding:14px;">Intercepta firmas (k = 1 → 6) o ejecuta el ataque completo...</td></tr>`;
      } else {
        tbody.innerHTML = data.historial
          .map((h) => `
            <tr>
              <td style="color:var(--blue-dark); font-weight:800;">${h.k}</td>
              <td style="color:var(--text-muted);">${h.bits_fijos_esperados.toFixed(1)}</td>
              <td style="color:var(--amber-dark); font-weight:800;">${h.bits_fijos_observados}</td>
              <td style="color:var(--red-dark); font-weight:700;">${h.secretos_revelados} / 512</td>
            </tr>
          `)
          .join("");
      }

      renderDecayChart(data.historial);

      const stepBtn = document.getElementById("btn-p2-step");
      if (data.k < 6) {
        stepBtn.textContent = `+ Interceptar firma #${data.k + 1}`;
        stepBtn.disabled = state.p2Running;
      } else {
        stepBtn.textContent = "🎯 Falsificar mensaje ahora";
        stepBtn.disabled = state.p2Running;
      }

      const banner = document.getElementById("p2-forgery-banner");
      if (data.ataque) {
        banner.classList.add("show");
        document.getElementById("p2-forged-msg").textContent = `"${data.ataque.mensaje_falso}"`;
        document.getElementById("p2-forged-tries").textContent = fmtNum(data.ataque.intentos);
        document.getElementById("p2-forged-exp").textContent = `2^${data.ataque.bits_fijos} = ${fmtNum(data.ataque.intentos_esperados_dado_fijos)} (teor. ~${data.ataque.intentos_esperados_teoricos})`;
        document.getElementById("p2-forged-size").textContent = `${fmtNum(data.ataque.firma_size)} B`;
        document.getElementById("p2-forged-ms").textContent = `${data.ataque.tiempo_ms} ms`;
      } else {
        banner.classList.remove("show");
      }
    }

    function renderDecayChart(historial) {
      const svg = document.getElementById("p2-decay-svg");
      const W = 520, H = 148;
      const padL = 42, padR = 20, padT = 18, padB = 26;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const xOf = (k) => padL + ((k - 1) / 5) * plotW;
      const yOf = (v) => padT + (1 - v / 256) * plotH;

      let out = `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" rx="4" fill="#F8FAFC"/>`;
      [0, 64, 128, 256].forEach((v) => {
        const y = yOf(v);
        out += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3 3"/>`;
        out += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#64748B" font-size="10.5" font-family="Consolas, monospace">${v}</text>`;
      });

      const theoPts = [1, 2, 3, 4, 5, 6].map((k) => `${xOf(k).toFixed(1)},${yOf(256 / (2 ** (k - 1))).toFixed(1)}`).join(" ");
      out += `<polyline points="${theoPts}" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5 4"/>`;

      for (let k = 1; k <= 6; k++) {
        out += `<text x="${xOf(k)}" y="${H - 6}" text-anchor="middle" fill="#475569" font-size="11" font-weight="700" font-family="Consolas, monospace">k=${k}</text>`;
      }

      if (historial.length) {
        const obsPts = historial.map((h) => `${xOf(h.k).toFixed(1)},${yOf(h.bits_fijos_observados).toFixed(1)}`).join(" ");
        out += `<polyline points="${obsPts}" fill="none" stroke="#C44E52" stroke-width="3"/>`;
        historial.forEach((h) => {
          const cx = xOf(h.k), cy = yOf(h.bits_fijos_observados);
          out += `<circle cx="${cx}" cy="${cy}" r="4.8" fill="#C44E52" stroke="#FFFFFF" stroke-width="1.8"/>`;
          out += `<text x="${cx}" y="${Math.max(13, cy - 8)}" text-anchor="middle" fill="#9E3337" font-size="10.5" font-weight="800" font-family="Consolas, monospace">${h.bits_fijos_observados}</text>`;
        });
      }

      out += `<text x="${W - padR}" y="13" text-anchor="end" fill="#64748B" font-size="10" font-family="Consolas, monospace">--- teórico | — observado</text>`;
      svg.innerHTML = out;
    }

    async function parte2Reset() {
      state.p2Running = false;
      const data = await apiPost("/api/parte2/reset");
      renderParte2(data);
    }

    async function parte2Step() {
      if (state.p2Running) return;
      if (state.p2Data && state.p2Data.k >= 6) {
        const data = await apiPost("/api/parte2/forge");
        renderParte2(data);
      } else {
        const data = await apiPost("/api/parte2/intercept");
        renderParte2(data);
      }
    }

    async function parte2Auto() {
      if (state.p2Running) return;
      state.p2Running = true;
      document.getElementById("btn-p2-auto").disabled = true;
      document.getElementById("btn-p2-step").disabled = true;
      try {
        let data = await apiPost("/api/parte2/reset");
        renderParte2(data);
        for (let step = 0; step < 6; step++) {
          await new Promise((r) => setTimeout(r, 480));
          data = await apiPost("/api/parte2/intercept");
          renderParte2(data);
        }
        await new Promise((r) => setTimeout(r, 520));
        data = await apiPost("/api/parte2/forge");
        renderParte2(data);
      } finally {
        state.p2Running = false;
        document.getElementById("btn-p2-auto").disabled = false;
        document.getElementById("btn-p2-step").disabled = false;
        if (state.p2Data) renderParte2(state.p2Data);
      }
    }

    // ---------------- PARTE 3: MERKLE TREE SVG ----------------
    function stopMerkleAuto() {
      if (state.p3AutoTimer) {
        clearInterval(state.p3AutoTimer);
        state.p3AutoTimer = null;
      }
      const btn = document.getElementById("btn-p3-auto");
      btn.textContent = "▶ Auto-firmar hasta 16";
    }

    function getInspectedSignature(data) {
      if (!data || !data.firmas.length) return null;
      const idx = state.p3SelectedIdx !== null ? state.p3SelectedIdx : data.ultimo_idx;
      return data.firmas.find((f) => f.idx === idx) || data.firmas[data.firmas.length - 1];
    }

    function renderMerkleTreeSVG(data) {
      const svg = document.getElementById("p3-tree-svg");
      const W = 1120;
      const levelY = { 4: 44, 3: 122, 2: 200, 1: 278, 0: 364 };
      const nodeDims = {
        4: { w: 186, h: 44 },
        3: { w: 114, h: 35 },
        2: { w: 94, h: 33 },
        1: { w: 78, h: 31 },
        0: { w: 60, h: 44 },
      };

      const pos = (lvl, idx) => {
        const count = data.levels[lvl].length;
        const margin = lvl === 0 ? 40 : 72;
        const usable = W - 2 * margin;
        const step = usable / count;
        return { x: margin + step * (idx + 0.5), y: levelY[lvl] };
      };

      const inspected = getInspectedSignature(data);
      const pathNodeKeys = new Set();
      const authNodeKeys = new Set();
      const authEdgeKeys = new Set();
      const pathEdgeKeys = new Set();

      if (inspected) {
        pathNodeKeys.add(`0-${inspected.idx}`);
        inspected.steps.forEach((s) => {
          authNodeKeys.add(`${s.level}-${s.sibling_idx}`);
          pathNodeKeys.add(`${s.parent_level}-${s.parent_idx}`);
          pathEdgeKeys.add(`${s.level}-${s.node_idx}->${s.parent_level}-${s.parent_idx}`);
          authEdgeKeys.add(`${s.level}-${s.sibling_idx}->${s.parent_level}-${s.parent_idx}`);
        });
      }

      let out = `
        <defs>
          <filter id="shadow-node" x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#1E293B" flood-opacity="0.10"/>
          </filter>
        </defs>
      `;

      // Etiquetas laterales de nivel
      const lvlNames = { 4: "N4 · Raíz", 3: "N3", 2: "N2", 1: "N1", 0: "N0 · Hojas" };
      for (let lvl = 0; lvl <= 4; lvl++) {
        out += `<text x="10" y="${levelY[lvl] + 4}" fill="#64748B" font-size="10.5" font-weight="700" font-family="Consolas, monospace">${lvlNames[lvl]}</text>`;
      }

      // Aristas
      let baseEdges = "";
      let hiEdges = "";
      for (let lvl = 0; lvl < data.h; lvl++) {
        const count = data.levels[lvl].length;
        for (let i = 0; i < count; i++) {
          const pIdx = i >> 1;
          const a = pos(lvl, i);
          const b = pos(lvl + 1, pIdx);
          const y1 = a.y - nodeDims[lvl].h / 2;
          const y2 = b.y + nodeDims[lvl + 1].h / 2;
          const midY = (y1 + y2) / 2;
          const d = `M ${a.x.toFixed(1)} ${y1.toFixed(1)} C ${a.x.toFixed(1)} ${midY.toFixed(1)}, ${b.x.toFixed(1)} ${midY.toFixed(1)}, ${b.x.toFixed(1)} ${y2.toFixed(1)}`;
          const key = `${lvl}-${i}->${lvl + 1}-${pIdx}`;
          if (pathEdgeKeys.has(key)) {
            hiEdges += `<path d="${d}" class="edge-path"/>`;
          } else if (authEdgeKeys.has(key)) {
            hiEdges += `<path d="${d}" class="edge-auth"/>`;
          } else {
            baseEdges += `<path d="${d}" class="edge-base"/>`;
          }
        }
      }
      out += baseEdges + hiEdges;

      // Nodos (tema claro coherente con intro_video.pptx)
      for (let lvl = data.h; lvl >= 0; lvl--) {
        const nodes = data.levels[lvl];
        const { w, h } = nodeDims[lvl];
        nodes.forEach((hex, idx) => {
          const { x, y } = pos(lvl, idx);
          const key = `${lvl}-${idx}`;
          const isLeaf = lvl === 0;
          const isRoot = lvl === data.h;
          const isActiveLeaf = isLeaf && inspected && inspected.idx === idx;
          const isUsedLeaf = isLeaf && idx < data.next_index;
          const isAuth = authNodeKeys.has(key);
          const isOnPath = pathNodeKeys.has(key);

          let fill = "#F8FAFC";
          let stroke = "#CBD5E1";
          let strokeW = 1.4;
          let txtColor = "#334155";
          let subColor = "#64748B";
          let filterAttr = "";

          if (isRoot) {
            fill = data.bloqueado ? "#FBECEE" : "#E6F4EE";
            stroke = data.bloqueado ? "#C44E52" : "#2E7D5B";
            strokeW = 2.4;
            txtColor = "#1E293B";
            subColor = data.bloqueado ? "#9E3337" : "#1F5B41";
            filterAttr = 'filter="url(#shadow-node)"';
          } else if (isActiveLeaf) {
            fill = "#E8EEF7";
            stroke = "#2B4C7E";
            strokeW = 2.6;
            txtColor = "#1E293B";
            subColor = "#2B4C7E";
            filterAttr = 'filter="url(#shadow-node)"';
          } else if (isAuth) {
            fill = "#FEF3C7";
            stroke = "#D97706";
            strokeW = 2.2;
            txtColor = "#78350F";
            subColor = "#B45309";
            filterAttr = 'filter="url(#shadow-node)"';
          } else if (isOnPath) {
            fill = "#E6F4EE";
            stroke = "#2E7D5B";
            strokeW = 2.2;
            txtColor = "#1F5B41";
            subColor = "#2E7D5B";
            filterAttr = 'filter="url(#shadow-node)"';
          } else if (isUsedLeaf) {
            fill = "#F1F5F9";
            stroke = "#CBD5E1";
            txtColor = "#94A3B8";
            subColor = "#94A3B8";
          } else if (isLeaf) {
            fill = "#FFFFFF";
            stroke = "#8FBFA9";
            strokeW = 1.5;
            txtColor = "#1E293B";
            subColor = "#2E7D5B";
          }

          const shortHex = isRoot ? hex.slice(0, 12) + "…" : hex.slice(0, isLeaf ? 6 : 8);
          const rx = isRoot ? 10 : 7;
          const clickAttr = isUsedLeaf ? `onclick="selectMerkleLeaf(${idx})"` : "";
          const labelTop = isRoot
            ? "RAÍZ · PK GLOBAL (32 B)"
            : isLeaf
              ? `#${idx}${isActiveLeaf ? " ★" : isUsedLeaf ? " ✓" : ""}`
              : isAuth
                ? `AUTH N${lvl}`
                : `N${lvl}[${idx}]`;

          out += `<g class="mnode" ${clickAttr} ${filterAttr}>`;
          out += `<title>${isRoot ? "Raíz (PK Global)" : `Nivel ${lvl}, Nodo #${idx}`}\nSHA-256: ${hex}</title>`;
          out += `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
          out += `<text x="${x.toFixed(1)}" y="${(y - (isLeaf ? 6 : 4)).toFixed(1)}" text-anchor="middle" fill="${subColor}" font-size="${isRoot ? 10 : 9.5}" font-weight="800" font-family="Consolas, monospace">${labelTop}</text>`;
          out += `<text x="${x.toFixed(1)}" y="${(y + (isLeaf ? 11 : 10)).toFixed(1)}" text-anchor="middle" fill="${txtColor}" font-size="${isRoot ? 12.5 : isLeaf ? 10.5 : 11}" font-weight="700" font-family="Consolas, monospace">${shortHex}</text>`;
          if (isUsedLeaf && !isActiveLeaf) {
            out += `<line x1="${(x - w / 2 + 6).toFixed(1)}" y1="${(y + h / 2 - 4).toFixed(1)}" x2="${(x + w / 2 - 6).toFixed(1)}" y2="${(y + h / 2 - 4).toFixed(1)}" stroke="#94A3B8" stroke-width="2"/>`;
          }
          out += `</g>`;
        });
      }

      svg.innerHTML = out;
    }

    function selectMerkleLeaf(idx) {
      state.p3SelectedIdx = idx;
      if (state.p3Data) renderParte3(state.p3Data);
    }
    window.selectMerkleLeaf = selectMerkleLeaf;

    function renderParte3(data) {
      state.p3Data = data;
      narrarP3(data);
      document.getElementById("p3-root-hex").textContent = data.root;
      document.getElementById("p3-counter-lbl").textContent = `${data.next_index} / ${data.num_leaves}`;

      const segs = document.getElementById("p3-segments");
      segs.innerHTML = "";
      const inspected = getInspectedSignature(data);
      for (let i = 0; i < data.num_leaves; i++) {
        const d = document.createElement("div");
        d.className = "seg";
        if (data.bloqueado) d.classList.add("exhausted");
        else if (inspected && inspected.idx === i) d.classList.add("active");
        else if (i < data.next_index) d.classList.add("used");
        d.title = `Hoja #${i}: ${i < data.next_index ? "Consumida" : "Disponible"}`;
        segs.appendChild(d);
      }

      const signBtn = document.getElementById("btn-p3-sign");
      const autoBtn = document.getElementById("btn-p3-auto");
      const illBtn = document.getElementById("btn-p3-illegal");

      if (data.agotado) {
        stopMerkleAuto();
        signBtn.style.display = "none";
        autoBtn.style.display = "none";
        illBtn.style.display = "inline-flex";
      } else {
        signBtn.style.display = "inline-flex";
        autoBtn.style.display = "inline-flex";
        illBtn.style.display = "none";
        signBtn.textContent = `✍ Firmar siguiente (#${data.next_index + 1}/16)`;
      }

      const stage = document.getElementById("p3-tree-stage");
      const blockedBanner = document.getElementById("p3-blocked-banner");
      if (data.bloqueado || data.error_17) {
        stage.classList.add("blocked");
        blockedBanner.classList.add("show");
        document.getElementById("p3-blocked-msg").textContent =
          ` "${data.mensaje_intentado || "Transacción #17 - Ilegal"}" → ${data.error_17}`;
      } else {
        stage.classList.remove("blocked");
        blockedBanner.classList.remove("show");
      }

      if (inspected) {
        document.getElementById("p3-active-summary").innerHTML =
          `<span style="color:var(--blue-dark); font-weight:800;">Hoja #${inspected.idx}</span> · "${escapeHtml(inspected.mensaje)}" · <span style="color:var(--green); font-weight:800;">Verificada ✓ (${inspected.tiempo_ms} ms)</span>`;
        document.getElementById("p3-verif-badge").textContent = `✓ Raíz reconstruida == PK Global`;

        const stepsEl = document.getElementById("p3-auth-steps");
        stepsEl.innerHTML = inspected.steps
          .map((s, i) => `
            <div class="auth-step">
              <div class="lvl">Auth #${i + 1} · Nivel ${s.level} (${s.is_left ? "Der" : "Izq"})</div>
              <div class="hsh">Hermano [${s.sibling_idx}]: ${s.sibling_hash.slice(0, 10)}…</div>
              <div class="par">→ Padre N${s.parent_level}[${s.parent_idx}]: ${s.parent_hash.slice(0, 8)}…</div>
            </div>
          `)
          .join("");
      } else {
        document.getElementById("p3-active-summary").textContent =
          `Árbol listo (${data.keygen_ms} ms). Emite la Transacción #1 para iluminar la ruta.`;
        document.getElementById("p3-verif-badge").textContent = "Esperando firma…";
        document.getElementById("p3-auth-steps").innerHTML = `
          <div class="auth-step" style="grid-column:1/-1; border-color:var(--border); background:var(--bg); color:var(--text-muted); text-align:center;">
            Emite una firma para visualizar los 4 nodos hermanos de autenticación reales.
          </div>
        `;
      }

      const logEl = document.getElementById("p3-sig-log");
      document.getElementById("p3-log-count").textContent = `${data.firmas.length} / 16 emitidas`;
      if (!data.firmas.length) {
        logEl.innerHTML = `<div style="color:var(--text-muted); font-family:var(--mono); font-size:12px; padding:12px; text-align:center;">Aún no se han emitido firmas con este árbol.</div>`;
      } else {
        let rows = data.firmas
          .slice()
          .reverse()
          .map((f) => `
            <div class="log-row ${inspected && inspected.idx === f.idx ? "selected" : ""}" onclick="selectMerkleLeaf(${f.idx})">
              <span><strong style="color:var(--green);">[OK]</strong> Firma ${String(f.numero).padStart(2, "0")}/16 · ${escapeHtml(f.mensaje)}</span>
              <span style="color:var(--text-muted);">hoja #${f.idx} · ${fmtNum(f.sig_size)} B</span>
            </div>
          `)
          .join("");
        if (data.error_17) {
          rows = `
            <div class="log-row blocked-row">
              <span><strong>[BLOQUEADA]</strong> Firma 17/16 · Transacción #17 - Ilegal</span>
              <span>ValueError</span>
            </div>
          ` + rows;
        }
        logEl.innerHTML = rows;
      }

      renderMerkleTreeSVG(data);
    }

    async function merkleReset() {
      stopMerkleAuto();
      state.p3SelectedIdx = null;
      const data = await apiPost("/api/parte3/reset");
      renderParte3(data);
    }

    async function merkleSignOnce() {
      state.p3SelectedIdx = null;
      const data = await apiPost("/api/parte3/sign");
      renderParte3(data);
    }

    function merkleToggleAuto() {
      if (state.p3AutoTimer) {
        stopMerkleAuto();
        return;
      }
      const btn = document.getElementById("btn-p3-auto");
      btn.textContent = "⏸ Pausar auto-firma";
      merkleSignOnce();
      state.p3AutoTimer = setInterval(async () => {
        if (!state.p3Data || state.p3Data.agotado) {
          stopMerkleAuto();
          return;
        }
        await merkleSignOnce();
      }, 420);
    }

    // ---------------- CODE DRAWER ----------------
    function highlightPy(code, startLine) {
      const kwRe = /\b(def|class|return|for|in|if|else|elif|not|and|or|raise|try|except|from|import|as|None|True|False)\b/g;
      return code
        .split("\n")
        .map((line, idx) => {
          let s = escapeHtml(line);
          const commentIdx = s.indexOf("#");
          let mainPart = commentIdx >= 0 ? s.slice(0, commentIdx) : s;
          const commentPart = commentIdx >= 0 ? `<span class="cmt">${s.slice(commentIdx)}</span>` : "";
          mainPart = mainPart
            .replace(/(".*?"|'.*?')/g, '<span class="str">$1</span>')
            .replace(kwRe, '<span class="kw">$1</span>')
            .replace(/\b(\d+)\b/g, '<span class="num">$1</span>');
          return `<span class="ln">${startLine + idx}</span>${mainPart}${commentPart}`;
        })
        .join("\n");
    }

    async function renderCodeDrawer() {
      if (!state.sourceCache) {
        const res = await fetch(document.body.dataset.fuente);
        state.sourceCache = await res.json();
      }
      const mapKey = { p1: "parte1", p2: "parte2", p3: "parte3" }[state.activeTab];
      const mapTitle = {
        p1: "Parte 01 · WOTS y Lamport (keygen, sign, verify)",
        p2: "Parte 02 · ataque_reutilizacion_lamport() en lamport.py",
        p3: "Parte 03 · MerkleTree (construcción, get_auth_paths, estado y verify)",
      }[state.activeTab];

      document.getElementById("drawer-subtitle").textContent = mapTitle;
      const snippets = state.sourceCache[mapKey] || [];
      document.getElementById("drawer-body").innerHTML = snippets
        .map((sn) => `
          <div class="code-block">
            <div class="code-block-head">
              <span>${escapeHtml(sn.archivo)}</span>
              <span>líneas ${sn.inicio}–${sn.fin}</span>
            </div>
            <pre class="code-pre">${highlightPy(sn.codigo, sn.inicio)}</pre>
          </div>
        `)
        .join("");
    }

    function toggleDrawer(forceOpen) {
      const drawer = document.getElementById("code-drawer");
      const backdrop = document.getElementById("drawer-backdrop");
      const open = forceOpen !== undefined ? forceOpen : !drawer.classList.contains("open");
      drawer.classList.toggle("open", open);
      backdrop.classList.toggle("open", open);
      if (open) renderCodeDrawer();
    }

    // ---------------- Events & Keyboard ----------------
    document.getElementById("btn-p1-run").addEventListener("click", runParte1);
    document.getElementById("btn-p2-reset").addEventListener("click", parte2Reset);
    document.getElementById("btn-p2-step").addEventListener("click", parte2Step);
    document.getElementById("btn-p2-auto").addEventListener("click", parte2Auto);
    document.getElementById("btn-p3-reset").addEventListener("click", merkleReset);
    document.getElementById("btn-p3-sign").addEventListener("click", merkleSignOnce);
    document.getElementById("btn-p3-auto").addEventListener("click", merkleToggleAuto);
    document.getElementById("btn-p3-illegal").addEventListener("click", merkleSignOnce);
    document.getElementById("btn-code").addEventListener("click", () => toggleDrawer());
    document.getElementById("btn-drawer-close").addEventListener("click", () => toggleDrawer(false));
    document.getElementById("drawer-backdrop").addEventListener("click", () => toggleDrawer(false));

    document.addEventListener("keydown", (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "1") switchTab("p1");
      else if (e.key === "2") switchTab("p2");
      else if (e.key === "3") switchTab("p3");
      else if (e.key.toLowerCase() === "c") toggleDrawer();
      else if (e.key === "Escape") toggleDrawer(false);
      else if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        if (state.activeTab === "p1") runParte1();
        else if (state.activeTab === "p2") parte2Step();
        else if (state.activeTab === "p3") merkleSignOnce();
      }
    });

    // ---------------- Modo simple (agregado para el portafolio) ----------------
    const NOMBRE_SIMPLE = { lamport: "Lamport", wots_4: "WOTS, escalera corta (w = 4)", wots_16: "WOTS, equilibrio (w = 16)", wots_256: "WOTS, escalera larga (w = 256)", merkle: "Árbol de Merkle (16 firmas)" };

    function renderP1Simple(data) {
      const max = 8192;
      const fila = (nombre, bytes, ok, clase = "") => `
        <div class="s-fila ${clase}">
          <span class="s-nombre">${nombre}</span>
          <span class="s-barra"><i style="width:${Math.max(1.5, (bytes / max) * 100)}%"></i></span>
          <span class="s-bytes">${fmtNum(bytes)} B</span>
          <span class="s-ok">${ok}</span>
        </div>`;
      const filas = data.esquemas.map((e) => {
        const p = e.pruebas || {};
        const ok = [p.valida, p.alterado_rechazado, p.otra_clave_rechazada].every(Boolean);
        return fila(NOMBRE_SIMPLE[e.id] || escapeHtml(e.nombre), e.sig_size, ok ? "✓ Sí" : "✕ No", ok ? "" : "s-falla");
      }).join("");
      document.getElementById("p1-simple").innerHTML = `
        <div class="s-cabeza"><span>Método</span><span>Peso de la firma</span><span></span><span>¿Detectó los 3 engaños?</span></div>
        ${filas}
        ${fila("Firma actual (ECDSA), para comparar", 64, "no resiste al cuántico", "s-ref")}
        <p class="s-nota">Los cinco métodos rechazan el mensaje cambiado y la llave equivocada. Lo que cambia es cuánto pesa la firma:
          compara la barra de Lamport con la de Merkle, y ambas con la firma actual.</p>`;
    }

    function narrarP2(d) {
      const btn = document.getElementById("btn-p2-next");
      let txt;
      if (d.ataque) {
        txt = `<strong>Mallory lo logró.</strong> Firmó «${escapeHtml(d.ataque.mensaje_falso)}» en ${fmtNum(d.ataque.intentos)} intentos
          (${d.ataque.tiempo_ms} ms), sin conocer la llave privada. El banco lo aceptaría como auténtico.
          Por eso cada llave se usa <strong>una sola vez</strong>.`;
        btn.textContent = "↻ Empezar de nuevo";
      } else if (d.k === 0) {
        txt = `La víctima tiene una llave de un solo uso: <strong>dos sellos secretos por cada una de las 256 casillas</strong>.
          Mallory espía todo lo que la víctima publica. Pulsa «Siguiente paso» para que firme su primer pago.`;
        btn.textContent = "Siguiente paso: firma 1 de 6";
      } else if (d.k === 1) {
        txt = `<strong>Firma 1</strong> («Pago autorizado #1»): Mallory vio un sello de cada casilla. Todavía no puede cambiar
          ninguna posición, así que no puede falsificar nada. Pero la víctima vuelve a usar la misma llave…`;
        btn.textContent = "Siguiente paso: firma 2 de 6";
      } else if (d.k < 6) {
        txt = `<strong>Firma ${d.k}:</strong> Mallory ya puede imitar <strong>${d.bits_comprometidos} de 256</strong> casillas
          (las rojas, con ✕), porque vio sus dos sellos. Le faltan ${d.bits_fijos}. Cada firma nueva le regala más.`;
        btn.textContent = `Siguiente paso: firma ${d.k + 1} de 6`;
      } else {
        txt = `<strong>Firma 6:</strong> solo le faltan <strong>${d.bits_fijos} casillas</strong>. Ya no necesita más firmas: probará
          mensajes del tipo «Transferir $1 000 a Mallory #n» hasta encontrar uno que calce en esas casillas.`;
        btn.textContent = "⚡ Falsificar";
      }
      document.getElementById("p2-narra").innerHTML = txt;
    }

    function narrarP3(d) {
      const btn = document.getElementById("btn-p3-next");
      const n = d.next_index;
      let txt;
      if (d.bloqueado) {
        txt = `<strong>El sistema se niega:</strong> no quedan hojas. Usar de nuevo una hoja gastada sería repetir una llave
          de un solo uso, y volvería el ataque de la pestaña 02. Para seguir firmando se necesita un árbol nuevo.`;
        btn.textContent = "↻ Árbol nuevo";
      } else if (n === 0) {
        txt = `El firmante tiene un árbol con <strong>16 hojas</strong>, y cada hoja es una llave de un solo uso.
          Solo publica la copa, de 32 bytes: con eso, cualquiera podrá comprobar sus 16 firmas.`;
        btn.textContent = "Firmar la transacción 1";
      } else if (n < d.num_leaves) {
        const f = d.firmas[d.firmas.length - 1];
        txt = `<strong>Firma ${n} de 16</strong> («${escapeHtml(f.mensaje)}»): se gastó la hoja #${f.idx}. Quien la recibe sube
          por el camino verde hasta la copa y ve que coincide con la publicada: la firma es válida. Quedan ${d.num_leaves - n} hojas.`;
        btn.textContent = `Firmar la transacción ${n + 1}`;
      } else {
        txt = `Se gastaron las <strong>16 hojas</strong>. ¿Qué pasa si el firmante intenta una firma más?`;
        btn.textContent = "Intentar la firma 17";
      }
      document.getElementById("p3-narra").innerHTML = txt;
    }

    document.getElementById("btn-p2-next").addEventListener("click", () => {
      if (state.p2Data && state.p2Data.ataque) parte2Reset();
      else parte2Step();
    });
    document.getElementById("btn-p3-next").addEventListener("click", () => {
      if (state.p3Data && state.p3Data.bloqueado) merkleReset();
      else merkleSignOnce();
    });

    function ponerModo(modo) {
      document.body.classList.toggle("modo-simple", modo === "simple");
      document.querySelectorAll(".modo button").forEach((b) => b.classList.toggle("on", b.dataset.modo === modo));
      try { localStorage.setItem("firmas-hash-modo", modo); } catch (e) { /* sin almacenamiento: queda en simple */ }
    }
    document.querySelectorAll(".modo button").forEach((b) => b.addEventListener("click", () => ponerModo(b.dataset.modo)));
    let modoGuardado = "simple";
    try { modoGuardado = localStorage.getItem("firmas-hash-modo") || "simple"; } catch (e) { /* idem */ }
    ponerModo(modoGuardado);

    // ---------------- Boot ----------------
    async function boot() {
      initMatrixCells();
      const init = await demoApi("/api/state");
      renderParte2(init.lamport);
      renderParte3(init.merkle);
      const tab = location.hash.slice(1); // enlace directo a una pestaña: #p2, #p3
      if (["p1", "p2", "p3"].includes(tab)) {
        switchTab(tab);
        document.querySelector(".ppt-ribbon").scrollIntoView(); // quien llega a una pestaña quiere ver la simulación
      }
      await runParte1();
    }

    boot();
