import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsUUID, MaxLength } from 'class-validator';
import { DataExportDto } from './data-export.dto.js';

export class DataExportAdminDto extends DataExportDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ enum: ['user', 'admin'], description: '`admin` = made by support, past the learner limit' })
  trigger!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  startedAt!: string | null;
}

export class DataExportAdminListDto {
  @ApiProperty({ type: [DataExportAdminDto] })
  items!: DataExportAdminDto[];
}

export class UserExportsQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;
}

export class RequestSupportExportDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ maxLength: 500, example: 'Request by e-mail, ticket #1234' })
  @IsString()
  @MaxLength(500)
  reason!: string;
}
