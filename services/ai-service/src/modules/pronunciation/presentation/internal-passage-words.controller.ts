import { Body, Controller, HttpCode, Logger, Post, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import {
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IsString, Length, MaxLength } from 'class-validator';
import { Public } from '../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../common/guards/internal-auth.guard.js';
import { PassageWords, type TrainerPassageWord } from '../application/passage-words.js';

/** A `read_aloud` passage is a few sentences; anything longer is not one. */
const MAX_PASSAGE_LENGTH = 4000;

export class PassageWordsRequestDto {
  @ApiProperty({ example: 'nb', description: 'Course language; one without a lexicon answers no function words' })
  @IsString()
  @Length(2, 8)
  language!: string;

  @ApiProperty({ example: 'Takk for maten, det var godt.', description: 'The passage as the learner reads it' })
  @IsString()
  @MaxLength(MAX_PASSAGE_LENGTH)
  text!: string;
}

export class PassageWordDto {
  @ApiProperty({ example: 'takk', description: 'The word as the review names it: lower case, no punctuation' })
  text!: string;
  @ApiProperty({ example: false, description: 'A function word here (by its tag, else by the lexicon)' })
  functionWord!: boolean;
}

export class PassageWordsResponseDto {
  @ApiProperty({ type: [PassageWordDto], description: 'Every word of the passage, in order, repeats included' })
  words!: PassageWordDto[];
}

/** exercise-engine's door to the passage words of the pronunciation trainer (plan 95, step 4). Not routed by the gateway. */
@ApiTags('Internal — pronunciation')
@ApiHeader({ name: 'x-internal-token', required: true })
@ApiUnauthorizedResponse({ description: 'Missing or invalid x-internal-token' })
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/pronunciation/passage-words')
export class InternalPassageWordsController {
  private readonly logger = new Logger(InternalPassageWordsController.name);

  constructor(private readonly words: PassageWords) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'The words of a passage and which of them are function words',
    description:
      'The same tokenizer, tagger and lexicon as the review of a reading (plan 88, §0.8 (5)): the trainer leaves ' +
      'function words out (plan 95 Q2). No model is called, nothing is billed. The tagger down leaves the lexicon to ' +
      'decide.',
  })
  @ApiOkResponse({ type: PassageWordsResponseDto })
  @ApiServiceUnavailableResponse({ description: 'The lexicon could not be read' })
  async of(@Body() body: PassageWordsRequestDto): Promise<PassageWordsResponseDto> {
    let words: TrainerPassageWord[];
    try {
      words = await this.words.of(body.language, body.text);
    } catch (err) {
      this.logger.warn(`Passage words not read: ${err instanceof Error ? err.message : String(err)}`);
      throw new ServiceUnavailableException('lexicon_unavailable');
    }
    return { words };
  }
}
