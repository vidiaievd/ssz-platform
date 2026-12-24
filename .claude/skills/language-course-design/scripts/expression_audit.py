"""The course's map of functions and expressions against its texts (references/texts.md).

Usage:
    python3 expression_audit.py <course_dir> [--unit N]

Reads the map (uttrykk_kart.md, formats.md §5), the texts and the exercises and
prints two lists:

  Mismatches  the map says something untrue: an expression is not in the text it
              names, or is marked new and stands in an earlier text. Exit code 1.
  Advice      where the course differs from the recommendations: number of
              expressions, no document in the unit, an A-expression without an
              exercise, functions of the level no unit has. The author decides;
              it never fails. Numbers come from course.json `speech`, else from
              texts.md §7 for the course's `level`; `"speech": false` turns it off.
"""
import collections, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from course_lib import load_config, units, split_subs, load_expressions, load_unit_functions, fill_blanks
from speech_map_data import LEVELS, TASKS

PER_UNIT = {"A1": (4, 6), "A2": (6, 8), "B1": (8, 12), "B2": (8, 12), "C1": (8, 12)}   # our estimate, texts.md §14
PER_TEXT = {"A1": (1, 2), "A2": (1, 2), "B1": (2, 3), "B2": (2, 3), "C1": (2, 3)}

args = sys.argv[1:]
if not args or args[0].startswith("-"):
    sys.exit(__doc__)
only = int(args[args.index("--unit") + 1]) if "--unit" in args else None
root = pathlib.Path(args[0])
cfg = load_config(root)
level, own = cfg["level"], cfg["speech"]
if level not in LEVELS:
    sys.exit(f"course.json: level must be one of {', '.join(LEVELS)}, not {level!r}")
advise = own is not False
own = own or {}
per_unit = tuple(own.get("per_unit", PER_UNIT[level]))
per_text = tuple(own.get("per_text", PER_TEXT[level]))
want_document = own.get("document", True)

order, texts, tasks = [], {}, {}
for ud in units(root, cfg):
    n = int(re.search(r"\d+", ud.name).group())
    for k, v in split_subs((ud / cfg["texts"]).read_text()).items():
        order.append(k)
        texts[k] = v
    f = ud / cfg["tasks"]
    tasks[n] = fill_blanks(f.read_text()) if f.exists() else ""

known = {t[0]: t for t in TASKS}
unit_functions = load_unit_functions(root, cfg)
by_unit = collections.defaultdict(list)
for row in load_expressions(root, cfg):
    by_unit[row["unit"]].append(row)
mismatches, advice = [], []
if not by_unit:
    print(f"No expressions in {cfg['expressions']}: nothing to compare.")
for n in sorted(by_unit):
    if only and n != only:
        continue
    new = [r for r in by_unit[n] if r["role"] != "rep"]
    subs = [k for k in order if k[:-1] == str(n)]
    counts = {k: sum(r["sub"] == k for r in new) for k in subs}
    kinds = collections.Counter(r["kind"] for r in new)
    print(f"Unit {n}: {len(new)} expressions — " + ", ".join(f"{k} {v}" for k, v in kinds.items())
          + "; per text " + ", ".join(f"{k} {v}" for k, v in counts.items()))
    print("  functions:", ", ".join(unit_functions.get(n, [])) or "none named")
    if not per_unit[0] <= len(new) <= per_unit[1]:
        advice.append(f"unit {n}: {len(new)} expressions, usually {per_unit[0]}–{per_unit[1]}")
    for k, v in counts.items():
        if not per_text[0] <= v <= per_text[1]:
            advice.append(f"{k}: {v} expressions, usually {per_text[0]}–{per_text[1]}")
    quoted = [k for k in subs if re.search(r"^>", texts[k], re.M)]
    print("  document in:", ", ".join(quoted) or "none")
    if want_document and not quoted:
        advice.append(f"unit {n}: no text is set as a document")
    for r in by_unit[n]:
        if r["sub"] not in texts:
            mismatches.append(f"{r['head']}: there is no text {r['sub']}")
            continue
        at = order.index(r["sub"])
        here, drilled = len(r["re"].findall(texts[r["sub"]])), len(r["re"].findall(tasks[n]))
        later = [k for k in order[at + 1:] if r["re"].search(texts[k])]
        early = [k for k in order[:at] if r["re"].search(texts[k])]
        print(f"  {r['sub']} {r['status']} {r['head']:34} text {here}  exercises {drilled:2}  returns: {', '.join(later) or '—'}")
        if not here:
            mismatches.append(f"{r['head']}: not in {r['sub']}")
        if early and r["role"] != "rep":
            mismatches.append(f"{r['head']}: marked new, but stands earlier, in {', '.join(early)}")
        if r["status"] == "A" and not drilled:
            advice.append(f"{r['head']}: no exercise in unit {n}")

used = {k for keys in unit_functions.values() for k in keys} | {k for rows in by_unit.values() for r in rows for k in r["functions"]}
for key in sorted(used):
    if key not in known and not key.startswith("egen."):
        mismatches.append(f"`{key}`: no such function in speech_map.md; the author's own one is written `egen.<slug>`")
if unit_functions and not only:
    main = {k for keys in unit_functions.values() for k in keys}
    level_keys = [t for t in TASKS if t[1] == level]
    missing = [t for t in level_keys if t[0] not in main]
    print(f"\nFunctions of {level}: {len(level_keys) - len(missing)} of {len(level_keys)} are the main one of a unit; "
          f"from other levels {len([k for k in main if k in known and known[k][1] != level])}, the author's own {len([k for k in main if k.startswith('egen.')])}")
    advice += [f"{level} `{t[0]}` ({t[2]}) is in no unit; source: {t[4]}" for t in missing]

print(f"\nMismatches ({len(mismatches)}):")
for p in mismatches:
    print("-", p)
if advice and advise:
    print(f"\nAdvice ({len(advice)}) — recommendations, the author decides:")
    for p in advice:
        print("-", p)
sys.exit(1 if mismatches else 0)
