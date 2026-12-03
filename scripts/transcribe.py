"""Transcribe the commentary with Whisper on Groq. Needs GROQ_API_KEY (read from .env.local)."""
import json
import os
import subprocess
import sys
from pathlib import Path

from groq import Groq

ROOT = Path(__file__).resolve().parent.parent
MODEL = "whisper-large-v3-turbo"


def load_key() -> None:
    env = ROOT / ".env.local"
    if env.exists():
        for line in env.read_text().splitlines():
            k, _, v = line.partition("=")
            if k.strip() and v:
                os.environ.setdefault(k.strip(), v.strip().strip("'\""))


def main() -> None:
    load_key()
    video = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "wc2022.mp4"
    audio = ROOT / ".cache" / "audio.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", str(audio)], check=True)
    r = Groq().audio.transcriptions.create(
        file=(audio.name, audio.read_bytes()), model=MODEL, response_format="verbose_json",
        timestamp_granularities=["word", "segment"],
        prompt="Football commentary, 2022 World Cup final, Argentina v France. Messi, Mbappé, Di María, Griezmann, Kolo Muani, Lloris, Otamendi, Montiel.")
    d = r if isinstance(r, dict) else r.model_dump()
    (ROOT / ".cache" / "whisper.json").write_text(json.dumps(d, ensure_ascii=False))
    segs = [{"start": round(s["start"], 2), "end": round(s["end"], 2), "text": s["text"].strip()} for s in d["segments"]
            if s.get("no_speech_prob", 0) < 0.6]
    (ROOT / "data" / "transcript.json").write_text(json.dumps(segs, ensure_ascii=False, indent=0))
    print(d.get("language"), len(segs), "segments", len(d.get("words") or []), "words")
    for s in segs:
        print(s["start"], s["text"])


if __name__ == "__main__":
    main()
