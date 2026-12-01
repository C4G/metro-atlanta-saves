import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, Matches, ValidateNested } from 'class-validator';
import { ISO_DATE_PATTERN } from '@mas/models';
import { CreateProgramDto } from './create-program.dto';
import { MAX_PROGRAM_MONTHS } from './save-monthly-plan.dto';

export class MonthDatesDto {
  @Matches(ISO_DATE_PATTERN, { message: 'Each month needs a start date.' })
  @ApiPropertyOptional({ type: String, example: '2027-03-01' })
  start!: string;

  @Matches(ISO_DATE_PATTERN, { message: 'Each month needs an end date.' })
  @ApiPropertyOptional({ type: String, example: '2027-03-31' })
  end!: string;
}

export class UpdateProgramDto extends PartialType(
  OmitType(CreateProgramDto, ['setup', 'templateId', 'isTemplate'] as const),
) {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PROGRAM_MONTHS)
  @ValidateNested({ each: true })
  @Type(() => MonthDatesDto)
  @ApiPropertyOptional({
    type: MonthDatesDto,
    isArray: true,
    nullable: true,
    description: 'Dates for each program month. Null uses automatic month dates.',
  })
  monthDates?: MonthDatesDto[] | null;
}
