import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { AdvisoryWrite, AdvisoryWriteMeta } from '../../application/commands/put-ai-advisory/put-ai-advisory.command.js';
import { AiDraftMarkDto, AiDraftRemarkDto } from './put-ai-draft.dto.js';
import { AiVerdictDto } from './put-ai-review.dto.js';
import type { SpeechTaskResult } from '../../../attempts/domain/speech-task.js';

/** One word of a live answer, as two recognizers heard it (plan 104, Р5). */
export class SpeechWordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  text!: string;

  @IsBoolean()
  agreed!: boolean;

  /** What the other recognizer heard in its place. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  other?: string | null;
}

export class SpeechPromptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  itemId!: string;

  @IsIn(['reviewed', 'unclear'])
  status!: 'reviewed' | 'unclear';

  /** Three minutes of speech at most (Р6). */
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => SpeechWordDto)
  words!: SpeechWordDto[];

  /** One per criterion of the subject; absent on an `unclear` prompt. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AiDraftMarkDto)
  marks?: AiDraftMarkDto[] | null;
}

/** A speech task's mark, addressed as the subject's `tasks` addressed it. */
export class SpeechMarkDto {
  @ValidateIf((o: SpeechMarkDto) => o.itemKey !== null)
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  itemKey!: string | null;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  taskKey!: string;

  @IsIn(['yes', 'partly', 'no'])
  result!: SpeechTaskResult;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}

/** A live answer (plan 104): every prompt recorded in this try, and the tasks marked. */
export class SpeechReviewDto {
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => SpeechPromptDto)
  prompts!: SpeechPromptDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => SpeechMarkDto)
  speechMarks?: SpeechMarkDto[] | null;
}

/**
 * ai-service's write onto an attempt's advisory record (plan 91, 1.8-91): `ready` with the
 * review and its verdict, `failed` with the error, `refused` with the gate's reason. The call's
 * ids are absent when no model was called.
 */
export class PutAiAdvisoryDto {
  @IsIn(['ready', 'failed', 'refused'])
  status!: 'ready' | 'failed' | 'refused';

  /** `ready` only. */
  @ValidateIf((o: PutAiAdvisoryDto) => o.status === 'ready')
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AiDraftRemarkDto)
  items?: AiDraftRemarkDto[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  summary?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AiDraftMarkDto)
  marks?: AiDraftMarkDto[] | null;

  /**
   * `ready` only. For an essay with a rubric the marks are the ruling and `outcome` is not read.
   * A live answer (`speech`) sends `decisions` empty, `outcome: 'returned'` for work not on the
   * task, and no verdict at all when no prompt could be made out.
   */
  @ValidateIf((o: PutAiAdvisoryDto) => o.status === 'ready' && (o.speech == null || o.verdict != null))
  @IsDefined()
  @ValidateNested()
  @Type(() => AiVerdictDto)
  verdict?: AiVerdictDto;

  /** `ready`, a `read_aloud` monologue or dialogue only; its marks travel here, not in `marks`. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SpeechReviewDto)
  speech?: SpeechReviewDto | null;

  /** `ready`, a text work only: its speech tasks (plan 104, К4). A live answer's are in `speech`. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => SpeechMarkDto)
  speechMarks?: SpeechMarkDto[] | null;

  /** `failed` only. */
  @ValidateIf((o: PutAiAdvisoryDto) => o.status === 'failed')
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  errorCode?: string;

  /** `refused` only. */
  @ValidateIf((o: PutAiAdvisoryDto) => o.status === 'refused')
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  reason?: string;

  /** `refused` for a spent monthly pool: when it is refilled (the gate's `periodEnd`). */
  @IsOptional()
  @IsISO8601()
  availableAt?: string | null;

  @IsOptional() @IsUUID() aiCallId?: string | null;
  @IsOptional() @IsUUID() providerId?: string | null;
  @IsOptional() @IsUUID() modelId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  promptVersion?: string | null;
}

export function toAdvisoryWrite(dto: PutAiAdvisoryDto): AdvisoryWrite {
  if (dto.status === 'failed') return { status: 'failed', errorCode: dto.errorCode as string };
  if (dto.status === 'refused') {
    return {
      status: 'refused',
      reason: dto.reason as string,
      availableAt: dto.availableAt ? new Date(dto.availableAt) : null,
    };
  }
  const { verdict, speech } = dto;
  return {
    status: 'ready',
    items: (dto.items ?? []).map((item) => ({
      itemId: item.itemId,
      sentenceIndex: item.sentenceIndex,
      aspect: item.aspect,
      fragment: item.fragment,
      comment: item.comment,
      suggestion: item.suggestion ?? null,
      ...(item.atomRef ? { atomRef: { atomType: item.atomRef.atomType, atomId: item.atomRef.atomId } } : {}),
    })),
    summary: dto.summary ?? null,
    marks: dto.marks ? toMarks(dto.marks) : null,
    verdict: verdict
      ? {
          outcome: verdict.outcome,
          decisions: verdict.decisions.map(({ itemId, approved }) => ({ itemId, approved })),
        }
      : null,
    ...(speech
      ? {
          speech: {
            prompts: speech.prompts.map((p) => ({
              itemId: p.itemId,
              status: p.status,
              words: p.words.map(({ text, agreed, other }) => ({ text, agreed, other: other ?? null })),
              marks: toMarks(p.marks ?? []),
            })),
            speechMarks: toSpeechMarks(speech.speechMarks),
          },
        }
      : { speechMarks: toSpeechMarks(dto.speechMarks) }),
  };
}

function toSpeechMarks(marks: SpeechMarkDto[] | null | undefined) {
  return (marks ?? []).map(({ itemKey, taskKey, result, reason }) => ({ itemKey, taskKey, result, reason }));
}

function toMarks(marks: AiDraftMarkDto[]) {
  return marks.map(({ criterionId, mark, reason }) => ({ criterionId, mark, reason }));
}

export function toAdvisoryMeta(dto: PutAiAdvisoryDto): AdvisoryWriteMeta {
  return {
    aiCallId: dto.aiCallId ?? null,
    providerId: dto.providerId ?? null,
    modelId: dto.modelId ?? null,
    promptVersion: dto.promptVersion ?? null,
  };
}
