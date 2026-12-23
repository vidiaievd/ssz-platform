import { ApiProperty } from '@nestjs/swagger';
import { isCatalogAtomKey } from '@ssz/contracts';
import { IsArray, isUUID, ValidateBy } from 'class-validator';

export class SetGrammarExamplesRequestDto {
  @ApiProperty({
    type: [String],
    example: ['nb:passive.s-form'],
    description:
      'The complete list, in order, three at most: uuids of course atoms or catalogue keys. An ' +
      'empty array clears it.',
  })
  @IsArray()
  @ValidateBy(
    {
      name: 'isGrammarAtomId',
      validator: {
        validate: (value: unknown) => isCatalogAtomKey(value) || isUUID(value),
        defaultMessage: () => 'each atom id must be a UUID or `<language>:<topic>.<atom>`',
      },
    },
    { each: true },
  )
  atomIds!: string[];
}
