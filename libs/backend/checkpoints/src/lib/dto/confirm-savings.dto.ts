import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

export class ConfirmSavingsDto {
  @IsNumber({ maxDecimalPlaces: 2, allowInfinity: false, allowNaN: false }, { message: 'Enter the amount saved.' })
  @Min(0, { message: 'Enter an amount of 0 or more.' })
  @Max(1_000_000, { message: 'Enter an amount under $1,000,000.' })
  @ApiProperty({ example: 180, description: 'Amount saved this month, checked against the statement.' })
  savedMoney!: number;
}
