import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { isCatalogAtomKey } from '@ssz/contracts';
import { isUUID } from 'class-validator';

/** A grammar atom in a path: a course's own uuid or a catalogue key (plan 101). */
@Injectable()
export class ParseGrammarAtomIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (isUUID(value) || isCatalogAtomKey(value)) return value;
    throw new BadRequestException('atomId must be a UUID or `<language>:<topic>.<atom>`');
  }
}
