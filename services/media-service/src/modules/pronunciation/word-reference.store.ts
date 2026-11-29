import { Injectable } from '@nestjs/common';

import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { TonemeMeasure, WordAloneSound } from '../../shared/application/ports/reference-synthesizer.port.js';

/** What `word_reference_clips` keeps of one word (plan 95, step 2). */
export type WordReferenceRow =
  | {
      status: 'ok';
      language: string;
      word: string;
      voice: string;
      assetId: string;
      accuracy: number;
      tone: 1 | 2 | null;
      measure: TonemeMeasure | null;
      /** Ms from the start of the stored (trimmed) clip; null when not named. */
      sounds: WordAloneSound[] | null;
      durationMs: number;
      peaks: number[];
    }
  | {
      status: 'rejected' | 'refused';
      language: string;
      word: string;
      voice: string;
      reason: string;
      accuracy: number | null;
      tone: 1 | 2 | null;
      measure: TonemeMeasure | null;
    };

export interface WordReferenceKey {
  language: string;
  word: string;
  voice: string;
}

/**
 * The table of word references. Simplified structure (the pronunciation module has no domain of
 * its own): the store reads and writes rows, the service decides what they mean.
 */
@Injectable()
export class WordReferenceStore {
  constructor(private readonly prisma: PrismaService) {}

  async find(key: WordReferenceKey): Promise<WordReferenceRow | null> {
    const row = await this.prisma.wordReferenceClip.findUnique({
      where: { language_word_voice: { language: key.language, word: key.word, voice: key.voice } },
    });
    return row ? toRow(row) : null;
  }

  /**
   * Writes the word's row. `ok` wins: a stored clip is never replaced — when two nodes made the
   * word at once, the second gets the first's row back (`false`) and its own asset is the
   * caller's to drop. A rejection or refusal is replaced by whatever came after it.
   */
  async save(row: WordReferenceRow): Promise<{ row: WordReferenceRow; written: boolean }> {
    const key = { language: row.language, word: row.word, voice: row.voice };
    const data = toData(row);
    try {
      await this.prisma.$transaction(async (tx) => {
        const existing = await tx.wordReferenceClip.findUnique({
          where: { language_word_voice: key },
        });
        if (existing?.status === 'ok') throw new KeptAlready();
        if (existing) await tx.wordReferenceClip.update({ where: { id: existing.id }, data });
        else await tx.wordReferenceClip.create({ data: { ...key, ...data } });
      });
      return { row, written: true };
    } catch (err) {
      const raced = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!(err instanceof KeptAlready) && !raced) throw err;
      const kept = await this.find(key);
      if (!kept) throw err;
      return { row: kept, written: false };
    }
  }
}

class KeptAlready extends Error {}

type Data = Omit<Prisma.WordReferenceClipUncheckedCreateInput, 'id' | 'language' | 'word' | 'voice'>;

function toData(row: WordReferenceRow): Data {
  const json = (value: unknown) => (value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue));
  if (row.status === 'ok') {
    return {
      status: 'ok',
      reason: null,
      assetId: row.assetId,
      accuracy: row.accuracy,
      tone: row.tone,
      measure: json(row.measure),
      sounds: json(row.sounds),
      durationMs: row.durationMs,
      peaks: json(row.peaks),
    };
  }
  return {
    status: row.status,
    reason: row.reason,
    assetId: null,
    accuracy: row.accuracy,
    tone: row.tone,
    measure: json(row.measure),
    sounds: Prisma.DbNull,
    durationMs: null,
    peaks: Prisma.DbNull,
  };
}

interface Stored {
  language: string;
  word: string;
  voice: string;
  status: string;
  reason: string | null;
  assetId: string | null;
  accuracy: number | null;
  tone: number | null;
  measure: unknown;
  sounds: unknown;
  durationMs: number | null;
  peaks: unknown;
}

/** Exported for tests. */
export function toRow(stored: Stored): WordReferenceRow {
  const tone: 1 | 2 | null = stored.tone === 1 || stored.tone === 2 ? stored.tone : null;
  const measure = (stored.measure as TonemeMeasure | null) ?? null;
  const base = { language: stored.language, word: stored.word, voice: stored.voice, tone, measure };
  if (stored.status === 'ok') {
    if (!stored.assetId || stored.durationMs === null || stored.accuracy === null) {
      throw new Error(`word_reference_clips: an ok row without its clip (${stored.language}:${stored.word})`);
    }
    return {
      ...base,
      status: 'ok',
      assetId: stored.assetId,
      accuracy: stored.accuracy,
      sounds: Array.isArray(stored.sounds) ? (stored.sounds as WordAloneSound[]) : null,
      durationMs: stored.durationMs,
      peaks: Array.isArray(stored.peaks) ? (stored.peaks as number[]) : [],
    };
  }
  if (stored.status !== 'rejected' && stored.status !== 'refused') {
    throw new Error(`word_reference_clips.status holds an unknown value "${stored.status}"`);
  }
  return { ...base, status: stored.status, reason: stored.reason ?? 'unknown', accuracy: stored.accuracy };
}
