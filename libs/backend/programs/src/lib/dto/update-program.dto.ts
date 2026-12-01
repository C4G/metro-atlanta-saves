import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateProgramDto } from './create-program.dto';

export class UpdateProgramDto extends PartialType(
  OmitType(CreateProgramDto, ['setup', 'templateId', 'isTemplate'] as const),
) {}
