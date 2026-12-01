import { Module } from '@nestjs/common';
import { ProgramMaterialsController } from './program-materials.controller';
import { ProgramMaterialsService } from './program-materials.service';
import { ProgramSessionsController } from './program-sessions.controller';
import { ProgramSessionsService } from './program-sessions.service';
import { ProgramTemplatesController } from './program-templates.controller';
import { ProgramTemplatesService } from './program-templates.service';
import { ProgramsController } from './programs.controller';
import { ProgramsService } from './programs.service';

@Module({
  controllers: [ProgramSessionsController, ProgramMaterialsController, ProgramTemplatesController, ProgramsController],
  providers: [ProgramsService, ProgramSessionsService, ProgramTemplatesService, ProgramMaterialsService],
  exports: [ProgramsService, ProgramSessionsService, ProgramTemplatesService],
})
export class ProgramsModule {}
