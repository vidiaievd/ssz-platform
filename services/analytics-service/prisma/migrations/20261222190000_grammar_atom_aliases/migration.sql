-- Plan 101, steps 14 and 16: evidence and weak rules follow a grammar atom to the catalogue key it
-- is linked to; the course's own atom stays readable beside it.

CREATE TABLE "atom_aliases" (
  "from_id" TEXT NOT NULL,
  "to_id" TEXT,
  "changed_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "atom_aliases_pkey" PRIMARY KEY ("from_id")
);

CREATE INDEX "atom_aliases_to_id_idx" ON "atom_aliases" ("to_id");

ALTER TABLE "atom_evidence" ADD COLUMN "course_atom_id" TEXT;
