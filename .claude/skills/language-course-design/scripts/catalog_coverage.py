"""Course vs the platform grammar catalogue: is every atom of the level planned, and is it in the texts?

Reads the catalogue (services/content-service/prisma/data/grammar-atoms/<lang>.ts), the course's
atom map (default grammatikk_atomer.md: table rows `| <unit> | <role> | nb:<topic>.<atom> | …`)
and the unit texts. Roles: `har` — a lesson already explains it, `ny` — to be added,
`rep` — an atom of a lower level that comes back in exercises, without a new explanation.

Usage: python3 catalog_coverage.py <course_dir> [--level B1] [--map file.md] [--hits <topic.atom>] [--table]
  --hits   print every matched snippet of one atom
  --table  print the map itself again, with fresh text counts (paste it back over the old one)
"""
import collections, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from course_lib import load_config, units as unit_dirs

args = sys.argv[1:]
opt = lambda name, default=None: args[args.index(name) + 1] if name in args else default
root = pathlib.Path(args[0])
cfg = load_config(root)
level, show = opt("--level", "B1"), opt("--hits")
repo = pathlib.Path(__file__).resolve().parents[4]

# --- catalogue: a data file with a fixed layout, read by its indentation
src = (repo / f"services/content-service/prisma/data/grammar-atoms/{cfg['lang']}.ts").read_text()
catalog, topic = collections.OrderedDict(), None
for line in src.splitlines():
    if m := re.match(r"^ {6}slug: '([\w-]+)'", line): topic = m[1]
    elif m := re.match(r"^ {10}slug: '([\w-]+)'", line): key = f"{topic}.{m[1]}"; catalog[key] = {}
    elif m := re.match(r"^ {10}level: '(\w\d)'", line): catalog[key]["level"] = m[1]
    elif re.match(r"^ {12}nb: \{", line): catalog[key]["await"] = True
    elif catalog and (m := re.match(r"^ {14}title: (['\"])(.*)\1,", line)) and catalog[key].pop("await", None):
        catalog[key]["title"] = m[2]

# --- map
rows = []
for m in re.finditer(r"^\|\s*(\d+)\s*\|\s*(har|ny|rep)\s*\|\s*`?\w+:([\w.-]+)`?\s*\|", (root / opt("--map", "grammatikk_atomer.md")).read_text(), re.M):
    rows.append((int(m[1]), m[2], m[3]))

# --- texts
MARKERS, CASED = __import__(f"{cfg['lang']}_atom_markers").MARKERS, __import__(f"{cfg['lang']}_atom_markers").CASED
texts = {}
for d in unit_dirs(root, cfg):
    t = re.sub(r"[*>#]", "", (d / cfg["texts"]).read_text())
    texts[int(re.search(r"(\d+)$", d.name)[1])] = re.sub(r"\s+", " ", t)

def hits(key):
    rx = MARKERS.get(key)
    if not rx: return None
    r = re.compile(rx, 0 if key in CASED else re.I)
    return {u: [t[max(0, m.start() - 35):m.end() + 35] for m in r.finditer(t)] for u, t in texts.items()}

if show:
    for u, hs in (hits(show) or {}).items():
        for h in hs: print(f"{u:>3} …{h}…")
    sys.exit()

wanted = [k for k, a in catalog.items() if a["level"] == level]
owner = collections.defaultdict(list)
for u, role, k in rows:
    if role != "rep": owner[k].append((u, role))

problems = [f"unknown key: {k}" for _, _, k in rows if k not in catalog]
problems += [f"not planned: {k}" for k in wanted if not owner[k]]
problems += [f"planned twice: {k} {owner[k]}" for k in catalog if len(owner[k]) > 1]
problems += [f"rep, but not below {level}: {k}" for _, r, k in rows if r == "rep" and k in catalog and catalog[k]["level"] >= level]

stat = collections.Counter()
for k in wanted:
    h = hits(k)
    n = None if h is None else sum(map(len, h.values()))
    own = None if h is None or not owner[k] else len(h[owner[k][0][0]])
    catalog[k].update(n=n, own=own)
    stat["by reading" if n is None else "0" if n == 0 else "1-2" if n < 3 else "3+"] += 1

if "--table" in args:
    print("| Юнит | Роль | Атом | Уровень | Правило | В текстах (в своём юните) |\n|:-:|:-:|---|:-:|---|:-:|")
    for u, role, k in rows:
        a = catalog[k]
        n = f"{a['n']} ({a['own']})" if a.get("n") is not None else "чтением" if a["level"] == level else "—"
        print(f"| {u} | {role} | `{cfg['lang']}:{k}` | {a['level']} | {a['title']} | {n} |")
    sys.exit()

print(f"Catalogue {cfg['lang']}: {len(catalog)} atoms, {level}: {len(wanted)}")
print(f"{level}: explained now {sum(1 for k in wanted if owner[k] and owner[k][0][1] == 'har')}, to add {sum(1 for k in wanted if owner[k] and owner[k][0][1] == 'ny')}")
print("In the texts now:", ", ".join(f"{k}: {v}" for k, v in stat.items()))
print("Distinct atoms in the map by level:", dict(collections.Counter(catalog[k]["level"] for k in {k for _, _, k in rows} if k in catalog)))
print("\nunit  har ny rep")
for u in sorted(texts):
    c = collections.Counter(r for x, r, _ in rows if x == u)
    print(f"{u:>4}  {c['har']:>3} {c['ny']:>2} {c['rep']:>3}")
print("\nNever in the texts:", ", ".join(k for k in wanted if catalog[k]["n"] == 0))
print("Once or twice:", ", ".join(k for k in wanted if catalog[k]["n"] in (1, 2)))
print("Absent from the own unit's texts:", ", ".join(k for k in wanted if catalog[k]["own"] == 0))
print("\nProblems:", *(problems or ["none"]), sep="\n- ")
