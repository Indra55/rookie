"""One Groq pass over the transcript: football jargon a newcomer would trip on. Writes .cache/jargon.draft.json; data/jargon.json is the hand-reviewed version."""
import json

from groq import Groq

from transcribe import ROOT, load_key

MODEL = "openai/gpt-oss-120b"


def main() -> None:
    load_key()
    segs = json.loads((ROOT / "data" / "transcript.json").read_text())
    text = "\n".join(f"[{s['start']}] {s['text']}" for s in segs)
    schema = {"type": "object", "additionalProperties": False, "required": ["items"], "properties": {"items": {"type": "array", "items": {
        "type": "object", "additionalProperties": False, "required": ["videoT", "phrase", "meaning_rookie", "meaning_hinglish"],
        "properties": {"videoT": {"type": "number"}, "phrase": {"type": "string"}, "meaning_rookie": {"type": "string"}, "meaning_hinglish": {"type": "string"}}}}}}
    r = Groq().chat.completions.create(model=MODEL, temperature=0.2, messages=[
        {"role": "system", "content": "You find football jargon and idioms in commentary that someone new to football would not understand. "
         "Only phrases that literally appear in the transcript, with the start time of their line. Skip names, poetry and anything obvious. "
         "meaning_rookie: one plain sentence, max 16 words. meaning_hinglish: the same in casual Roman-script Hindi-English mix, like friends talking. "
         "No em dashes, no emojis. Return 8 to 14 items."},
        {"role": "user", "content": text}],
        response_format={"type": "json_schema", "json_schema": {"name": "jargon", "strict": True, "schema": schema}})
    items = json.loads(r.choices[0].message.content)["items"]
    flat = " ".join(s["text"].lower() for s in segs)
    items = [i for i in items if i["phrase"].lower() in flat]
    (ROOT / ".cache" / "jargon.draft.json").write_text(json.dumps(items, ensure_ascii=False, indent=1))
    for i in items:
        print(i["videoT"], "|", i["phrase"], "|", i["meaning_rookie"], "|", i["meaning_hinglish"])


if __name__ == "__main__":
    main()
