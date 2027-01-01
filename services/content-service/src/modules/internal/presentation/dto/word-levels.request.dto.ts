import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';

export class WordLevelsRequestDto {
  // Any UUID version: seeded words are v5, words typed by an author are v4.
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  vocabularyItemIds!: string[];
}
