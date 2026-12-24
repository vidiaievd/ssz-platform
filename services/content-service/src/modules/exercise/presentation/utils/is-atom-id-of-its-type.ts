import { isCatalogAtomKey } from '@ssz/contracts';
import { isUUID, ValidateBy, type ValidationOptions } from 'class-validator';
import {
  AtomType,
  SOUND_ATOM_ID,
  SPEECH_TASK_ID,
  SPEECH_TASK_ID_MAX,
} from '../../domain/value-objects/atom-type.vo.js';

/**
 * An atom id in the form of its `atomType` (plan 86, step 8.2): `<language>:<family>` for a
 * sound, a uuid of any version for a word, and for a grammar atom either such a uuid (the
 * course's own) or a catalogue key (plan 101). One validator rather than two
 * `ValidateIf`s, which combine with "and"; the same rule as the engine's `put-ai-draft.dto.ts`.
 * Whether the atom exists is the command's question, not the format's.
 */
export function IsAtomIdOfItsType(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isAtomIdOfItsType',
      validator: {
        validate: (value: unknown, args) => {
          if (typeof value !== 'string') return false;
          const atomType = (args?.object as { atomType?: unknown }).atomType;
          if (atomType === AtomType.SOUND) return SOUND_ATOM_ID.test(value);
          if (atomType === AtomType.SPEECH_TASK) {
            return value.length <= SPEECH_TASK_ID_MAX && SPEECH_TASK_ID.test(value);
          }
          if (atomType === AtomType.GRAMMAR_RULE_ATOM && isCatalogAtomKey(value)) return true;
          return isUUID(value);
        },
        defaultMessage: () =>
          'atomId must be a UUID for a word, a UUID or `<language>:<topic>.<atom>` for a grammar ' +
          'atom, `<language>:<family>` for a sound, `<line>.<task>` for a speech task',
      },
    },
    options,
  );
}
