#!/usr/bin/env python3
"""How often a Norwegian phrase occurs in the National Library's books (Bokmål).

Usage: phrase_freq.py "ta en beslutning" "gjøre en beslutning" [--since 1980]

Compare a phrase with its rival, do not read one number alone. The service
counts up to three words and silently cuts anything longer, so longer
phrases are refused here: ask about the part you doubt.
"""
import argparse
import json
import sys
import urllib.parse
import urllib.request

URL = "https://api.nb.no/dhlab/nb_ngram/ngram/query"
MAX_WORDS = 3


def count(phrase, since):
    query = {"terms": phrase, "lang": "nob", "case_sens": 0,
             "corpus": "bok", "smooth": 0, "freq": "abs"}
    with urllib.request.urlopen(f"{URL}?{urllib.parse.urlencode(query)}", timeout=20) as res:
        series = json.load(res)
    return sum(v["f"] for s in series for v in s["values"] if int(v["x"]) >= since)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("phrases", nargs="+")
    ap.add_argument("--since", type=int, default=1980)
    args = ap.parse_args()
    failed = False
    for phrase in args.phrases:
        # A comma separates terms for the service, so it cannot be part of a phrase.
        words = phrase.replace(",", " ").split()
        if len(words) > MAX_WORDS:
            print(f"{'—':>10}  {phrase}  (more than {MAX_WORDS} words: ask about a part of it)")
            failed = True
            continue
        try:
            print(f"{count(' '.join(words), args.since):>10}  {phrase}")
        except (OSError, ValueError) as err:
            print(f"{'?':>10}  {phrase}  (service did not answer: {err})")
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
