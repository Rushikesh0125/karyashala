"""Records the cast and the whispers with Sarvam. Standard library plus ffmpeg.

  python voices.py          record anything new or changed   (bulbul:v4-flash)
  python voices.py listen   transcribe the clips and compare  (saaras:v4)

The key is read from SARVAM_API_KEY or a local .env file.
"""
import base64, difflib, hashlib, json, os, pathlib, subprocess, sys, tempfile, time, unicodedata, uuid
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent
WEB = ROOT / "web"
SCENE = json.loads((WEB / "scene.json").read_text(encoding="utf-8"))
OUT = WEB / "audio" / SCENE["id"]
MANIFEST = OUT / "manifest.json"

CAST = {
    "baba": {"speaker": "ashok_hi_character", "pace": 0.88, "temperature": 0.8},
    "meera": {"speaker": "kavya_hi_conversational", "pace": 0.95, "temperature": 0.8},
    "wings": {"speaker": "roopa_hi_narration", "pace": 0.95, "temperature": 0.4},
}
# Small changes to delivery for what the moment needs.
FEEL = {"hurt": -0.06, "tender": -0.06, "afraid": -0.08, "sorry": -0.07, "cold": 0.0, "angry": 0.1, "shocked": 0.05}

TRIM = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03"
# Replaces the voice's pitch with noise, which is what a real whisper is.
WHISPER = ("afftfilt=real='hypot(re,im)*cos((random(0)*2-1)*2*3.14)':imag='hypot(re,im)*sin((random(1)*2-1)*2*3.14)'"
           ":win_size=256:overlap=0.75,highpass=f=250")


def key():
    k = os.environ.get("SARVAM_API_KEY", "")
    env = ROOT / ".env"
    if not k and env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            if line.strip().startswith("SARVAM_API_KEY="):
                k = line.split("=", 1)[1].strip().strip("\"'")
    if not k:
        sys.exit("No key found. Copy .env.example to .env and put your Sarvam key in it.")
    return k


def post(path, body, ctype="application/json"):
    data = json.dumps(body).encode() if isinstance(body, dict) else body
    for attempt in range(4):
        req = urllib.request.Request("https://api.sarvam.ai" + path, data, {
            "api-subscription-key": KEY, "Content-Type": ctype, "User-Agent": "the-prompter/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300]
            if e.code in (429, 500, 502, 503) and attempt < 3:
                time.sleep(2 ** attempt * 2)
                continue
            sys.exit(f"Sarvam returned {e.code} for {path}: {detail}")
        except urllib.error.URLError as e:
            if attempt == 3:
                sys.exit(f"Could not reach Sarvam: {e.reason}")
            time.sleep(2 ** attempt)


def clips():
    """Every (name, text, voice, feeling): each line, its cover, and two whispers."""
    for i, line in enumerate(SCENE["lines"]):
        other = next(r for r in SCENE["roles"] if r != line["who"])
        yield f"line_{i}", line["text"], line["who"], line["feel"]
        yield f"cover_{i}", line["cover"], other, "tender"
        yield f"hint_{i}", " ".join(line["text"].split()[:2]).rstrip("।,?!."), "wings", None
        yield f"full_{i}", line["text"], "wings", None


def request(text, voice, feel):
    v = dict(CAST[voice])
    v["pace"] = round(v["pace"] + FEEL.get(feel, 0), 2)
    return {"text": text, "language_code": SCENE["lang"], "model": "bulbul:v4-flash",
            "speech_sample_rate": 24000, "output_audio_codec": "wav", **v}


def record(job):
    name, body, h, whisper = job
    wav = base64.b64decode(post("/text-to-speech", body)["audios"][0])
    out = OUT / f"{name}.mp3"
    chain = f"{TRIM},areverse,{TRIM},areverse," + (WHISPER + "," if whisper else "") + "loudnorm=I=-18:TP=-2"
    with tempfile.TemporaryDirectory() as d:
        src = pathlib.Path(d) / "in.wav"
        src.write_bytes(wav)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", chain,
                        "-ar", "24000", "-ac", "1", "-b:a", "64k", str(out)], check=True)
    dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)],
                         check=True, capture_output=True, text=True).stdout
    return name, {"dur": round(float(dur), 2), "h": h}


def voice():
    OUT.mkdir(parents=True, exist_ok=True)
    man = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    jobs = []
    for name, text, who, feel in clips():
        body = request(text, who, feel)
        h = hashlib.sha256((json.dumps(body, sort_keys=True) + (WHISPER if who == "wings" else "")).encode()).hexdigest()[:12]
        if man.get(name, {}).get("h") != h or not (OUT / f"{name}.mp3").exists():
            jobs.append((name, body, h, who == "wings"))
    with ThreadPoolExecutor(5) as pool:
        for name, entry in pool.map(record, jobs):
            man[name] = entry
            MANIFEST.write_text(json.dumps(man, indent=1), encoding="utf-8")
    print(f"{len(jobs)} new clips, {len(man)} in total")


def norm(t):
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c)[0] in "LMN" and c != "\u093c")


def hear(job):
    name, text = job
    b = uuid.uuid4().hex
    fields = {"model": "saaras:v4", "mode": "verbatim", "language_code": SCENE["lang"]}
    body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
    body += f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode()
    body += (OUT / f"{name}.mp3").read_bytes() + f"\r\n--{b}--\r\n".encode()
    got = post("/speech-to-text", body, f"multipart/form-data; boundary={b}").get("transcript") or ""
    return round(difflib.SequenceMatcher(None, norm(text), norm(got)).ratio(), 2), name, text, got


def listen():
    with ThreadPoolExecutor(5) as pool:
        rows = sorted(pool.map(hear, [(n, t) for n, t, _, _ in clips()]))
    for kind in ("line", "cover", "hint", "full"):
        s = [r[0] for r in rows if r[1].startswith(kind)]
        print(f"{kind}: {sum(s) / len(s):.0%} average match")
    for r in rows:
        if r[0] < 0.85:
            print(*r, sep=" | ")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    KEY = key()
    listen() if sys.argv[1:] == ["listen"] else voice()
