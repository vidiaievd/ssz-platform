import { Controller, Get, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import type { CatalogLanguage } from '../../application/ports/catalog-languages.reader.js';
import { GetCatalogLanguagesQuery } from '../../application/queries/catalog-languages/catalog-languages.query.js';
import { CatalogLanguagesResponseDto } from '../dto/catalog-language.response.dto.js';

@ApiTags('Catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('catalog')
export class CatalogController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get('languages')
  @ApiOperation({
    summary: 'Languages a learner can study here',
    description:
      'Target languages of public published courses (not archived, not obsolete), most courses first. ' +
      'What onboarding offers as a studied language (plan 97); any other language is a wish ' +
      '(`languagesOfInterest`). Cached up to 10 minutes.',
  })
  @ApiOkResponse({ type: CatalogLanguagesResponseDto })
  @ApiUnauthorizedResponse({ description: 'No valid access token.' })
  async languages(): Promise<CatalogLanguagesResponseDto> {
    const languages = await this.queryBus.execute<GetCatalogLanguagesQuery, CatalogLanguage[]>(
      new GetCatalogLanguagesQuery(),
    );
    return { languages };
  }
}
