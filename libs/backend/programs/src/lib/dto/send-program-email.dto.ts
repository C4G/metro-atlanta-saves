import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SendProgramEmailDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @ApiProperty({ type: String, example: 'November receipts are due Sunday' })
  subject!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  @ApiProperty({ type: String, example: 'Hi [First name], a reminder that November receipts are due Sunday.' })
  body!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @ApiProperty({ type: [String] })
  userIds!: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @ApiProperty({ type: String, example: 'Active participants' })
  groupLabel!: string;
}
