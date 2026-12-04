import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class SaveMonthlyProgressDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  creditScore?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  application?: string | null;
}
