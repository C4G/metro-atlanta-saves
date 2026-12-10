import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, ValidateNested } from 'class-validator';
import { CreateProgramDto } from './create-program.dto';
import { MonthDatesDto } from './month-dates.dto';
import { MAX_PROGRAM_MONTHS } from './save-monthly-plan.dto';

export { MonthDatesDto } from './month-dates.dto';

export class UpdateProgramDto extends PartialType(
  OmitType(CreateProgramDto, ['setup', 'templateId', 'isTemplate', 'monthDates'] as const),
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
