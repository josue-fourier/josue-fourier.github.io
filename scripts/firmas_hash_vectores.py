"""Vectores de prueba para la demo de firmas basadas en hash (static/portfolio/demos/firmas-hash).

Corre el código Python original del proyecto TEL252 con una fuente de azar fija y guarda lo que
debe producir la traducción a JavaScript. También exporta los trozos de código que muestra el
visor de la demo.

Uso: python firmas_hash_vectores.py RUTA/Proyecto/codigo
  -> scripts/firmas_hash_vectores.json y static/portfolio/demos/firmas-hash/fuente.json
"""
import hashlib
import json
import os
import sys
from pathlib import Path

codigo = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(codigo))
import demo_web  # noqa: E402  (código del visor; importa lamport y merkle_wots)
from lamport import Lamport, ataque_reutilizacion_lamport  # noqa: E402
from merkle_wots import H, MerkleTree, WOTS  # noqa: E402

AQUI = Path(__file__).resolve().parent
FUENTE = AQUI.parent / "djangoPortfolio/static/portfolio/demos/firmas-hash/fuente.json"
FUENTE.write_text(json.dumps(demo_web.SESSION.get_source_snippets(), ensure_ascii=False))

contador = 0


def urandom_fijo(n: int) -> bytes:
    """Azar determinista; scripts/test_firmas_hash.js usa la misma regla."""
    global contador
    contador += 1
    assert n == 32
    return hashlib.sha256(b"tel252-vector" + contador.to_bytes(4, "big")).digest()


os.urandom = urandom_fijo  # lamport y merkle_wots llaman a os.urandom
hx = lambda b: H(b).hex()  # noqa: E731
MSG = "Contrato digital TEL252".encode()
v = {"sha256": {m: hashlib.sha256(m.encode()).hexdigest() for m in ["", "abc", "x" * 1000]}}

lam = Lamport()
sk, pk = lam.keygen()
sig = lam.sign(sk, MSG)
v["lamport"] = {"sk": hx(sk), "pk": hx(pk), "sig": hx(sig), "ok": lam.verify(pk, MSG, sig),
                "alterado": lam.verify(pk, MSG + b"!", sig)}

v["wots"] = {}
for w in (4, 16, 256):
    wots = WOTS(w)
    sk, pk = wots.keygen()
    sig = wots.sign(sk, MSG)
    v["wots"][str(w)] = {"l1": wots.l1, "l2": wots.l2, "l": wots.l, "digitos": wots._get_digits(H(MSG)),
                         "pk": pk.hex(), "sig": hx(sig), "ok": wots.verify(pk, MSG, sig),
                         "alterado": wots.verify(pk, MSG + b"!", sig)}

arbol = MerkleTree(h=4, w=16)
firmas = [arbol.sign(f"Transacción #{i}".encode()) for i in range(1, 17)]
try:
    arbol.sign(b"Transaccion #17")
    error17 = None
except ValueError as exc:
    error17 = str(exc)
v["merkle"] = {"root": arbol.root.hex(), "firmas": [hx(f) for f in firmas],
               "ok": all(MerkleTree.verify(arbol.root, f"Transacción #{i}".encode(), f) for i, f in enumerate(firmas, 1)),
               "alterado": MerkleTree.verify(arbol.root, b"otro", firmas[0]), "error17": error17}

sk, pk = lam.keygen()
pares = [(m, lam.sign(sk, m)) for m in (f"Pago autorizado #{i}".encode() for i in range(1, 7))]
r = ataque_reutilizacion_lamport(pk, pares)
v["ataque"] = {"mensaje_falso": r["mensaje_falso"].decode(), "firma_falsa": hx(r["firma_falsa"]),
               "acepta": lam.verify(pk, r["mensaje_falso"], r["firma_falsa"]),
               **{k: r[k] for k in ("k", "bits_fijos", "bits_fijos_esperados", "intentos", "intentos_esperados_dado_fijos",
                                    "intentos_esperados_teoricos", "secretos_revelados", "historial_bits_fijos")}}
v["llamadas_azar"] = contador

(AQUI / "firmas_hash_vectores.json").write_text(json.dumps(v, indent=1, ensure_ascii=False))
print(json.dumps(v["ataque"], ensure_ascii=False), v["llamadas_azar"])
