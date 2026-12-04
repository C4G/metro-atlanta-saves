import { ApiPropertyOptional } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { ISO_DATE_PATTERN } from '@mas/models';

export class MonthDatesDto {
  @Matches(ISO_DATE_PATTERN, { message: 'Each month needs a start date.' })
  @ApiPropertyOptional({ type: String, example: '2027-03-01' })
  start!: string;

  @Matches(ISO_DATE_PATTERN, { message: 'Each month needs an end date.' })
  @ApiPropertyOptional({ type: String, example: '2027-03-31' })
  end!: string;
}
