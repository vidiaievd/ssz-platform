import type { CefrLevel } from '../../../domain/entities/can-do-descriptor.entity.js';

export class CreateSchoolSpeechTaskCommand {
  constructor(
    public readonly userId: string,
    public readonly isPlatformAdmin: boolean,
    public readonly schoolId: string,
    /** The part after `egen.`. */
    public readonly name: string,
    public readonly level: CefrLevel,
    public readonly titles: ReadonlyArray<{ language: string; text: string }>,
    public readonly spokenOnly: boolean,
  ) {}
}
