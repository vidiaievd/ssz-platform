-- Plan 101, step 7: the platform's grammar atom catalogue, and the optional link of a course atom
-- to it. Additive: nothing changes until a catalogue is seeded and an atom is linked.
CREATE TABLE "grammar_catalog_topics" (
    "id" VARCHAR(64) NOT NULL,
    "language" VARCHAR(8) NOT NULL,
    "category" "grammar_topic" NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grammar_catalog_topics_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "grammar_catalog_topic_texts" (
    "topic_id" VARCHAR(64) NOT NULL,
    "locale" VARCHAR(8) NOT NULL,
    "title" VARCHAR(160) NOT NULL,

    CONSTRAINT "grammar_catalog_topic_texts_pkey" PRIMARY KEY ("topic_id","locale")
);

CREATE TABLE "grammar_catalog_atoms" (
    "id" VARCHAR(64) NOT NULL,
    "topic_id" VARCHAR(64) NOT NULL,
    "level" "difficulty_level" NOT NULL,
    "position" INTEGER NOT NULL,
    "replaced_by_id" VARCHAR(64),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grammar_catalog_atoms_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "grammar_catalog_texts" (
    "atom_id" VARCHAR(64) NOT NULL,
    "locale" VARCHAR(8) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "summary" TEXT NOT NULL,

    CONSTRAINT "grammar_catalog_texts_pkey" PRIMARY KEY ("atom_id","locale")
);

ALTER TABLE "grammar_rule_atoms" ADD COLUMN "catalog_atom_id" VARCHAR(64);

CREATE INDEX "grammar_catalog_topics_language_position_idx" ON "grammar_catalog_topics"("language", "position");
CREATE INDEX "grammar_catalog_atoms_topic_id_position_idx" ON "grammar_catalog_atoms"("topic_id", "position");
CREATE INDEX "grammar_rule_atoms_catalog_atom_id_idx" ON "grammar_rule_atoms"("catalog_atom_id");

ALTER TABLE "grammar_catalog_topic_texts" ADD CONSTRAINT "grammar_catalog_topic_texts_topic_id_fkey"
    FOREIGN KEY ("topic_id") REFERENCES "grammar_catalog_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grammar_catalog_atoms" ADD CONSTRAINT "grammar_catalog_atoms_topic_id_fkey"
    FOREIGN KEY ("topic_id") REFERENCES "grammar_catalog_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grammar_catalog_atoms" ADD CONSTRAINT "grammar_catalog_atoms_replaced_by_id_fkey"
    FOREIGN KEY ("replaced_by_id") REFERENCES "grammar_catalog_atoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grammar_catalog_texts" ADD CONSTRAINT "grammar_catalog_texts_atom_id_fkey"
    FOREIGN KEY ("atom_id") REFERENCES "grammar_catalog_atoms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grammar_rule_atoms" ADD CONSTRAINT "grammar_rule_atoms_catalog_atom_id_fkey"
    FOREIGN KEY ("catalog_atom_id") REFERENCES "grammar_catalog_atoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
