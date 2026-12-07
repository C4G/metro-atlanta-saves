import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class ConfirmSavingsDto {
  @IsNumber({ maxDecimalPlaces: 2, allowInfinity: false, allowNaN: false }, { message: 'Enter the amount saved.' })
  @Min(0, { message: 'Enter an amount of 0 or more.' })
  @Max(1_000_000, { message: 'Enter an amount under $1,000,000.' })
  @ApiProperty({ example: 180, description: 'Amount saved this month, checked against the statement.' })
  savedMoney!: number;

  @IsOptional()
  @IsInt({ message: 'Enter the credit score as a whole number.' })
  @Min(0, { message: 'Enter a credit score of 0 or more.' })
  @Max(1000, { message: 'Enter a credit score under 1,000.' })
  @ApiPropertyOptional({ example: 640, nullable: true, description: 'Credit score staff read for this month.' })
  creditScore?: number | null;
}
