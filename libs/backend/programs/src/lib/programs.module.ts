import { Module } from '@nestjs/common';
import { ProgramSessionsController } from './program-sessions.controller';
import { ProgramSessionsService } from './program-sessions.service';
import { ProgramTemplatesController } from './program-templates.controller';
import { ProgramTemplatesService } from './program-templates.service';
import { ProgramsController } from './programs.controller';
import { ProgramsService } from './programs.service';

@Module({
  controllers: [ProgramSessionsController, ProgramTemplatesController, ProgramsController],
  providers: [ProgramsService, ProgramSessionsService, ProgramTemplatesService],
  exports: [ProgramsService, ProgramSessionsService, ProgramTemplatesService],
})
export class ProgramsModule {}
