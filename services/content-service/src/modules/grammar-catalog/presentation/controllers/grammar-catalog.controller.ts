import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import type { GrammarCatalog } from '../../application/queries/get-grammar-catalog/get-grammar-catalog.handler.js';
import { GetGrammarCatalogQuery } from '../../application/queries/get-grammar-catalog/get-grammar-catalog.query.js';
import { GrammarCatalogResponseDto } from '../dto/grammar-catalog.response.dto.js';

const LANGUAGE = /^[a-z]{2,3}$/i;

// The platform's grammar catalogue (plan 101). It belongs to no school — any signed-in user may
// read it; an author picks an atom from it.
@ApiTags('Grammar catalog')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('grammar-catalog')
export class GrammarCatalogController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'The grammar atoms of a language, topic by topic',
    description:
      'Replaced atoms are not listed. A language without a catalogue answers an empty `topics`.',
  })
  @ApiQuery({ name: 'language', required: true, example: 'nb' })
  @ApiQuery({ name: 'locale', required: false, example: 'uk' })
  @ApiOkResponse({ type: GrammarCatalogResponseDto })
  @ApiBadRequestResponse({ description: '`INVALID_LANGUAGE` — missing or not a language code.' })
  @ApiUnauthorizedResponse({ description: 'No valid access token.' })
  async find(
    @Query('language') language?: string,
    @Query('locale') locale?: string,
  ): Promise<GrammarCatalogResponseDto> {
    if (typeof language !== 'string' || !LANGUAGE.test(language)) {
      throw new BadRequestException({
        code: 'INVALID_LANGUAGE',
        message: '`language` is a two or three letter language code',
      });
    }
    return this.queryBus.execute<GetGrammarCatalogQuery, GrammarCatalog>(
      new GetGrammarCatalogQuery(language, typeof locale === 'string' ? locale : 'en'),
    );
  }
}
