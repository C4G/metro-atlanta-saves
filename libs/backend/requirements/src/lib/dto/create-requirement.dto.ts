import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateRequirementDto {
  @IsString()
  @IsNotEmpty()
  @ApiProperty({
    type: String,
    example: 'Requirement Name',
    description: 'The name of the requirement',
  })
  name!: string;

  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    example: 'Attend the in-person meetup and check in with the program coordinator.',
    description: 'Instructions for an action the learner can manually mark as complete',
  })
  actionInstructions?: string | null;

  @IsDateString()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    example: '2026-11-15T23:59:00.000Z',
    description: 'The shared due timestamp for this requirement across the program',
  })
  dueAt?: string | null;

  @IsIn([1, 7])
  @IsOptional()
  @ApiPropertyOptional({
    type: Number,
    enum: [1, 7],
    nullable: true,
    description: 'Send one email reminder one or seven calendar days before the shared due timestamp',
  })
  reminderDaysBefore?: number | null;

  @IsBoolean()
  @IsOptional()
  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Whether staff review the task in Tasks review after it is marked done',
  })
  requiresReview?: boolean;

  @IsInt()
  @Min(1)
  @Max(36)
  @IsOptional()
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 2,
    description: 'The 1-based program month this task belongs to',
  })
  month?: number | null;

  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    example: '12345678-1234-1234-1234-123456789012',
    description: 'The id of the educaational content to be completed for this requirement',
  })
  educationalContentId?: string;
}
