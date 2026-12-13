-- Plan 91, pronunciation phase 5 (F1, F3a): a drill word's reference is either in the carrier frame
-- «Nå sier jeg … igjen.» (the toneme) or the word said alone (every other sound); a word may need
-- both (kino: tone and kj). Rows made before are frame clips.
ALTER TABLE "sound_reference_clips" ADD COLUMN "context" VARCHAR(8) NOT NULL DEFAULT 'frame';
ALTER TABLE "sound_reference_clips" DROP CONSTRAINT "sound_reference_clips_pkey";
ALTER TABLE "sound_reference_clips" ADD CONSTRAINT "sound_reference_clips_pkey" PRIMARY KEY ("language", "word", "context");

-- The ladder's second rung: words of two syllables or more; `words` stays the first (one syllable).
ALTER TABLE "sound_atom_drills" ADD COLUMN "longer" TEXT[] DEFAULT ARRAY[]::TEXT[];
