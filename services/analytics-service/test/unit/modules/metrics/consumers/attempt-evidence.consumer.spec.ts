import { jest } from "@jest/globals";

jest.unstable_mockModule(
  "../../../../../src/infrastructure/database/prisma.service.js",
  () => ({
    PrismaService: class {},
  }),
);

const { AttemptEvidenceConsumer } =
  await import("../../../../../src/modules/metrics/consumers/attempt-evidence.consumer.js");

// Plan 63 phase 3 — a rating is recorded twice over: once as the attempt it was, in the
// table five readers count as attempts, and once per atom it is evidence about.

interface Row {
  [key: string]: unknown;
}

function fakePrisma() {
  const attempts: Row[] = [];
  const atoms: Row[] = [];
  return {
    attempts,
    atoms,
    prisma: {
      processedEvent: {
        findUnique: async () => null,
        create: async () => undefined,
      },
      attemptEvidence: {
        createMany: async ({ data }: { data: Row[] }) => {
          attempts.push(...data);
        },
      },
      atomEvidence: {
        createMany: async ({ data }: { data: Row[] }) => {
          atoms.push(...data);
        },
      },
    },
  };
}

const mastery = { apply: async () => undefined };

function consumerOn(prisma: unknown, aliases: Array<[string, string | null]> = []) {
  return new (AttemptEvidenceConsumer as any)(
    { get: () => undefined },
    prisma,
    mastery,
    { aliasesOf: async () => new Map(aliases) },
  );
}

const rated = (over: Record<string, unknown> = {}) => ({
  userId: "learner-1",
  exerciseId: "exercise-1",
  templateCode: "word_bank_gap_fill",
  answerForm: null,
  score: 100,
  passed: true,
  attemptOrdinal: 1,
  daysSinceLastReview: null,
  gapPosition: null,
  gapCount: null,
  ratingApplied: "GOOD",
  skills: ["written"],
  focus: ["grammar"],
  containerId: "course-1",
  timeSpentSeconds: 30,
  stabilityAfter: 4.5,
  workContext: "homework",
  groupId: null,
  lessonId: null,
  contentType: "EXERCISE_GAP",
  modality: "recall",
  itemKey: "s1#5",
  targets: [{ atomType: "grammar_rule_atom", atomId: "atom-1", role: "focus" }],
  ...over,
});

const channel = { ack: () => undefined, nack: () => undefined };
const message = (payload: unknown, eventId = "evt-1") => ({
  content: Buffer.from(
    JSON.stringify({
      eventId,
      eventType: "learning.attempt.rated",
      occurredAt: "2026-09-13T10:00:00.000Z",
      payload,
    }),
  ),
  fields: { redelivered: false },
});

describe("AttemptEvidenceConsumer — evidence about a fact", () => {
  it("writes one atom row per address, keeping the attempt row as it was", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(
      channel,
      message(
        rated({
          targets: [
            { atomType: "grammar_rule_atom", atomId: "atom-1", role: "focus" },
            { atomType: "vocabulary_item", atomId: "word-1", role: "context" },
          ],
        }),
      ),
    );

    expect(fake.attempts).toHaveLength(1);
    expect(fake.attempts[0]).toMatchObject({ modality: "recall" });
    expect(fake.atoms).toHaveLength(2);
    expect(fake.atoms[0]).toMatchObject({
      atomType: "grammar_rule_atom",
      atomId: "atom-1",
      role: "focus",
      itemKey: "s1#5",
      modality: "recall",
      contentType: "EXERCISE_GAP",
      stabilityAfter: 4.5,
      workContext: "homework",
    });
  });

  it("keeps a word coming back out of the attempts table", async () => {
    // Five readers count rows of `attempt_evidence` as attempts. Ten word ratings landing
    // there per attempt would multiply every one of those numbers.
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(
      channel,
      message(
        rated({
          contentType: "VOCABULARY_WORD",
          itemKey: null,
          targets: [
            { atomType: "vocabulary_item", atomId: "word-2", role: null },
          ],
        }),
      ),
    );

    expect(fake.attempts).toHaveLength(0);
    expect(fake.atoms).toHaveLength(1);
    expect(fake.atoms[0]).toMatchObject({ atomId: "word-2", role: null });
  });

  it("keeps a sound family's card rating out of the attempts table (plan 86, step 8.3)", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(
      channel,
      message(
        rated({
          contentType: "SOUND_ATOM",
          itemKey: null,
          targets: [{ atomType: "sound", atomId: "nb:kj", role: "focus" }],
        }),
      ),
    );

    expect(fake.attempts).toHaveLength(0);
    expect(fake.atoms).toHaveLength(1);
    expect(fake.atoms[0]).toMatchObject({ atomType: "sound", atomId: "nb:kj" });
  });

  it("writes no atom row for a rating nobody addressed", async () => {
    // Most of the catalogue. The absence is the honest answer to "which fact was this
    // about": nobody has said yet.
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(
      channel,
      message(rated({ targets: null })),
    );

    expect(fake.attempts).toHaveLength(1);
    expect(fake.atoms).toHaveLength(0);
  });

  it("records an atom named twice in one item once", async () => {
    // The unique index would reject the second row and take the whole batch with it.
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(
      channel,
      message(
        rated({
          targets: [
            { atomType: "vocabulary_item", atomId: "word-3", role: "focus" },
            { atomType: "vocabulary_item", atomId: "word-3", role: "context" },
          ],
        }),
      ),
    );

    expect(fake.atoms).toHaveLength(1);
    expect(fake.atoms[0]).toMatchObject({ role: "focus" });
  });
});

describe("AttemptEvidenceConsumer — an attempt worked offline (VoxOrd offline plan, B4)", () => {
  it("files the rows under the day the work was done, and marks the attempt offline", async () => {
    const fake = fakePrisma();
    const applied: string[] = [];
    const consumer = new (AttemptEvidenceConsumer as any)(
      { get: () => undefined },
      fake.prisma,
      {
        apply: async (_p: unknown, at: string) => {
          applied.push(at);
        },
      },
      { aliasesOf: async () => new Map() },
    );

    await consumer.handleMessage(
      channel,
      message(rated({ attemptedAt: "2026-09-11T07:30:00.000Z", recordedOffline: true })),
    );

    expect(fake.attempts[0]).toMatchObject({
      occurredAt: new Date("2026-09-11T07:30:00.000Z"),
      recordedOffline: true,
    });
    expect(fake.atoms[0]).toMatchObject({ occurredAt: new Date("2026-09-11T07:30:00.000Z") });
    expect(applied).toEqual(["2026-09-11T07:30:00.000Z"]);
  });

  it("an event from before the field existed keeps the envelope's time and is online", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(channel, message(rated()));

    expect(fake.attempts[0]).toMatchObject({
      occurredAt: new Date("2026-09-13T10:00:00.000Z"),
      recordedOffline: false,
    });
  });
});

describe("AttemptEvidenceConsumer — an atom of the grammar catalogue (plan 101, step 16)", () => {
  const OLD = "11111111-1111-4111-8111-111111111111";
  const KEY = "nb:passive.s-form";
  const rule = (over: Record<string, unknown>) => ({
    atomType: "grammar_rule_atom",
    role: "focus",
    ...over,
  });

  it("keeps the course atom beside the key", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(
      channel,
      message(rated({ targets: [rule({ atomId: KEY, courseAtomId: OLD })] })),
    );
    expect(fake.atoms).toEqual([expect.objectContaining({ atomId: KEY, courseAtomId: OLD })]);
  });

  it("writes a rating that names the old id under the key", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma, [[OLD, KEY]]) as any).handleMessage(
      channel,
      message(rated({ targets: [rule({ atomId: OLD })] })),
    );
    expect(fake.atoms).toEqual([expect.objectContaining({ atomId: KEY, courseAtomId: OLD })]);
  });

  it("writes one row when the rating names both ids of one fact, as focus", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma, [[OLD, KEY]]) as any).handleMessage(
      channel,
      message(rated({ targets: [rule({ atomId: KEY, role: "context" }), rule({ atomId: OLD })] })),
    );
    expect(fake.atoms).toEqual([expect.objectContaining({ atomId: KEY, role: "focus" })]);
  });

  it("leaves the course atom empty for an atom without a key", async () => {
    const fake = fakePrisma();
    await (consumerOn(fake.prisma) as any).handleMessage(channel, message(rated()));
    expect(fake.atoms[0]).toMatchObject({ atomId: "atom-1", courseAtomId: null });
  });
});
