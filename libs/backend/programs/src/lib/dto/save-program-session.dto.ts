import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SESSION_TIME_ZONES } from '@mas/models';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min } from 'class-validator';
import { MAX_PROGRAM_MONTHS } from './save-monthly-plan.dto';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class SaveProgramSessionDto {
  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS)
  @ApiProperty({ type: Number, example: 4, description: 'The 1-based program month the session belongs to' })
  month!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @ApiProperty({ type: String, example: 'Month 4 group check-in' })
  name!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @ApiProperty({ type: String, example: '2026-11-23', description: 'The session date in its own time zone' })
  date!: string;

  @Matches(TIME)
  @ApiProperty({ type: String, example: '18:00' })
  startTime!: string;

  @Matches(TIME)
  @ApiProperty({ type: String, example: '19:30' })
  endTime!: string;

  @IsIn(SESSION_TIME_ZONES.map(({ value }) => value))
  @ApiProperty({ type: String, example: 'America/New_York' })
  timeZone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @ApiPropertyOptional({ type: String, nullable: true, example: 'Westside Library, Room B' })
  place?: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  @ApiPropertyOptional({ type: String, nullable: true, example: 'https://zoom.us/j/84213307715' })
  link?: string | null;

  @IsOptional()
  @IsIn([1, 7])
  @ApiPropertyOptional({ type: Number, enum: [1, 7], nullable: true })
  reminderDaysBefore?: number | null;
}
