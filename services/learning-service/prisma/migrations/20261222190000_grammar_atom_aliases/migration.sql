-- Plan 101, step 14: one memory per grammar fact. An old atom id leads to the catalogue key its
-- answers go to now; a card that lost a merge is suspended and names the one that stayed.

CREATE TABLE "atom_aliases" (
  "from_id" TEXT NOT NULL,
  "to_id" TEXT,
  "changed_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "atom_aliases_pkey" PRIMARY KEY ("from_id")
);

CREATE INDEX "atom_aliases_to_id_idx" ON "atom_aliases" ("to_id");

ALTER TABLE "srs_review_cards" ADD COLUMN "merged_into" TEXT;
