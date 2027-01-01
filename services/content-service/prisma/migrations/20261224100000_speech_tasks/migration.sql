-- Speech tasks are can-do descriptors with a permanent key (plan 103, S1).
ALTER TABLE "can_do_descriptors"
    ADD COLUMN "key" VARCHAR(80),
    ADD COLUMN "line" VARCHAR(20),
    ADD COLUMN "position" INTEGER,
    ADD COLUMN "spoken_only" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "can_do_descriptors" ADD CONSTRAINT "can_do_descriptors_speech_task_check"
    CHECK (("key" IS NULL) = ("line" IS NULL) AND ("key" IS NULL) = ("position" IS NULL));

-- A school may name its own task as another school did, so the key is unique per owner.
CREATE UNIQUE INDEX "can_do_descriptors_platform_key_key"
    ON "can_do_descriptors"("key") WHERE "owner_school_id" IS NULL;
CREATE UNIQUE INDEX "can_do_descriptors_school_key_key"
    ON "can_do_descriptors"("owner_school_id", "key") WHERE "owner_school_id" IS NOT NULL;

CREATE TABLE "speech_task_phrases" (
    "descriptor_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "position" INTEGER NOT NULL,
    "phrase" VARCHAR(200) NOT NULL,

    CONSTRAINT "speech_task_phrases_pkey" PRIMARY KEY ("descriptor_id","language","position")
);

ALTER TABLE "speech_task_phrases" ADD CONSTRAINT "speech_task_phrases_descriptor_id_fkey"
    FOREIGN KEY ("descriptor_id") REFERENCES "can_do_descriptors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
