import { Injectable } from '@nestjs/common';
import type { UserDataExportAssetRef, UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { SUBMISSION_RECORDING } from '../../../attempts/application/services/read-aloud-recordings.js';
import { readAiAdvisory } from '../../../attempts/domain/ai-advisory.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The same rows `DeletedUserPrismaEraser` deletes: the learner's attempts with their model-drafted
 * reviews, and their probes.
 *
 * Left out on purpose: answer keys (`validationDetails`, `probeDraw`, a probe's content and expected
 * answers — the probe is listed by what it asked about), other people's ids (the reviewing teacher,
 * the review claim), bookkeeping (`answerHash`, ledger and prompt ids of drafts, what the teacher made
 * of a draft). Recordings are not carried: every `assetId` in the learner's answers becomes an asset
 * reference, which the collector turns into a link.
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const [attempts, probes] = await Promise.all([
      this.prisma.attempt.findMany({
        where: { userId },
        include: { aiDrafts: { orderBy: { createdAt: 'asc' } } },
        orderBy: { startedAt: 'asc' },
      }),
      this.prisma.probeTask.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    ]);

    const assets = new Map<string, UserDataExportAssetRef>();
    for (const a of attempts) {
      const label = titleOf(a.exercisePath) ?? a.templateCode;
      for (const answer of [a.submittedAnswer, a.draftAnswer, a.answeredQuestions]) {
        for (const assetId of assetIdsIn(answer)) {
          if (assets.has(assetId)) continue;
          assets.set(assetId, {
            assetId,
            section: 'attempts',
            kind: SUBMISSION_RECORDING,
            createdAt: (a.submittedAt ?? a.draftSavedAt ?? a.startedAt).toISOString(),
            label,
          });
        }
      }
    }

    return {
      sections: {
        attempts: attempts.map((a) => ({
          id: a.id,
          exerciseId: a.exerciseId,
          exercisePath: a.exercisePath,
          assignmentId: a.assignmentId,
          enrollmentId: a.enrollmentId,
          schoolId: a.schoolId,
          containerId: a.containerId,
          groupId: a.groupId,
          lessonId: a.lessonId,
          workContext: a.workContext,
          templateCode: a.templateCode,
          targetLanguage: a.targetLanguage,
          difficultyLevel: a.difficultyLevel,
          checkMode: a.checkMode,
          modality: a.modality,
          ephemeral: a.ephemeral,
          status: a.status,
          score: a.score,
          passed: a.passed,
          timeSpentSeconds: a.timeSpentSeconds,
          submittedAnswer: a.submittedAnswer,
          draftAnswer: a.draftAnswer,
          draftSavedAt: a.draftSavedAt,
          answeredQuestions: a.answeredQuestions,
          checkedRows: a.checkedRows,
          pickedOptions: a.pickedOptions,
          sessionState: a.sessionState,
          feedback: a.feedback,
          revisionCount: a.revisionCount,
          recheckCount: a.recheckCount,
          answersRevealed: a.answersRevealed,
          selfChecksUsed: a.selfChecksUsed,
          assistedChecks: a.assistedChecks,
          recordedOffline: a.recordedOffline,
          selfRating: a.selfRating,
          selfRatedAt: a.selfRatedAt,
          aiAdvisory: advisoryOf(a.aiAdvisory),
          reviewedAt: a.reviewedAt,
          reviewComment: a.reviewComment,
          reviewDecisions: a.reviewDecisions,
          rubricMarks: a.rubricMarks,
          rubricSnapshot: a.rubricSnapshot,
          reviewAiMode: a.reviewAiMode,
          reviewAiVerdict: a.reviewAiVerdict,
          reviewAutoAcceptAt: a.reviewAutoAcceptAt,
          previousAttemptId: a.previousAttemptId,
          startedAt: a.startedAt,
          submittedAt: a.submittedAt,
          scoredAt: a.scoredAt,
          aiReviews: a.aiDrafts.map((d) => ({
            capability: d.capability,
            status: d.status,
            summary: d.summary,
            items: d.items,
            marks: d.marks,
            reading: d.reading,
            errorCode: d.errorCode,
            disputedAt: d.disputedAt,
            disputeReason: d.disputeReason,
            createdAt: d.createdAt,
          })),
        })),
        probes: probes.map((p) => ({
          subjectAtomType: p.subjectAtomType,
          subjectAtomId: p.subjectAtomId,
          requiredModality: p.requiredModality,
          templateCode: p.templateCode,
          targetLanguage: p.targetLanguage,
          difficultyLevel: p.difficultyLevel,
          source: p.source,
          createdAt: p.createdAt,
          expiresAt: p.expiresAt,
          promotedAt: p.promotedAt,
        })),
      },
      assets: [...assets.values()],
    };
  }
}

/** A model's advice on the learner's work, the transcript of their voice included; without the ledger's ids. */
function advisoryOf(value: unknown) {
  const advisory = readAiAdvisory(value);
  if (advisory === null) return null;
  const { status, requestedAt, settledAt, outcome, score, suggestedRating, summary, items, marks, speech, speechMarks } = advisory;
  return { status, requestedAt, settledAt, outcome, score, suggestedRating, summary, items, marks, speech, speechMarks };
}

/** The exercise's title as the attempt snapshotted it (`{ course, module, exercise }`). */
function titleOf(path: unknown): string | undefined {
  if (path && typeof path === 'object' && !Array.isArray(path)) {
    const exercise = (path as Record<string, unknown>).exercise;
    if (typeof exercise === 'string' && exercise.trim() !== '') return exercise;
  }
  return undefined;
}

/**
 * Every `assetId` string anywhere in an answer — a `read_aloud` take, chosen or discarded, and whatever
 * the next recorded template stores under the same name. Answers never hold anything but the learner's
 * own uploads under that key (prompt images live in the exercise, not the answer).
 */
export function assetIdsIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) assetIdsIn(v, found);
  } else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'assetId' && typeof v === 'string' && v !== '') found.push(v);
      else assetIdsIn(v, found);
    }
  }
  return found;
}
