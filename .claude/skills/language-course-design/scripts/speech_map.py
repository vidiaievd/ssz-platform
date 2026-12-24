"""Map of speech tasks by level: render the tables, or look for its phrases in a course.

Usage:
    python3 speech_map.py render                          rewrite the tables of ../references/speech_map.md
    python3 speech_map.py scan <level> <course_dir> [--hits]
                                                          tasks of the level whose model phrases stand in the texts
    python3 speech_map.py export                          rewrite the platform's copy of the map,
                                                          content-service/prisma/data/speech-tasks.json

<course_dir> is a Markdown course (leksjon_*/01_tekster.md, or the names of its
course.json) or a seed directory with lessons/*.md. The count of `scan` is a lower
bound: another wording of the same task is not seen, so read the texts before
calling something a gap. The map is a recommendation; `scan` never fails.
"""
import json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from course_lib import load_config, units
from speech_map_data import CEFR, CONNECTORS, CORE_PAGES, LEVELS, LINES, NAMES, SPOKEN_ONLY, TASKS

DOC = pathlib.Path(__file__).resolve().parent.parent / "references/speech_map.md"
EXPORT = pathlib.Path(__file__).resolve().parents[4] / "services/content-service/prisma/data/speech-tasks.json"


def phrase_text(p):
    return p if isinstance(p, str) else p[0]


def phrase_re(p):
    if isinstance(p, str):                       # the longest fixed part of the phrase
        parts = [re.sub(r"[.,:!?]+$", "", x.strip()).strip() for x in p.split("…")]
        src = re.escape(max(parts, key=len)).replace(r"\ ", " ")
    else:
        src = p[1]
    lead = r"\b" if re.match(r"\w|\(", src) else ""
    return re.compile(lead + src.replace(" ", r"[\s,]+") + r"(?!\w)", re.I)


def source(src):
    out = []
    for part in src.split("; "):
        doc, ref = part.split(" ", 1)
        if doc == "L":
            out.append(f"L, с. {ref}")
        elif doc == "C":
            out.append("C, обзор с. 10–11" if ref == "overview" else f"C, п. {ref}")
        else:
            out.append(f"E, {CEFR[ref][0]}")
    return "; ".join(out)


def ladder():
    yield "| Линия | " + " | ".join(LEVELS) + " |\n|---|" + "---|" * len(LEVELS)
    for line, title in LINES:
        cells = ["<br>".join(t[3] for t in TASKS if t[0].split(".")[0] == line and t[1] == lvl) or "—" for lvl in LEVELS]
        yield f"| **{title}** | " + " | ".join(cells) + " |"


def by_level():
    for lvl in LEVELS:
        rows = [t for t in TASKS if t[1] == lvl]
        yield f"\n### {lvl}: задач {len(rows)}\n\nПункты C этого уровня — с. {CORE_PAGES[lvl]}.\n"
        yield "| Ключ | Речевая задача | Образцы фраз | Источник |\n|---|---|---|---|"
        for key, _, name, gloss, src, phrases in rows:
            yield f"| `{key}` | *{name}* — {gloss} | {' · '.join(map(phrase_text, phrases))} | {source(src)} |"


def connectors():
    yield "| Отношение | " + " | ".join(LEVELS) + " |\n|---|" + "---|" * len(LEVELS)
    for rel, cells in CONNECTORS:
        yield f"| {rel} | " + " | ".join(cells) + " |"


def render():
    text = DOC.read_text()
    for name, rows in (("ladder", ladder()), ("levels", by_level()), ("connectors", connectors())):
        mark = re.compile(rf"(<!-- {name}:start[^>]*-->\n).*?(<!-- {name}:end -->)", re.S)
        body = "\n".join(rows).strip("\n") + "\n"
        text, n = mark.subn(lambda m: m.group(1) + body + m.group(2), text)
        if n != 1:
            sys.exit(f"{DOC.name}: marker '{name}' found {n} times")
    DOC.write_text(text)
    print(f"{DOC.name}: {len(TASKS)} tasks, {sum(len(t[5]) for t in TASKS)} phrases")


def export():
    keys = [t[0] for t in TASKS]
    faults = sorted(set(keys) ^ set(NAMES)) + sorted(SPOKEN_ONLY - set(keys))
    if faults:
        sys.exit(f"NAMES / SPOKEN_ONLY do not match TASKS: {', '.join(faults)}")
    tasks = [
        {
            "key": key,
            "line": key.split(".")[0],
            "level": level,
            "position": position,
            "spokenOnly": key in SPOKEN_ONLY,
            "source": src,
            "titles": {"en": NAMES[key][0], "nb": name, "ru": gloss, "uk": NAMES[key][1]},
            "phrases": {"nb": [phrase_text(p) for p in phrases]},
        }
        for position, (key, level, name, gloss, src, phrases) in enumerate(TASKS, 1)
    ]
    EXPORT.write_text(json.dumps({"tasks": tasks}, ensure_ascii=False, indent=2) + "\n")
    print(f"{EXPORT.name}: {len(tasks)} tasks")


def scan(level, root, hits):
    root = pathlib.Path(root)
    files = sorted((root / "lessons").glob("*.md"))
    if not files:
        cfg = load_config(root)
        files = [u / cfg["texts"] for u in units(root, cfg) if (u / cfg["texts"]).exists()]
    text = re.sub(r"\s+", " ", re.sub(r"[*_>«»]", " ", " ".join(f.read_text() for f in files)))
    rows = [t for t in TASKS if t[1] == level]
    seen = 0
    for key, _, name, _, _, phrases in rows:
        found = [phrase_text(p) for p in phrases if phrase_re(p).search(text)]
        seen += bool(found)
        print(f"  {len(found)}/{len(phrases)}  {key:24}{name}" + (f"\n         {' · '.join(found)}" if hits and found else ""))
    print(f"{seen} of {len(rows)} tasks of {level} have a phrase of the map in {len(files)} text files")


args = [a for a in sys.argv[1:] if a != "--hits"]
if args == ["render"]:
    render()
elif args == ["export"]:
    export()
elif len(args) == 3 and args[0] == "scan" and args[1] in LEVELS:
    scan(args[1], args[2], "--hits" in sys.argv)
else:
    sys.exit(__doc__)
