"""Does every grammar rule of a course get a typed answer the machine can check (exercises.md §2a).

Usage:
    python3 atom_practice.py <data_dir> [--unit N] [--list]

<data_dir> is the course's seed data, e.g. services/content-service/prisma/data/norsk-it. Reads
exercises.json and the rules (grammar-atoms.json, or rules.json where a rule is one atom).
exercises.pending.json is not on the platform, so its exercises do not count.

A rule passes when at least one exercise of the course examines it (`focus`) and
  - the learner types or builds the answer, nothing is picked from options or a bank;
  - the engine scores it by the key, without a teacher, the AI or the learner's own rating.
In a gap task and in sorting the rule must be named on the gap or the card: named on the whole
exercise it is ignored there.

--list prints every rule with its exercises. Exit code 1 when a rule fails.
It checks that the exercise exists, not that the item really needs the rule: read it (§9).
"""
import collections, json, pathlib, re, sys

data = pathlib.Path(sys.argv[1])
only = int(sys.argv[sys.argv.index("--unit") + 1]) if "--unit" in sys.argv else None

# What the learner answers with, as in packages/shared-kernel/src/skills/by-template.ts; who scores it,
# as in the engine's validators. error_correction and translate_to_target pass by the key and send
# only what differs from it to a reader, so a right answer counts by itself.
TYPED = {"fill_in_blank", "sentence_schema", "error_correction", "translate_to_target", "short_answer"}
BY_READER = {"writing_task", "read_aloud"}          # produced, but no key to compare with
BY_ITEM = {"word_bank_gap_fill", "sort_into_buckets"}


def kind(ex, name):
    tpl, doc = ex["template"], ex.get("content") or {}
    if tpl == "error_correction" and "comma" in name and (doc.get("check") or {}).get("ignorePunct"):
        return "picked"     # the check does not see commas: the uncorrected sentence would pass
    if tpl == "word_bank_gap_fill":
        heard = (doc.get("audio") or {}).get("enabled") is True
        # With a recording the platform does not record how a gap was answered.
        return "typed" if (doc.get("settings") or {}).get("input") == "free" and not heard else "picked"
    if tpl == "inflection_table":
        return "picked" if (doc.get("input") or {}).get("mode") == "bank" else "typed"
    if tpl in TYPED:
        return "typed"
    return "reader" if tpl in BY_READER else "picked"


def load_rules():
    """{target key: (unit, name shown)} for grammar only: word-formation rules are not levelled."""
    f = data / "grammar-atoms.json"
    if f.exists():
        return {f"{unit}:{a['key']}": (unit, a.get("catalog") or f"{unit}:{a['key']}")
                for unit, atoms in json.loads(f.read_text()).items()
                for a in atoms if a["track"] == "GRAMMAR"}
    f = data / "rules.json"
    if f.exists():
        return {key: ("", rule.get("catalog") or key) for key, rule in json.loads(f.read_text()).items()}
    sys.exit(f"{data}: нет ни grammar-atoms.json, ни rules.json — правила курса не описаны")


rules = load_rules()
unit_of, seen, ignored = {}, collections.defaultdict(list), collections.defaultdict(set)
for unit, name in rules.values():
    unit_of.setdefault(name, unit)

for exercises in json.loads((data / "exercises.json").read_text()).values():
    for ex in exercises:
        for t in ex.get("targets") or []:
            if t["atom"] not in rules or t.get("role") != "focus":
                continue
            name = rules[t["atom"]][1]
            if ex["template"] in BY_ITEM and not t.get("item"):
                ignored[name].add(ex["key"])
                continue
            entry = (ex["key"], ex["template"], kind(ex, name))
            if entry not in seen[name]:
                seen[name].append(entry)


def number(name):
    m = re.match(r"\d+", unit_of[name])
    return int(m.group()) if m else 0


names = [n for n in sorted(unit_of, key=lambda n: (number(n), unit_of[n], n)) if not only or number(n) == only]
bad = 0
print(f"Правил грамматики: {len(names)}")
for name in names:
    kinds = {k for *_, k in seen[name]}
    if "typed" in kinds:
        if "--list" in sys.argv:
            print(f"  ок  {unit_of[name] or '—':<4} {name}: {', '.join(k for k, _, d in seen[name] if d == 'typed')}")
        continue
    bad += 1
    why = ("нет ни одного задания" if not kinds else
           "ответ только в письме или речи, машина не проверяет" if "reader" in kinds else "только выбор из готового")
    tail = "; ".join(f"{k} `{t}`" for k, t, _ in seen[name])
    if ignored[name]:
        tail += f"; не считается, правило названо на всём упражнении: {', '.join(sorted(ignored[name]))}"
    print(f"- {unit_of[name] or '—':<4} {name}: {why}" + (f" ({tail.lstrip('; ')})" if tail else ""))
print(f"Без ответа, который ученик пишет, а машина проверяет: {bad}")
sys.exit(1 if bad else 0)
