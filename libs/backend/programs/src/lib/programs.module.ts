import { Module } from '@nestjs/common';
import { ProgramEmailsController } from './program-emails.controller';
import { ProgramEmailsService } from './program-emails.service';
import { ProgramMaterialsController } from './program-materials.controller';
import { ProgramMaterialsService } from './program-materials.service';
import { ProgramSessionsController } from './program-sessions.controller';
import { ProgramSessionsService } from './program-sessions.service';
import { ProgramTemplatesController } from './program-templates.controller';
import { ProgramTemplatesService } from './program-templates.service';
import { ProgramsController } from './programs.controller';
import { ProgramsService } from './programs.service';

@Module({
  controllers: [
    ProgramSessionsController,
    ProgramMaterialsController,
    ProgramEmailsController,
    ProgramTemplatesController,
    ProgramsController,
  ],
  providers: [
    ProgramsService,
    ProgramSessionsService,
    ProgramTemplatesService,
    ProgramMaterialsService,
    ProgramEmailsService,
  ],
  exports: [ProgramsService, ProgramSessionsService, ProgramTemplatesService],
})
export class ProgramsModule {}
