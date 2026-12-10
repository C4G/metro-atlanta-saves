import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SaveMonthlyProgressDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  application?: string | null;
}
