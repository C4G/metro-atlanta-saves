import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from 'class-validator';
import { MAX_PROGRAM_MONTHS } from './save-monthly-plan.dto';

const toNumber = ({ value }: { value: unknown }) => (value === '' || value == null ? null : Number(value));
const toBoolean = ({ value }: { value: unknown }) => value === true || value === 'true';
const toText = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

export class SaveMaterialDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  @Transform(toText)
  @ApiPropertyOptional({ type: String, example: 'Credit and debt workshop' })
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(toText)
  @ApiPropertyOptional({ type: String, nullable: true })
  description?: string | null;

  @IsOptional()
  @IsIn(['video', 'slides', 'document', 'image', 'link'])
  @ApiPropertyOptional({ enum: ['video', 'slides', 'document', 'image', 'link'] })
  kind?: 'video' | 'slides' | 'document' | 'image' | 'link';

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  @Max(MAX_PROGRAM_MONTHS)
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Show it in this month; empty for the whole program',
  })
  month?: number | null;

  @IsOptional()
  @IsString()
  @Transform(toText)
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Attach it to this session' })
  sessionId?: string | null;

  @IsOptional()
  @Transform(toText)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  @ApiPropertyOptional({ type: String, nullable: true, example: 'https://www.youtube.com/watch?v=abc' })
  url?: string | null;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  @ApiPropertyOptional({ type: Boolean, description: 'Admins only: show it in every program' })
  everyProgram?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  @ApiPropertyOptional({ type: Boolean, description: 'Email participants that it is up' })
  notify?: boolean;
}
