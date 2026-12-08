#!/usr/bin/env python3
"""Reelsmith planner for claude.ai: ideas, formats, block limits, and a
reel.json validator. A port of scripts/reel.ts (plan side only; rendering
needs a Reelsmith checkout with Claude Code). Data lives in ../data and is
copied from the repo by scripts/build-skill.sh, so both stay in step.

  python3 scripts/reel.py formats | format <id> | blocks [type] | hooks
  python3 scripts/reel.py ideas [--niche x] [--format y] [--hook z] [--q words] [--platform p] [--seed s] [--limit n]
  python3 scripts/reel.py idea <idea-id>
  python3 scripts/reel.py new <format> [--idea <idea-id>] [--out reel.json]
  python3 scripts/reel.py check <reel.json>
"""
import json
import random
from decimal import ROUND_HALF_UP, Decimal
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


SPEC = load("blocks.json")
FORMATS = load("formats.json")["formats"]
HOOKS_DOC = load("hooks.json")
HOOKS = HOOKS_DOC["hooks"]
DATA_SLOTS = set(HOOKS_DOC["dataSlots"])
NICHES_DOC = load("niches.json")
NICHES = NICHES_DOC["niches"]
SLOT_FORMATS = NICHES_DOC.get("slotFormats", {})
BLOCKS = SPEC["blocks"]
DESTINATIONS = SPEC["destinations"]
OVERLAP = 0.25
FRAME0_OK = ["hook", "title", "text", "stat", "item", "quote", "poster", "quiz", "cta"]
HERO_TYPES = ["stat", "poster", "race", "quiz", "bars", "kpis", "chart", "breakdown", "tiers"]
DATA_BLOCKS = ["stat", "bars", "race", "kpis", "poster", "chart", "breakdown"]

# ------------------------------------------------------------------ args

argv = sys.argv[1:]
cmd = argv[0] if argv else "help"
VALUED = {"--niche", "--format", "--hook", "--q", "--platform", "--seed", "--limit", "--idea", "--out"}
positional = []
i = 1
while i < len(argv):
    if argv[i] in VALUED:
        i += 2
        continue
    if not argv[i].startswith("--"):
        positional.append(argv[i])
    i += 1


def flag(name):
    k = f"--{name}"
    return argv[argv.index(k) + 1] if k in argv and argv.index(k) + 1 < len(argv) else None


def die(msg):
    print(f"error: {msg}", file=sys.stderr)
    sys.exit(1)


# ------------------------------------------------------------------ ideas


def slots_of(t):
    return re.findall(r"\{(\w+)\}", t)


def fill(t, slots):
    s = re.sub(r"\{(\w+)\}", lambda m: slots.get(m.group(1), "{" + m.group(1) + "}"), t)
    return re.sub(r'^(["“]?)([a-z])', lambda m: m.group(1) + m.group(2).upper(), s)


def build_ideas():
    by_id = {f["id"]: f for f in FORMATS}
    out = []
    for n in NICHES:
        for a in n["angles"]:
            slots = {"topic": a["title"], **a["slots"]}
            fits = list(dict.fromkeys(a["formats"] + [f for k in a["slots"] for f in SLOT_FORMATS.get(k, [])]))
            for fid in fits:
                f = by_id.get(fid)
                if not f or not f["express"]:
                    continue
                for h in HOOKS:
                    if fid not in h["formats"] and h["id"] not in f["hooks"]:
                        continue
                    if not all(s in DATA_SLOTS or s in slots for s in slots_of(h["template"])):
                        continue
                    out.append({
                        "id": f'{a["id"]}.{fid}.{h["id"]}',
                        "niche": n["id"], "nicheName": n["name"], "angle": a["id"], "angleTitle": a["title"],
                        "format": fid, "hook": h["id"], "line": fill(h["template"], slots), "platforms": f["platforms"],
                    })
    return out


IDEAS = build_ideas()


def find_ideas():
    words = (flag("q") or "").lower().split()
    niche = flag("niche")
    xs = [i for i in IDEAS
          if (not niche or i["niche"] == niche or niche.lower() in i["nicheName"].lower())
          and (not flag("format") or i["format"] == flag("format"))
          and (not flag("hook") or i["hook"] == flag("hook"))
          and (not flag("platform") or flag("platform") in i["platforms"])
          and all(w in f'{i["line"]} {i["angleTitle"]} {i["nicheName"]}'.lower() for w in words)]
    total = len(xs)
    if flag("seed"):
        random.Random(flag("seed")).shuffle(xs)
    else:
        seen, first, rest = set(), [], []
        for i in xs:
            key = (i["angle"], i["format"])
            (rest if key in seen else first).append(i)
            seen.add(key)
        xs = first + rest
    return xs[: int(flag("limit") or 10)], total


def idea_brief(i):
    f = next(x for x in FORMATS if x["id"] == i["format"])
    blanks = [s for s in slots_of(i["line"]) if s in DATA_SLOTS]
    fillnote = f'  (fill {", ".join("{" + b + "}" for b in blanks)} with a sourced number)' if blanks else ""
    return "\n".join([
        f'idea {i["id"]}',
        f'  {i["nicheName"]} · {i["angleTitle"]}',
        f'  format {f["id"]} ({f["title"]}), {f["length"]}, {", ".join(f["platforms"])}: {" > ".join(f["scenes"])}',
        f'  hook line: "{i["line"]}"{fillnote}',
        f'  start: python3 scripts/reel.py new {f["id"]} --idea {i["id"]}',
        "  rules: every number sourced (sources[]) or exampleData: true; write a fresh angle (YouTube and Instagram demote templated, mass-produced videos).",
    ])


# ------------------------------------------------------------------ validate


def type_ok(f, v):
    t = f["type"]
    if t == "string":
        return isinstance(v, str)
    if t == "number":
        return isinstance(v, (int, float)) and not isinstance(v, bool)
    if t == "integer":
        return isinstance(v, int) and not isinstance(v, bool)
    if t == "boolean":
        return isinstance(v, bool)
    if t == "enum":
        return isinstance(v, str) and v in f.get("values", [])
    if t == "words":
        return isinstance(v, str) or (isinstance(v, list) and all(isinstance(x, str) for x in v))
    if t == "string[]":
        return isinstance(v, list) and all(isinstance(x, str) for x in v)
    if t == "number[]":
        return isinstance(v, list) and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v)
    if t == "object[]":
        return isinstance(v, list) and all(isinstance(x, dict) for x in v)
    if t == "object":
        return isinstance(v, dict)
    return True


def check_fields(fields, obj, path, out, extra=()):
    for k in obj:
        if k not in fields and k not in extra:
            out.append(("error", f"{path}.{k}", f'unknown field; allowed: {", ".join(list(fields) + list(extra))}'))
    for k, f in fields.items():
        v = obj.get(k)
        p = f"{path}.{k}"
        if v is None:
            if f.get("required"):
                out.append(("error", p, f'required ({f["type"]}{": " + f["hint"] if f.get("hint") else ""})'))
            continue
        if not type_ok(f, v):
            want = "one of " + " | ".join(f["values"]) if f["type"] == "enum" else f["type"]
            out.append(("error", p, f"must be {want}, got {json.dumps(v)[:40]}"))
            continue
        mx = f.get("max")
        if f["type"] == "string" and mx and len(v) > mx:
            out.append(("error", p, f'{len(v)} chars > {mx}; cut {len(v) - mx} ("{v[:40]}")'))
        if f["type"] == "words" and isinstance(v, list) and mx and len(v) > mx:
            out.append(("error", p, f"{len(v)} words > {mx}; one accent that means something"))
        if f["type"].endswith("[]"):
            if f.get("min") and len(v) < f["min"]:
                out.append(("error", p, f'{len(v)} items < {f["min"]} minimum'))
            if mx and len(v) > mx:
                out.append(("error", p, f"{len(v)} items > {mx}; split into two scenes"))
            im = f.get("itemMax")
            if im:
                for j, x in enumerate(v):
                    if isinstance(x, str) and len(x) > im:
                        out.append(("error", f"{p}[{j}]", f'{len(x)} chars > {im}; cut {len(x) - im} ("{x[:40]}")'))
            if f["type"] == "object[]" and f.get("fields"):
                for j, x in enumerate(v):
                    check_fields(f["fields"], x, f"{p}[{j}]", out)
        if f["type"] == "object" and f.get("fields"):
            check_fields(f["fields"], v, p, out)


def bare(w):
    return re.sub(r"[^\w]|_", "", w)


def semantic(s, p, out):
    acc = s.get("accent")
    lst = acc if isinstance(acc, list) else [acc] if isinstance(acc, str) else []
    text = s.get("text") if s["type"] in ("quote", "title", "hook", "text") else None
    words = [bare(w) for w in text.split()] if isinstance(text, str) else []
    for a in lst:
        if bare(a) not in words:
            out.append(("warn", f"{p}.accent", f"\"{a}\" is not a word of text; it won't be coloured"))
    if s["type"] == "quiz" and isinstance(s.get("answer"), int):
        n = len(s.get("options") or [])
        if not 0 <= s["answer"] < n:
            out.append(("error", f"{p}.answer", f'answer {s["answer"]} is not an option index (0..{n - 1})'))
    if s["type"] == "race":
        steps = len(s.get("steps") or [])
        for j, x in enumerate(s.get("series") or []):
            if len(x.get("values") or []) != steps:
                out.append(("error", f"{p}.series[{j}].values", f'{len(x.get("values") or [])} values for {steps} steps'))
    if s["type"] == "stat" and isinstance(s.get("value"), (int, float)) and s["value"] < 0:
        out.append(("error", f"{p}.value", "negative numbers are not supported; put the sign in prefix"))


def at(obj, path):
    cur = [obj]
    for key in path.split("."):
        nxt = []
        for c in cur:
            for x in c if isinstance(c, list) else [c]:
                if isinstance(x, dict):
                    nxt.append(x.get(key))
        cur = nxt
    flat = []
    for x in cur:
        flat.extend(x if isinstance(x, list) else [x])
    return [x for x in flat if x is not None]


def scene_seconds(s, last):
    if isinstance(s.get("seconds"), (int, float)) and s["seconds"] > 0:
        return s["seconds"]
    t = BLOCKS[s["type"]]["timing"]
    n = sum(len(str(v).split()) for p in t.get("read", []) for v in at(s, p))
    hold = 1 + max(0, n - 3) * 0.25
    if last:
        hold = max(hold, 2)
    sec = t["enter"] + hold + t.get("fixed", 0)
    if t.get("perItem"):
        sec += t["perItem"] * max([len(at(s, p)) for p in t.get("items", ["items", "events"])] + [0])
    if t.get("perChar") and t.get("chars"):
        sec += t["perChar"] * len(str(s.get(t["chars"], "")))
    if t.get("perStep"):
        sec += (s.get("stepSec") or 1) * len(at(s, "steps"))
    if t.get("countdown"):
        sec += s.get(t["countdown"], 3)
    if last:
        sec += 0.6
    return round2(max(t["min"], sec))


def round2(x):
    return float(Decimal(x * 100).quantize(Decimal("1"), ROUND_HALF_UP)) / 100


def fixed(x, places=1):
    """Format like JavaScript's toFixed (exact binary value, ties away from zero), so totals match `reel check`."""
    return str(Decimal(x).quantize(Decimal(1).scaleb(-places), ROUND_HALF_UP))


def plan_starts(durs):
    """Beat starts as the TS planner computes them: running sum, each start rounded to 0.01 s."""
    starts, start = [], 0.0
    for d in durs:
        starts.append(round2(start))
        start += d - OVERLAP
    return starts


def scene_ids(reel):
    seen, out = {}, []
    for s in reel["scenes"]:
        if s.get("id"):
            out.append(s["id"])
            continue
        seen[s["type"]] = seen.get(s["type"], 0) + 1
        out.append(s["type"] if seen[s["type"]] == 1 else f'{s["type"]}-{seen[s["type"]]}')
    return out


def hero_index(reel):
    sc = reel["scenes"]
    for i, s in enumerate(sc):
        if s.get("hero"):
            return i
    for i, s in enumerate(sc):
        if i > 0 and s["type"] in HERO_TYPES:
            return i
    return min(1, len(sc) - 1)


def validate(reel):
    out = []
    if not isinstance(reel, dict):
        return [("error", "$", "not a JSON object")]
    top = dict(SPEC["reel"]["fields"])
    top["scenes"] = {"type": "object[]"}
    rest = {k: v for k, v in reel.items() if k != "scenes"}
    rest["scenes"] = reel.get("scenes") or []
    check_fields(top, rest, "$", out, ["$schema"])
    scenes = reel.get("scenes") or []
    if len(scenes) < 2:
        out.append(("error", "$.scenes", "needs at least 2 scenes (hook ... cta)"))
    if len(scenes) > 14:
        out.append(("error", "$.scenes", f"{len(scenes)} scenes > 14; make two videos"))
    if reel.get("format") and reel["format"] not in [f["id"] for f in FORMATS]:
        out.append(("warn", "$.format", f'unknown format "{reel["format"]}" (see formats)'))
    for i, s in enumerate(scenes):
        p = f"$.scenes[{i}]"
        if not isinstance(s, dict):
            out.append(("error", p, "scene must be an object"))
            continue
        if s.get("type") not in BLOCKS:
            out.append(("error", f"{p}.type", f'unknown block "{s.get("type")}"; one of {", ".join(BLOCKS)}'))
            continue
        check_fields({**SPEC["common"], **BLOCKS[s["type"]]["fields"]}, {k: v for k, v in s.items() if k != "type"}, p, out)
        semantic(s, p, out)
        if "id" in s and not re.match(r"^[a-z][a-z0-9-]*$", str(s["id"])):
            out.append(("error", f"{p}.id", "kebab-case only"))
    if any(x[0] == "error" for x in out):
        return out, None
    ids = scene_ids(reel)
    dup = next((x for j, x in enumerate(ids) if x in ids[:j]), None)
    if dup:
        out.append(("error", "$.scenes", f'duplicate scene id "{dup}"'))
    if sum(1 for s in scenes if s.get("hero")) > 1:
        out.append(("error", "$.scenes", "more than one hero scene (one hero moment per video)"))
    if scenes[0]["type"] not in FRAME0_OK:
        out.append(("warn", "$.scenes[0]", f'{scenes[0]["type"]} is not readable on frame 0 (the feed thumbnail); open on hook, title, text, stat...'))
    if scenes[-1]["type"] != "cta" and "web-loop" not in (reel.get("destinations") or []):
        out.append(("warn", f"$.scenes[{len(scenes) - 1}]", "no cta end card"))
    durs = [scene_seconds(s, j == len(scenes) - 1) for j, s in enumerate(scenes)]
    starts = plan_starts(durs)
    total = max(s + d for s, d in zip(starts, durs))
    aspect = reel.get("aspect", "9:16")
    for d in reel.get("destinations") or []:
        ds = DESTINATIONS.get(d)
        if not ds:
            out.append(("error", "$.destinations", f'unknown destination "{d}"; one of {", ".join(DESTINATIONS)}'))
            continue
        if ds.get("maxSeconds") and total > ds["maxSeconds"]:
            out.append(("error", "$.destinations", f'{d}: {fixed(total)} s > {ds["maxSeconds"]} s'))
        if ds.get("minSeconds") and total < ds["minSeconds"]:
            out.append(("error", "$.destinations", f'{d}: {fixed(total)} s < {ds["minSeconds"]} s'))
        if aspect not in ds["aspects"]:
            out.append(("warn", "$.destinations", f'{d} needs {ds["aspects"][0]}; it will be rendered as a second aspect'))
    if any(s["type"] in DATA_BLOCKS for s in scenes) and not reel.get("exampleData") and not reel.get("sources") and not any(s.get("source") for s in scenes):
        out.append(("warn", "$.sources", "numbers with no source: add sources[] or set exampleData: true"))
    return out, (durs, total, ids)


# ------------------------------------------------------------------ main


def main():
    if cmd == "formats":
        for f in FORMATS:
            tag = "" if f["express"] else " [custom: needs Claude Code + video-director]"
            print(f'{f["id"]:<20} {f["length"]:<7} {">".join(f["scenes"])}  · {f["useWhen"]}{tag}')
    elif cmd == "format":
        f = next((x for x in FORMATS if x["id"] == (positional[0] if positional else "")), None) or die("unknown format; see formats")
        print(f'{f["id"]}: {f["title"]} · {f["length"]} · {", ".join(f["platforms"])} · aspect {f["aspect"]}')
        print(f'use when: {f["useWhen"]}\nbeats: {f["beats"]}\nhooks: {", ".join(f["hooks"])}')
        ex = DATA / "formats" / f'{f["id"]}.json'
        if ex.exists():
            print(f"example:\n{ex.read_text(encoding='utf-8').strip()}")
    elif cmd == "blocks":
        for t in [positional[0]] if positional else list(BLOCKS):
            b = BLOCKS.get(t) or die(f"unknown block {t}")
            parts = []
            for k, f in b["fields"].items():
                lim = ""
                if f.get("max"):
                    lim = f'({f.get("min", 0)}-{f["max"]}{"x" + str(f["itemMax"]) + "c" if f.get("itemMax") else ""})' if f["type"].endswith("[]") else f'({f["max"]}c)'
                sub = "{" + ",".join(f'{k2}{"" if f2.get("required") else "?"}{":" + str(f2["max"]) + "c" if f2.get("max") else ""}' for k2, f2 in f["fields"].items()) + "}" if f.get("fields") else ""
                typ = "=" + "|".join(f["values"]) if f["type"] == "enum" else ":" + f["type"]
                parts.append(f'{k}{"" if f.get("required") else "?"}{typ}{sub}{lim}')
            print(f'{t:<9} {" ".join(parts)}\n          {b["use"]}')
        if not positional:
            print("any scene: id? hero? seconds? source?(60c)")
    elif cmd == "hooks":
        for h in HOOKS:
            print(f'{h["id"]:<18} {h["template"]}  · {", ".join(h["formats"])}')
    elif cmd == "ideas":
        items, total = find_ideas()
        for i in items:
            print(f'{i["id"]}\n   {i["line"]}  [{i["format"]}, {i["nicheName"]}]')
        print(f"({len(items)} of {total} matching; library has {len(IDEAS)} ideas)")
    elif cmd == "idea":
        i = next((x for x in IDEAS if x["id"] == (positional[0] if positional else "")), None) or die("unknown idea")
        print(idea_brief(i))
    elif cmd == "new":
        fid = positional[0] if positional else None
        idea = next((x for x in IDEAS if x["id"] == flag("idea")), None) if flag("idea") else None
        fid = fid or (idea and idea["format"]) or die("new <format> [--idea id] [--out reel.json]")
        ex = DATA / "formats" / f"{fid}.json"
        if not ex.exists():
            die(f"no example for format {fid}")
        reel = json.loads(ex.read_text(encoding="utf-8"))
        reel.pop("$schema", None)
        if idea:
            reel["idea"] = idea["id"]
        text = json.dumps(reel, indent=2, ensure_ascii=False) + "\n"
        if flag("out"):
            Path(flag("out")).write_text(text, encoding="utf-8")
            print(f'{flag("out")} from format {fid} (example copy: replace every string and number)')
        else:
            print(text)
        if idea:
            print(idea_brief(idea))
    elif cmd == "check":
        path = positional[0] if positional else die("check <reel.json>")
        try:
            reel = json.loads(Path(path).read_text(encoding="utf-8"))
        except Exception as e:  # noqa: BLE001
            die(f"{path} is not valid JSON: {e}")
        issues, plan = validate(reel)
        errors = [x for x in issues if x[0] == "error"]
        if plan:
            durs, total, ids = plan
            hero = hero_index(reel)
            print(f'{reel.get("format")} · {reel.get("aspect", "9:16")} · {fixed(total)} s · {len(durs)} scenes · hero: {ids[hero]}')
            for j, (s, d, start) in enumerate(zip(reel["scenes"], durs, plan_starts(durs))):
                gist = str(next((s[k] for k in ("text", "title", "label", "question", "line", "prompt", "figure") if s.get(k)), ""))[:48]
                print(f'  {j + 1:>2} {ids[j]:<12} {fixed(start, 2):>6} +{fixed(d, 2)}{" *" if j == hero else "  "} {gist}')
        for lvl, p, msg in issues:
            print(f'  {"ERR " if lvl == "error" else "WARN"} {p}: {msg}')
        print(f"{len(errors)} error(s)" if errors else "OK")
        sys.exit(1 if errors else 0)
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
