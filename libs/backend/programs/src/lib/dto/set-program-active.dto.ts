import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class SetProgramActiveDto {
  @IsBoolean()
  @ApiProperty({ description: 'False moves the program to inactive programs.' })
  active!: boolean;
}
