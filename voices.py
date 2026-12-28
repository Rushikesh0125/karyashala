"""Records the cast and the whispers with Sarvam. Standard library plus ffmpeg.

  python voices.py [scene ...]          record anything new or changed   (bulbul:v4-flash)
  python voices.py listen [scene ...]   transcribe the clips and compare  (saaras:v4)

No scene names means all of them.

The key is read from SARVAM_API_KEY or a local .env file.
"""
import base64, difflib, hashlib, json, os, pathlib, subprocess, sys, tempfile, time, unicodedata, uuid
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent
WEB = ROOT / "web"
SCENES = WEB / "scenes"
load = lambda p: json.loads(p.read_text(encoding="utf-8"))

# Small changes to delivery for what the moment needs.
FEEL = {"hurt": -0.06, "tender": -0.06, "afraid": -0.08, "sorry": -0.07, "cold": 0.0, "angry": 0.1, "shocked": 0.05, "playful": 0.03}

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
                time.sleep(20 if e.code == 429 else 2 ** attempt * 2)  # the limit is per minute
                continue
            sys.exit(f"Sarvam returned {e.code} for {path}: {detail}")
        except urllib.error.URLError as e:
            if attempt == 3:
                sys.exit(f"Could not reach Sarvam: {e.reason}")
            time.sleep(2 ** attempt)


def hint(text):
    """The first words of a line: enough to jog a memory without giving it away."""
    words = text.split()
    return " ".join(words[:2 if len(words) > 3 else 1]).rstrip("।.,?!")


def clips(SCENE):
    """Every (name, text, voice, feeling): each line, its cover, and two whispers."""
    for i, line in enumerate(SCENE["lines"]):
        other = next(r for r in SCENE["roles"] if r != line["who"])
        yield f"line_{i}", line["text"], line["who"], line["feel"]
        yield f"cover_{i}", line["cover"], other, "tender"
        yield f"hint_{i}", hint(line["text"]), "wings", None
        yield f"full_{i}", line["text"], "wings", None


def request(SCENE, text, voice, feel):
    v = dict(SCENE["cast"][voice])
    v["pace"] = round(v["pace"] + FEEL.get(feel, 0), 2)
    return {"text": text, "language_code": SCENE["lang"], "model": "bulbul:v4-flash",
            "speech_sample_rate": 24000, "output_audio_codec": "wav", **v}


def record(job):
    OUT, name, body, h, whisper = job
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
    return OUT, name, {"dur": round(float(dur), 2), "h": h}


def voice(scenes):
    mans, jobs = {}, []
    for S in scenes:
        out = WEB / "audio" / S["id"]
        out.mkdir(parents=True, exist_ok=True)
        man = mans[out] = load(out / "manifest.json") if (out / "manifest.json").exists() else {}
        for name, text, who, feel in clips(S):
            body = request(S, text, who, feel)
            h = hashlib.sha256((json.dumps(body, sort_keys=True) + (WHISPER if who == "wings" else "")).encode()).hexdigest()[:12]
            if man.get(name, {}).get("h") != h or not (out / f"{name}.mp3").exists():
                jobs.append((out, name, body, h, who == "wings"))
    with ThreadPoolExecutor(5) as pool:
        for out, name, entry in pool.map(record, jobs):
            mans[out][name] = entry
            (out / "manifest.json").write_text(json.dumps(mans[out], indent=1), encoding="utf-8")
    print(f"{len(jobs)} new clips, {sum(map(len, mans.values()))} in total")


def norm(t):
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c)[0] in "LMN" and c not in "\u093c\u09bc")


def hear(job):
    SCENE, name, text = job
    b = uuid.uuid4().hex
    fields = {"model": "saaras:v4", "mode": "verbatim", "language_code": SCENE["lang"]}
    body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items())
    body += f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="a.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode()
    body += (WEB / "audio" / SCENE["id"] / f"{name}.mp3").read_bytes() + f"\r\n--{b}--\r\n".encode()
    got = post("/speech-to-text", body, f"multipart/form-data; boundary={b}").get("transcript") or ""
    return round(difflib.SequenceMatcher(None, norm(text), norm(got)).ratio(), 2), f"{SCENE['id']}/{name}", text, got


def listen(scenes):
    jobs = [(S, n, x) for S in scenes for n, x, _, _ in clips(S)]
    with ThreadPoolExecutor(2) as pool:
        rows = sorted(pool.map(hear, jobs))
    for S in scenes:
        s = [r[0] for r in rows if r[1].startswith(S["id"] + "/")]
        print(f"{S['language']}: {sum(s) / len(s):.0%} average match")
    for r in rows:
        if r[0] < 0.8:
            print(*r, sep=" | ")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    KEY = key()
    args = sys.argv[1:]
    check = args[:1] == ["listen"]
    chosen = args[check:] or load(SCENES / "index.json")
    (listen if check else voice)([load(SCENES / f"{i}.json") for i in chosen])
