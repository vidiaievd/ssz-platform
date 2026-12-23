import { ApiProperty } from '@nestjs/swagger';
import type {
  GrammarCatalog,
  GrammarCatalogAtomEntry,
  GrammarCatalogTopicEntry,
} from '../../application/queries/get-grammar-catalog/get-grammar-catalog.handler.js';

export class GrammarCatalogAtomDto implements GrammarCatalogAtomEntry {
  @ApiProperty({ example: 'nb:passive.s-form', description: 'Never changes' })
  atomId!: string;

  @ApiProperty({
    example: 'B1',
    description: 'Usually introduced at — advice to the author, never a gate',
  })
  level!: string;

  @ApiProperty({ example: 's-passive' })
  title!: string;

  @ApiProperty({ description: 'One line: the rule and an example' })
  summary!: string;
}

export class GrammarCatalogTopicDto implements GrammarCatalogTopicEntry {
  @ApiProperty({ example: 'nb:passive' })
  topicId!: string;

  @ApiProperty({ example: 'VOICE', description: 'Grammar topic category, as on a grammar rule' })
  category!: string;

  @ApiProperty({ example: 'Passive' })
  title!: string;

  @ApiProperty({ type: [GrammarCatalogAtomDto] })
  atoms!: GrammarCatalogAtomDto[];
}

export class GrammarCatalogResponseDto implements GrammarCatalog {
  @ApiProperty({ example: 'nb' })
  language!: string;

  @ApiProperty({ example: 'uk', description: 'The asked locale; a missing text comes in `en`' })
  locale!: string;

  @ApiProperty({ type: [GrammarCatalogTopicDto] })
  topics!: GrammarCatalogTopicDto[];
}
