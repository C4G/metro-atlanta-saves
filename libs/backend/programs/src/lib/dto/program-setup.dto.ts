import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ISO_DATE_PATTERN, SESSION_TIME_ZONES } from '@mas/models';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MonthDatesDto } from './month-dates.dto';
import { MAX_PROGRAM_MONTHS } from './save-monthly-plan.dto';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class MidPayoutDto {
  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS - 1)
  @ApiProperty({ type: Number, example: 2 })
  month!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(9999999)
  @ApiProperty({ type: Number, example: 200 })
  amount!: number;

  @IsBoolean()
  @ApiProperty({ type: Boolean, description: 'Ask the participant for proof they deposited it' })
  proof!: boolean;
}

export class CreditBonusDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(99999)
  @ApiProperty({ type: Number, example: 100 })
  amount!: number;

  @IsInt()
  @Min(1)
  @Max(400)
  @ApiProperty({ type: Number, example: 30 })
  points!: number;
}

export class ProgramSetupDto {
  @IsIn(['monthly', 'total'])
  @ApiProperty({ enum: ['monthly', 'total'] })
  savingsRule!: 'monthly' | 'total';

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(9999999)
  @ApiProperty({ type: Number, example: 100 })
  savingsAmount!: number;

  @IsIn(['savings', 'brokerage'])
  @ApiProperty({ enum: ['savings', 'brokerage'] })
  savingsDestination!: 'savings' | 'brokerage';

  @IsBoolean()
  @ApiProperty({ type: Boolean })
  creditScore!: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreditBonusDto)
  @ApiPropertyOptional({ type: CreditBonusDto, nullable: true })
  creditBonus!: CreditBonusDto | null;

  @IsIn(['final', 'separate'])
  @ApiProperty({ enum: ['final', 'separate'] })
  creditBonusPayment!: 'final' | 'separate';

  @IsBoolean()
  @ApiProperty({ type: Boolean })
  income!: boolean;

  @IsIn(['saved', 'goal'])
  @ApiProperty({ enum: ['saved', 'goal'] })
  matchRule!: 'saved' | 'goal';

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999)
  @ApiProperty({ type: Number, example: 600 })
  matchCap!: number;

  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => MidPayoutDto)
  @ApiProperty({ type: [MidPayoutDto] })
  midPayouts!: MidPayoutDto[];

  @IsIn(['required', 'optional'])
  @ApiProperty({ enum: ['required', 'optional'] })
  checkins!: 'required' | 'optional';

  @IsIn(['in_person', 'hybrid'])
  @ApiProperty({ enum: ['in_person', 'hybrid'] })
  sessionFormat!: 'in_person' | 'hybrid';
}

export class TemplateTaskDto {
  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS)
  month!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  dueDay!: number | null;

  @IsOptional()
  @IsIn([1, 7])
  reminderDaysBefore!: number | null;

  @IsBoolean()
  requiresReview!: boolean;

  @IsOptional()
  @IsString()
  educationalContentId!: string | null;
}

export class TemplateSessionDto {
  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS)
  month!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(31)
  day!: number;

  @Matches(TIME)
  startTime!: string;

  @Matches(TIME)
  endTime!: string;

  @IsIn(SESSION_TIME_ZONES.map(({ value }) => value))
  timeZone!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  place!: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  link!: string | null;

  @IsOptional()
  @IsIn([1, 7])
  reminderDaysBefore!: number | null;
}

export class SaveTemplateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @ApiProperty({ type: String, example: 'Financial Achievement Club 2027' })
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  @ApiPropertyOptional({ type: String, nullable: true })
  description?: string | null;

  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS)
  @ApiProperty({ type: Number, example: 6 })
  months!: number;

  @ValidateNested()
  @Type(() => ProgramSetupDto)
  @ApiProperty({ type: ProgramSetupDto })
  setup!: ProgramSetupDto;

  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  @ApiProperty({ type: [String] })
  workshops!: string[];

  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => TemplateTaskDto)
  @ApiProperty({ type: [TemplateTaskDto] })
  tasks!: TemplateTaskDto[];

  @IsArray()
  @ArrayMaxSize(120)
  @ValidateNested({ each: true })
  @Type(() => TemplateSessionDto)
  @ApiProperty({ type: [TemplateSessionDto] })
  sessions!: TemplateSessionDto[];

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: 'Choose a start date, or leave it blank.' })
  @ApiPropertyOptional({ type: String, nullable: true, example: '2027-03-01' })
  startDate?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PROGRAM_MONTHS)
  @ValidateNested({ each: true })
  @Type(() => MonthDatesDto)
  @ApiPropertyOptional({ type: MonthDatesDto, isArray: true, nullable: true })
  monthDates?: MonthDatesDto[] | null;
}

export class TemplateFromProgramDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @ApiProperty({ type: String })
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  @ApiPropertyOptional({ type: String, nullable: true })
  description?: string | null;
}
