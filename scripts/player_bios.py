"""Draft one 'why fans care' line per player with Groq. The output is a DRAFT: data/players.json is reviewed by hand."""
import json

from groq import Groq

from transcribe import ROOT, load_key

MODEL = "openai/gpt-oss-120b"


def main() -> None:
    load_key()
    squad = json.loads((ROOT / "data" / "lineups.json").read_text())
    roster = "\n".join(f'{p["id"]}: {p["name"]}, {p["team"]}, #{p["number"]}, {p["position"]}, {"starter" if p["starter"] else "sub"}' for p in squad)
    schema = {"type": "object", "additionalProperties": False, "required": ["players"], "properties": {"players": {"type": "array", "items": {
        "type": "object", "additionalProperties": False, "required": ["id", "en", "hi"],
        "properties": {"id": {"type": "integer"}, "en": {"type": "string"}, "hi": {"type": "string"}}}}}}
    r = Groq().chat.completions.create(model=MODEL, temperature=0.2, max_completion_tokens=12000, reasoning_effort="low", messages=[
        {"role": "system", "content": "For each player in the 2022 World Cup final, write why fans care, in one sentence of at most 18 words, as of the morning of the final (18 Dec 2022). "
         "Only widely known, certain facts: role in the team, club in 2022, famous past achievements. Never mention anything that happened in the final itself. If unsure, keep it generic. "
         "en: plain English for someone new to football. hi: the same in casual Roman-script Hinglish. No em dashes, no emojis."},
        {"role": "user", "content": roster}],
        response_format={"type": "json_schema", "json_schema": {"name": "bios", "strict": True, "schema": schema}})
    out = {str(p["id"]): {"en": p["en"], "hi": p["hi"]} for p in json.loads(r.choices[0].message.content)["players"]}
    (ROOT / ".cache" / "players.draft.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    names = {str(p["id"]): p["name"] for p in squad}
    for k, v in out.items():
        print(k, names.get(k), "|", v["en"], "|", v["hi"])


if __name__ == "__main__":
    main()
