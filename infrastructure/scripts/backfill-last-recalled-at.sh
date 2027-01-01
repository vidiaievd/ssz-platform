#!/usr/bin/env bash
# ── Give learning's rule cards the dates of the last answers without options ──────
#
# `srs_review_cards.last_recalled_at` / `last_recall_missed_at` (learning_db, plan 105, OQ-217,
# OQ-226) are written from the day the columns exist. Answers given before are in analytics,
# `atom_evidence`; this copies the dates over once. The rule is the consumer's own
# (`recallOutcome`): a rating of the rule's own card, the rule in `focus`, the answer recalled or
# produced. Right — GOOD or EASY. Wrong — AGAIN, or HARD on work that scored under 60. Analytics
# keeps the score of the whole work, not of the gap, so a missed gap in work that passed is not
# found here; the card then keeps its date of the right answer until the next answer.
#
# A date is only ever moved forward, so a repeat run changes nothing. Merged cards are skipped:
# analytics keeps both under the key of the card that stayed.
#
# Usage: backfill-last-recalled-at.sh            # show what would change
#        backfill-last-recalled-at.sh --apply    # write it
#
# Env: PG_CONTAINER (default infrastructure-postgres-1), PG_USER (default ssz_admin).

set -euo pipefail

PG="${PG_CONTAINER:-infrastructure-postgres-1}"
PGUSER="${PG_USER:-ssz_admin}"
ACTION="rollback"
[[ "${1:-}" == "--apply" ]] && ACTION="commit"

psql_at() { docker exec -i "$PG" psql -U "$PGUSER" -v ON_ERROR_STOP=1 -At "$@"; }

EVIDENCE_CSV="$(psql_at -d analytics_db -c "copy (
  select user_id, atom_id,
         max(occurred_at) filter (where rating_applied in ('GOOD', 'EASY')),
         max(occurred_at) filter (where rating_applied = 'AGAIN'
                                     or (rating_applied = 'HARD' and score < 60))
  from atom_evidence
  where atom_type = 'grammar_rule_atom' and content_type = 'GRAMMAR_ATOM'
    and role = 'focus' and modality in ('recall', 'production')
  group by user_id, atom_id) to stdout with (format csv)")"

{
  cat <<'SQL'
begin;
create temp table src (user_id text, atom_id text, recalled_at timestamp(3), missed_at timestamp(3));
copy src from stdin with (format csv);
SQL
  [[ -n "$EVIDENCE_CSV" ]] && printf '%s\n' "$EVIDENCE_CSV"
  printf '\\.\n'
  cat <<'SQL'
delete from src where recalled_at is null and missed_at is null;
select 'learner-rule pairs: ' || count(*) || ', with a right answer ' || count(recalled_at)
       || ', with a wrong one ' || count(missed_at) from src;
select 'of them without a card: ' || count(*) from src s where not exists (
  select 1 from srs_review_cards c
  where c.user_id = s.user_id and c.content_id = s.atom_id and c.content_type = 'grammar_atom');
with moved as (
  update srs_review_cards c
  set last_recalled_at = greatest(c.last_recalled_at, s.recalled_at),
      last_recall_missed_at = greatest(c.last_recall_missed_at, s.missed_at)
  from src s
  where c.user_id = s.user_id and c.content_id = s.atom_id and c.content_type = 'grammar_atom'
    and c.merged_into is null
    and (greatest(c.last_recalled_at, s.recalled_at) is distinct from c.last_recalled_at
         or greatest(c.last_recall_missed_at, s.missed_at) is distinct from c.last_recall_missed_at)
  returning 1)
select 'cards to update: ' || count(*) from moved;
SQL
  echo "$ACTION;"
} | psql_at -d learning_db -q

if [[ "$ACTION" == commit ]]; then echo "applied"; else echo "dry run — nothing written (pass --apply)"; fi
