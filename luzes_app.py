"""Webapp local: controle das luzes + assistente no Ollama, tudo sem internet."""

import json
import pathlib
import re
import socket
import subprocess
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import tinytuya

HOME = pathlib.Path.home() / "AppData/Local/hermes"
STATIC = pathlib.Path(__file__).parent
CONF = json.loads((HOME / "luzes.json").read_text(encoding="utf-8"))
UI = (HOME / "scripts/luzes_ui.html").read_text(encoding="utf-8")
OLLAMA = "http://127.0.0.1:11434/api/generate"
MODELO = "qwen3:4b-instruct-2507-q4_K_M"
PORTA = 8090
MANIFEST = json.dumps({
    "name": "Luzes", "short_name": "Luzes", "start_url": "/", "display": "standalone",
    "background_color": "#0b0d12", "theme_color": "#0b0d12",
    "icons": [{"src": "/icon-180.png", "sizes": "180x180", "type": "image/png"},
              {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"}],
})


ADB = pathlib.Path.home() / "tools" / "platform-tools" / "adb.exe"
MIBOX = "192.168.3.8:5555"
TECLAS = {"power": 26, "acordar": 224, "dormir": 223, "home": 3, "back": 4,
          "ok": 23, "up": 19, "down": 20, "left": 21, "right": 22,
          "vol_up": 24, "vol_down": 25}

def adb(*args, timeout=12):
    cmd = [ADB, "-s", MIBOX] + list(args)
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return r.returncode == 0, (r.stdout or "") + (r.stderr or "")
    except Exception as e:
        return False, str(e)


def conecta():
    ok, saida = adb_bruto(["devices"])
    return MIBOX in saida and "offline" not in saida


def adb_bruto(args, timeout=12):
    try:
        r = subprocess.run([ADB] + list(args), capture_output=True, text=True, timeout=timeout)
        return True, (r.stdout or "") + (r.stderr or "")
    except Exception as e:
        return False, str(e)


def mibox(acao):
    if not conecta():
        adb_bruto(["connect", MIBOX])
        for _ in range(3):
            time.sleep(1)
            if conecta():
                break
    if acao == "acordar":
        adb("shell", "input", "keyevent", "224")
        return True
    if acao == "dormir":
        adb("shell", "input", "keyevent", "223")
        return True
    if acao in ("netflix", "youtube"):
        pkg = "com.netflix.ninja/.MainActivity" if acao == "netflix" else "com.google.android.youtube.tv/com.google.android.apps.youtube.tv.activity.ShellActivity"
        ok, _ = adb("shell", "am", "start", "-n", pkg)
        return ok
    tecla = TECLAS.get(acao)
    if not tecla:
        return False
    ok, _ = adb("shell", "input", "keyevent", str(tecla))
    return ok


CENAS = {
    "jantar": [("luz_do_espelho", "on", None), ("luz_do_espelho", "bright", 15),
                  ("luz_do_espelho", "temp", "quente"), ("luz_da_mesa", "off", None),
                  ("luz_do_teto", "on", None), ("luz_do_teto", "bright", 12),
                  ("luz_do_teto", "temp", "quente")],
    "cinema": [("luz_do_espelho", "off", None), ("luz_da_mesa", "off", None),
               ("luz_do_teto", "on", None), ("luz_do_teto", "bright", 8),
               ("luz_do_teto", "temp", "quente")],
    "leitura": [("luz_do_espelho", "on", None), ("luz_do_espelho", "bright", 100),
                ("luz_do_espelho", "temp", "frio"), ("luz_da_mesa", "on", None),
                ("luz_da_mesa", "bright", 100), ("luz_do_teto", "off", None)],
    "tudo": [("luz_do_espelho", "on", None), ("luz_da_mesa", "on", None), ("luz_do_teto", "on", None)],
    "off": [("luz_do_espelho", "off", None), ("luz_da_mesa", "off", None), ("luz_do_teto", "off", None)],
    "frio": [("luz_do_espelho", "temp", 100), ("luz_da_mesa", "temp", 100), ("luz_do_teto", "temp", 100)],
    "quente": [("luz_do_espelho", "temp", 0), ("luz_da_mesa", "temp", 0), ("luz_do_teto", "temp", 0)],
}



def yeelight(ip, metodo, params=None):
    with socket.create_connection((ip, 55443), timeout=4) as s:
        s.settimeout(4)
        s.sendall((json.dumps({"id": 1, "method": metodo, "params": params or []}) + "\r\n").encode())
        return json.loads(s.recv(4096).decode())


def tuya(cfg):
    d = tinytuya.Device(cfg["id"], cfg["ip"], cfg["key"], version=cfg["ver"])
    d.set_socketTimeout(4)
    return d


def ler(nome, cfg):
    if cfg["tipo"] == "yeelight":
        r = yeelight(cfg["ip"], "get_prop",
                     ["power", "bright", "ct", "rgb", "color_mode"]).get("result", [])
        if len(r) < 5:
            return {"on": False, "brilho": 0, "tipo": "yeelight"}
        modo = "cor" if r[4] == "1" else "branco"
        try:
            k = 1000000 / max(1, int(float(r[2])))
        except (ValueError, ZeroDivisionError):
            k = 4000
        temp = int(max(0, min(100, (k - 2700) / (6500 - 2700) * 100)))
        rgb = "#%06x" % int(float(r[3])) if modo == "cor" else None
        return {"on": r[0] == "on", "brilho": int(float(r[1])), "temp": temp,
                "rgb": rgb, "modo": modo, "tipo": "yeelight"}
    dps = tuya(cfg).status().get("dps", {})
    modo = "cor" if dps.get("21") == "colour" else "branco"
    rgb = None
    cor = dps.get("24")
    if isinstance(cor, str) and len(cor) >= 12:
        import colorsys
        hh = int(cor[0:4], 16) / 360.0
        ss = int(cor[4:8], 16) / 1000.0
        vv = int(cor[8:12], 16) / 1000.0
        pr, pg, pb = [int(x * 255) for x in colorsys.hsv_to_rgb(hh, ss, vv)]
        rgb = "#%02x%02x%02x" % (pr, pg, pb)
    return {"on": bool(dps.get("20")), "brilho": int(dps.get("22", 0) / 10),
            "temp": int(dps.get("23", 0) / 10), "rgb": rgb, "modo": modo, "tipo": "tuya"}


def hsv_tuya(r, g, b):
    import colorsys
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return "%04x%04x%04x" % (int(h * 360), int(s * 1000), int(v * 1000))


def aplicar(nome, acao, valor=None):
    cfg = CONF[nome]
    if acao == "modo":
        eh_cor = (valor == "cor")
        if cfg["tipo"] == "yeelight":
            if eh_cor:
                yeelight(cfg["ip"], "set_rgb", [16744448, "smooth", 300])
            else:
                yeelight(cfg["ip"], "set_ct_abx", [4000, "smooth", 300])
        else:
            tuya(cfg).set_value(21, "colour" if eh_cor else "white")
        return
    if isinstance(valor, str) and valor in ("frio", "quente") and acao == "temp":
        valor = 100 if valor == "frio" else 0
    if cfg["tipo"] == "yeelight":
        ip = cfg["ip"]
        if acao == "on":
            yeelight(ip, "set_power", ["on", "smooth", 400])
        elif acao == "off":
            yeelight(ip, "set_power", ["off", "smooth", 400])
        elif acao == "bright":
            yeelight(ip, "set_bright", [max(1, int(valor)), "smooth", 400])
        elif acao == "temp":
            kelvin = int(2700 + (float(valor) / 100) * (6500 - 2700))
            yeelight(ip, "set_ct_abx", [kelvin, "smooth", 400])
        elif acao == "rgb":
            if isinstance(valor, str):
                h = valor.strip().lstrip("#")
                r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
            else:
                r, g, b = valor
            yeelight(ip, "set_power", ["on", "smooth", 100])
            yeelight(ip, "set_rgb", [(r << 16) + (g << 8) + b, "smooth", 400])
        return nome + ": " + acao
    d = tuya(cfg)
    if acao == "on":
        d.set_value(20, True)
    elif acao == "off":
        d.set_value(20, False)
    elif acao == "bright":
        d.set_value(20, True)
        d.set_value(22, max(10, int(valor) * 10))
    elif acao == "temp":
        d.set_value(20, True)
        d.set_value(21, "white")
        d.set_value(23, int(float(valor)) * 10)
    elif acao == "rgb":
        if isinstance(valor, str):
            h = valor.strip().lstrip("#")
            r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        else:
            r, g, b = valor
        d.set_value(20, True)
        d.set_value(21, "colour")
        d.set_value(24, hsv_tuya(int(r), int(g), int(b)))
    return nome + ": " + acao


CORES_TEXTO = {
    "verde": (26, 199, 89), "azul": (47, 111, 237), "vermelho": (255, 59, 48),
    "roxo": (175, 82, 222), "branco": (255, 255, 255), "amarelo": (255, 214, 10),
    "laranja": (255, 122, 26), "rosa": (255, 105, 180),
}

PALAVRAS_CENA = [
    (("jantar", "encontro", "vinho", "jantar a dois"), "jantar"),
    (("cinema", "filme", "serie", "pipoca"), "cinema"),
    (("leitura", "ler ", "estudar", "estudo", "trabalhar", "foco"), "leitura"),
    (("apagar tudo", "desligar tudo", "todas apagadas", "dormir"), "off"),
]


def cena_por_texto(texto):
    baixo = texto.lower()
    for palavras, cena in PALAVRAS_CENA:
        if any(p in baixo for p in palavras):
            return cena
    return None


def regras(texto):
    baixo = texto.lower()
    alvos = [k for k in CONF if k.split("_")[-1] in baixo]
    if "tudo" in baixo or "todas" in baixo or "ambiente" in baixo:
        alvos = list(CONF)
    if not alvos:
        alvos = list(CONF)
    for nome, rgb in CORES_TEXTO.items():
        if nome in baixo:
            lista = [{"dispositivo": k, "acao": "on", "valor": None} for k in alvos]
            lista += [{"dispositivo": k, "acao": "rgb", "valor": list(rgb)} for k in alvos]
            return lista
    if "apaga" in baixo or "desliga" in baixo:
        return [{"dispositivo": k, "acao": "off", "valor": None} for k in alvos]
    if "liga" in baixo or "acende" in baixo:
        return [{"dispositivo": k, "acao": "on", "valor": None} for k in alvos]
    m = re.search(r"(\d{1,3})\s*%?", baixo)
    if m and ("brilho" in baixo or "%" in baixo or "percent" in baixo):
        v = max(1, min(100, int(m.group(1))))
        return [{"dispositivo": k, "acao": "bright", "valor": v} for k in alvos]
    if "quente" in baixo:
        return [{"dispositivo": k, "acao": "temp", "valor": 0} for k in alvos]
    if "frio" in baixo or "fria" in baixo:
        return [{"dispositivo": k, "acao": "temp", "valor": 100} for k in alvos]
    return []


PROMPT = (
    "Voce controla as lampadas de um apartamento: luz_do_espelho, luz_da_mesa, luz_do_teto. "
    "Acoes validas: on, off, bright (0-100), temp (0=quente,100=frio), rgb (lista [r,g,b]). "
    "Cenas: jantar, cinema, leitura, tudo, off. "
    "Responda SOMENTE JSON: {\"cena\":\"nome\"} ou {\"acoes\":[...]}. "
    "Nunca ligue todas sem o pedido dizer. Pedido: "
)

GITHUB_MODELS = "https://models.github.ai/inference/chat/completions"
MODELO_COPILOT = "openai/gpt-4.1-mini"
TOKEN_GITHUB = pathlib.Path.home() / "AppData/Local/hermes/github-token.txt"


def _token():
    try:
        return TOKEN_GITHUB.read_text(encoding="utf-8").strip()
    except Exception:
        return ""


def _extrai(saida):
    m = re.search(r"\{.*\}", saida or "", re.S)
    if not m:
        return None
    try:
        obj = json.loads(m.group(0))
    except Exception:
        return None
    if "cena" in obj:
        return {"cena": obj["cena"]}
    if "acoes" in obj:
        return {"acoes": obj.get("acoes", [])}
    return None


def pensar_copilot(texto):
    tok = _token()
    if not tok:
        raise RuntimeError("sem token")
    corpo = json.dumps({
        "model": MODELO_COPILOT,
        "messages": [{"role": "system", "content": PROMPT},
                     {"role": "user", "content": texto}],
        "temperature": 0, "max_tokens": 200,
    }).encode()
    req = urllib.request.Request(GITHUB_MODELS, data=corpo, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + tok})
    with urllib.request.urlopen(req, timeout=25) as r:
        bruto = r.read().decode("utf-8", "replace")
    try:
        dados = json.loads(bruto)
        texto = dados["choices"][0]["message"]["content"]
    except Exception:
        texto = bruto
    return _extrai(texto)


def pensar_ollama(texto):
    corpo = json.dumps({"model": MODELO, "prompt": PROMPT + texto, "stream": False,
                        "options": {"temperature": 0}}).encode()
    req = urllib.request.Request(OLLAMA, data=corpo, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        saida = json.loads(r.read().decode()).get("response", "")
    return _extrai(saida)


def pensar(texto):
    try:
        plano = pensar_copilot(texto)
        if plano:
            return plano, "copilot"
    except Exception:
        pass
    try:
        plano = pensar_ollama(texto)
        if plano:
            return plano, "ollama"
    except Exception:
        pass
    return None, "regras"


def aplicar_cena(nome):
    feito = []
    for dev, acao, valor in CENAS.get(nome, []):
        feito.append(aplicar(dev, acao, valor))
    return feito


class Servidor(ThreadingHTTPServer):
    allow_reuse_address = False



_CACHE = {"t": 0, "d": {}}


def status_rapido():
    import concurrent.futures
    import time as _t
    if _t.time() - _CACHE["t"] < 1.0 and _CACHE["d"]:
        return _CACHE["d"]
    d = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futuros = {ex.submit(ler, k, c): k for k, c in CONF.items()}
        for f in concurrent.futures.as_completed(futuros, timeout=8):
            k = futuros[f]
            try:
                d[k] = f.result()
            except Exception:
                d[k] = {"on": False, "brilho": 0, "temp": 50, "rgb": None, "modo": "branco", "tipo": CONF[k]["tipo"]}
    if len(d) == len(CONF):
        _CACHE["t"] = _t.time()
        _CACHE["d"] = d
    return d


class Handler(BaseHTTPRequestHandler):
    def _envia(self, codigo, corpo, tipo="application/json"):
        dados = corpo.encode() if isinstance(corpo, str) else corpo
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def _arquivo(self, nome, tipo):
        caminho = HOME / "scripts" / nome
        if caminho.exists():
            self._envia(200, caminho.read_bytes(), tipo)
        else:
            self._envia(404, "{}")

    def enviar(self, codigo, caminho, tipo):
        try:
            dados = pathlib.Path(caminho).read_bytes()
        except OSError:
            self.send_error(404); return
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(dados)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(dados)

    def do_GET(self):
        if self.path.startswith("/api/status"):
            self._envia(200, json.dumps(status_rapido()))
        elif self.path.startswith("/manifest"):
            self._envia(200, MANIFEST, "application/manifest+json")
        elif self.path.startswith("/icon-180"):
            self._arquivo("icon-180.png", "image/png")
        elif self.path.startswith("/icon-512"):
            self._arquivo("icon-512.png", "image/png")
        elif self.path.startswith("/app.js"):
            self._arquivo("app.js", "application/javascript; charset=utf-8")
        elif self.path.startswith("/app.css"):
            self._arquivo("app.css", "text/css; charset=utf-8")
        else:
            self._envia(200, UI, "text/html; charset=utf-8")

    def do_POST(self):
        tam = int(self.headers.get("Content-Length", 0))
        dados = json.loads(self.rfile.read(tam) or b"{}")
        if self.path.startswith("/api/status"):
            self._envia(200, json.dumps(status_rapido()))
            return
        if self.path.startswith("/api/acao"):
            try:
                aplicar(dados["dispositivo"], dados["acao"], dados.get("valor"))
                _CACHE["t"] = 0
                self._envia(200, json.dumps({"ok": True}))
            except Exception as e:
                self._envia(200, json.dumps({"ok": False, "erro": str(e)[:120]}))
            return
        if self.path.startswith("/api/mibox"):
            ok = mibox(dados.get("acao", ""))
            self._envia(200, json.dumps({"ok": ok}))
            return
        if self.path.startswith("/api/cena"):
            nome = dados["nome"]
            feito = aplicar_cena(nome)
            self._envia(200, json.dumps({"ok": True, "acoes": feito}))
            return
        if self.path.startswith("/api/chat"):
            texto = dados.get("texto", "")
            cena = cena_por_texto(texto)
            if cena:
                aplicar_cena(cena)
                self._envia(200, json.dumps({"resposta": "cena " + cena, "acoes": {"cena": cena}, "modelo": "regras"}))
                return
            rapidas = regras(texto)
            if rapidas:
                feito = [aplicar(a["dispositivo"], a["acao"], a.get("valor")) for a in rapidas]
                self._envia(200, json.dumps({"resposta": "; ".join(str(x) for x in feito), "acoes": rapidas, "modelo": "regras"}))
                return
            plano, modelo = pensar(texto)
            if plano and plano.get("cena"):
                feito = aplicar_cena(plano["cena"])
                self._envia(200, json.dumps({"resposta": "cena " + plano["cena"], "acoes": plano, "modelo": modelo}))
                return
            acoes = (plano or {}).get("acoes") or regras(texto)
            feito = [aplicar(a["dispositivo"], a["acao"], a.get("valor")) for a in acoes if a.get("dispositivo") in CONF]
            self._envia(200, json.dumps({"resposta": "; ".join(str(x) for x in feito) or "nao entendi", "acoes": acoes, "modelo": modelo}))
            return
        self._envia(404, json.dumps({"erro": "rota"}))


if __name__ == "__main__":
    import traceback

    log = HOME / "luzes_app.log"
    try:
        log.write_text("subiu na porta " + str(PORTA), encoding="utf-8")
        Servidor(("0.0.0.0", PORTA), Handler).serve_forever()
    except Exception:
        log.write_text(traceback.format_exc(), encoding="utf-8")
