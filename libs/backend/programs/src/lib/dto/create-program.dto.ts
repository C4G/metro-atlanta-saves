import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CheckpointName } from '@mas/prisma-client';
import { Type } from 'class-transformer';
import { MonthDatesDto } from './month-dates.dto';
import { ProgramSetupDto } from './program-setup.dto';
import { MAX_PROGRAM_MONTHS } from './save-monthly-plan.dto';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  ValidateNested,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

function IsAfterStartDate(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isAfterStartDate',
      target: (object as any).constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: string, args: ValidationArguments) {
          const startDate = (args.object as any).startDate;
          if (!value || !startDate) return true;
          return new Date(value) > new Date(startDate);
        },
        defaultMessage() {
          return 'End date must be after start date';
        },
      },
    });
  };
}

export class CreateProgramDto {
  @IsString()
  @IsNotEmpty()
  @ApiProperty({
    type: String,
    example: 'Program Name',
    description: 'The name of the program',
  })
  name!: string;

  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Program description',
    description: 'The description of the program',
  })
  description?: string | null;

  @IsString()
  @IsNotEmpty()
  @ApiProperty({
    type: String,
    example: '12345678-1234-1234-1234-123456789012',
    description: 'The partner organization id that is running the program',
  })
  partnerId!: string;

  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    example: '2024-01-01T00:00:00.000Z',
    description: 'the start date of the program',
  })
  startDate?: string;

  @IsAfterStartDate()
  @IsString()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    example: '2024-01-01T00:00:00.000Z',
    description: 'the end date of the program',
  })
  endDate?: string;

  @IsArray()
  @IsOptional()
  @ApiPropertyOptional({
    type: String,
    example: [{ name: 'Month 1' }],
    description: 'list of checkpoint names',
  })
  checkpointNames?: CheckpointName[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(9999999)
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 1000,
    description: 'How much a participant must save to receive the end-of-program payout',
  })
  savingsGoal?: number | null;

  @IsBoolean()
  @IsOptional()
  @ApiPropertyOptional({
    type: Boolean,
    example: false,
    description: 'Whether this program is a template that can be cloned',
  })
  isTemplate?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProgramSetupDto)
  @ApiPropertyOptional({ type: ProgramSetupDto, description: 'What the program tracks; admins only' })
  setup?: ProgramSetupDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  @ApiPropertyOptional({ type: [String], example: ['Orientation', 'Budgeting'] })
  workshops?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS)
  @ApiPropertyOptional({ type: Number, example: 6, description: 'How many months the program runs' })
  months?: number;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional({ type: String, description: 'Start from this template' })
  templateId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PROGRAM_MONTHS)
  @ValidateNested({ each: true })
  @Type(() => MonthDatesDto)
  @ApiPropertyOptional({
    type: MonthDatesDto,
    isArray: true,
    nullable: true,
    description: 'Dates for each program month. Leave out to use automatic month dates.',
  })
  monthDates?: MonthDatesDto[] | null;
}
