import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { EXPLANATION_LANGUAGES, isExplanationLanguage } from '@ssz/contracts';

/**
 * Refuses a language code that is not one of `EXPLANATION_LANGUAGES` (plan 100, step 8) — a write
 * with `ua` for Ukrainian left a word translation nobody could read. Used on the routes that
 * write a translation; reads and deletes stay open, so a row stored before the check can still be removed.
 */
@Injectable()
export class ExplanationLanguageParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isExplanationLanguage(value)) {
      throw new BadRequestException({
        code: 'INVALID_LANGUAGE',
        message: `Language must be one of: ${EXPLANATION_LANGUAGES.join(', ')}`,
      });
    }
    return value;
  }
}
