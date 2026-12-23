import { isCatalogAtomKey } from '@ssz/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { ValidateBy } from 'class-validator';

export class SetCatalogLinkRequestDto {
  @ApiProperty({
    description: 'A living atom of `GET grammar-catalog`, in the language of the rule.',
    example: 'nb:passive.s-form',
    maxLength: 64,
  })
  @ValidateBy({
    name: 'isCatalogAtomKey',
    validator: {
      validate: isCatalogAtomKey,
      defaultMessage: () => 'catalogAtomId must be `<language>:<topic>.<atom>`',
    },
  })
  catalogAtomId!: string;
}
