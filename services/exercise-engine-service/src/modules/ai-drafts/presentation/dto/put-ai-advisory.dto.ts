import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsIn,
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

  /** `ready` only. For an essay with a rubric the marks are the ruling and `outcome` is not read. */
  @ValidateIf((o: PutAiAdvisoryDto) => o.status === 'ready')
  @IsDefined()
  @ValidateNested()
  @Type(() => AiVerdictDto)
  verdict?: AiVerdictDto;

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
  if (dto.status === 'refused') return { status: 'refused', reason: dto.reason as string };
  const verdict = dto.verdict as AiVerdictDto;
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
    marks: dto.marks ? dto.marks.map(({ criterionId, mark, reason }) => ({ criterionId, mark, reason })) : null,
    verdict: {
      outcome: verdict.outcome,
      decisions: verdict.decisions.map(({ itemId, approved }) => ({ itemId, approved })),
    },
  };
}

export function toAdvisoryMeta(dto: PutAiAdvisoryDto): AdvisoryWriteMeta {
  return {
    aiCallId: dto.aiCallId ?? null,
    providerId: dto.providerId ?? null,
    modelId: dto.modelId ?? null,
    promptVersion: dto.promptVersion ?? null,
  };
}
