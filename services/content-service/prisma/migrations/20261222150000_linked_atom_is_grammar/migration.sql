-- Plan 101, step 10 (Р12): only an atom of the grammar track may be linked to the catalogue. The
-- commands refuse the rest by name; this holds for the seeds, which write past the commands.
ALTER TABLE "grammar_rule_atoms" ADD CONSTRAINT "grammar_rule_atoms_linked_is_grammar"
    CHECK ("catalog_atom_id" IS NULL OR "track" = 'grammar');
