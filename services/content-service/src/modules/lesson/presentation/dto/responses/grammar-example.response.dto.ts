import { ApiProperty } from '@nestjs/swagger';
import type { GrammarExampleView } from '../../../domain/repositories/lesson-grammar-example.repository.interface.js';

class GrammarExampleRuleDto {
  @ApiProperty() ruleId!: string;
  @ApiProperty({ example: 'Passiv' }) title!: string;
}

class GrammarExamplePlaceDto {
  @ApiProperty() variantId!: string;
  @ApiProperty() spanId!: string;
  @ApiProperty({ example: 0 }) paragraphIndex!: number;
  @ApiProperty({ example: 9 }) charStart!: number;
  @ApiProperty({ example: 14 }) charEnd!: number;
  @ApiProperty({ example: 'åpnes' }) text!: string;
}

export class GrammarExampleResponseDto {
  @ApiProperty({
    example: 'nb:passive.s-form',
    description: 'A course atom’s uuid or a catalogue key — send it back as it is to keep it.',
  })
  atomId!: string;

  @ApiProperty({ nullable: true, type: String, example: 'nb:passive.s-form' })
  catalogAtomId!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Null only when broken.' })
  title!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'B1',
    description: 'The catalogue’s level.',
  })
  level!: string | null;

  @ApiProperty({
    description: 'The atom was removed and leads nowhere; saving the list needs it off.',
  })
  broken!: boolean;

  @ApiProperty({
    type: [GrammarExampleRuleDto],
    description:
      'Rules teaching this atom, the lesson owner’s and public ones. The reader links the one that ' +
      'stands in the learner’s course.',
  })
  rules!: GrammarExampleRuleDto[];

  @ApiProperty({
    type: [GrammarExamplePlaceDto],
    description: 'Grammar marks of this lesson on those rules. An atom without a place is fine.',
  })
  places!: GrammarExamplePlaceDto[];

  static from(view: GrammarExampleView): GrammarExampleResponseDto {
    return Object.assign(new GrammarExampleResponseDto(), view);
  }
}
