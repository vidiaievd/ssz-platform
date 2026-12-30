#!/usr/bin/env bash
# ── Give learning's rule cards the date of the last right answer without options ──
#
# `srs_review_cards.last_recalled_at` (learning_db, plan 105, OQ-217) is written from the day the
# column exists. Answers given before it are in analytics, `atom_evidence`; this copies the date
# over once. The rule is the consumer's own (`provesRecall`): a rating of the rule's own card, the
# rule in `focus`, the answer recalled or produced, the rating GOOD or EASY. HARD is left out — a
# wrong typed answer is recorded as HARD, and so is a self-rating.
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
  select user_id, atom_id, max(occurred_at)
  from atom_evidence
  where atom_type = 'grammar_rule_atom' and content_type = 'GRAMMAR_ATOM'
    and role = 'focus' and modality in ('recall', 'production')
    and rating_applied in ('GOOD', 'EASY')
  group by user_id, atom_id) to stdout with (format csv)")"

{
  cat <<'SQL'
begin;
create temp table src (user_id text, atom_id text, recalled_at timestamp(3));
copy src from stdin with (format csv);
SQL
  [[ -n "$EVIDENCE_CSV" ]] && printf '%s\n' "$EVIDENCE_CSV"
  printf '\\.\n'
  cat <<'SQL'
select 'learner-rule pairs with a right answer: ' || count(*) from src;
select 'of them without a card: ' || count(*) from src s where not exists (
  select 1 from srs_review_cards c
  where c.user_id = s.user_id and c.content_id = s.atom_id and c.content_type = 'grammar_atom');
with moved as (
  update srs_review_cards c set last_recalled_at = s.recalled_at
  from src s
  where c.user_id = s.user_id and c.content_id = s.atom_id and c.content_type = 'grammar_atom'
    and c.merged_into is null
    and (c.last_recalled_at is null or c.last_recalled_at < s.recalled_at)
  returning 1)
select 'cards to update: ' || count(*) from moved;
SQL
  echo "$ACTION;"
} | psql_at -d learning_db -q

if [[ "$ACTION" == commit ]]; then echo "applied"; else echo "dry run — nothing written (pass --apply)"; fi
