/* Historia con scroll antes de la demo: cada escena se anima cuando entra en pantalla. */
(function () {
  "use strict";
  const { H, hex, utf8, Lamport } = self.HashSig;
  const $ = (sel, el = document) => el.querySelector(sel);

  // Escena «licuadora»: huellas reales de SHA-256.
  const huella = (t) => hex(H(utf8(t)));
  $("#h-hola").textContent = huella("Hola").slice(0, 24) + "…";
  $("#h-hola2").textContent = huella("Hola!").slice(0, 24) + "…";

  // Escenas de Lamport: 8 posiciones de la huella de dos pagos reales.
  const bits = (t) => Lamport.hashToBits(H(utf8(t))).slice(0, 8);
  const pago1 = bits("Pago autorizado #1");
  const pago2 = bits("Pago autorizado #2");
  const pago3 = bits("Pago autorizado #3");
  function sellos(id, firmas) {
    const grid = $(id);
    for (let fila = 0; fila < 2; fila++) {
      for (let i = 0; i < 8; i++) {
        const c = document.createElement("span");
        const vistos = firmas.filter((f) => f[i] === fila).length;
        const ambos = firmas.some((f) => f[i] === 0) && firmas.some((f) => f[i] === 1);
        if (vistos) c.className = ambos ? "sello visto ambos" : "sello visto";
        c.style.setProperty("--i", i + fila);
        grid.appendChild(c);
      }
    }
  }
  sellos("#sellos-1", [pago1]);
  sellos("#sellos-3", [pago1, pago2, pago3]);

  // Activa la animación de cada escena al entrar en pantalla (una sola vez).
  const escenas = document.querySelectorAll(".escena");

  // Avance tipo reels: un punto por escena; se oculta al llegar a la demo.
  const avance = $(".avance");
  const puntos = Array.from(escenas, () => avance.appendChild(document.createElement("i")));
  if ("IntersectionObserver" in self) {
    const vista = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        const k = Array.prototype.indexOf.call(escenas, e.target);
        puntos.forEach((p, j) => p.classList.toggle("on", j === k));
      });
    }, { threshold: 0.6 });
    escenas.forEach((e) => vista.observe(e));
  }
  const cinta = $(".ppt-ribbon");
  const enDemo = () => document.body.classList.toggle("en-demo", cinta.getBoundingClientRect().top < innerHeight / 2);
  addEventListener("scroll", enDemo, { passive: true });
  enDemo();
  if ("IntersectionObserver" in self) {
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("activa"); obs.unobserve(e.target); }
      });
    }, { threshold: 0.45 });
    escenas.forEach((e) => obs.observe(e));
  } else {
    escenas.forEach((e) => e.classList.add("activa"));
  }

  $("#ir-demo").addEventListener("click", () => $(".ppt-ribbon").scrollIntoView({ behavior: "smooth" }));
})();
