import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsISO8601, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';

export class WorkshopAttendanceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @ApiProperty({ type: String, example: 'Budgeting' })
  workshop!: string;

  @IsBoolean()
  @ApiProperty({ type: Boolean })
  attended!: boolean;
}

export class SaveCheckinDto {
  @IsInt()
  @Min(1)
  @Max(36)
  @ApiProperty({ type: Number, example: 2 })
  month!: number;

  @IsISO8601({ strict: true })
  @ApiProperty({ type: String, example: '2026-10-15T12:00:00.000Z' })
  date!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  @ApiProperty({ type: String, example: 'Set up an automatic transfer on payday.' })
  note!: string;
}
