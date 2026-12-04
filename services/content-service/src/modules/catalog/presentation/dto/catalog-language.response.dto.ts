import { ApiProperty } from '@nestjs/swagger';

export class CatalogLanguageResponseDto {
  @ApiProperty({ example: 'nb', description: 'Target language of the courses (ISO 639-1)' })
  code!: string;

  @ApiProperty({ example: 3, description: 'Public published courses in it' })
  courses!: number;
}

export class CatalogLanguagesResponseDto {
  @ApiProperty({ type: [CatalogLanguageResponseDto] })
  languages!: CatalogLanguageResponseDto[];
}
