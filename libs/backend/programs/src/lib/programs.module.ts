import { Module } from '@nestjs/common';
import { ProgramSessionsController } from './program-sessions.controller';
import { ProgramSessionsService } from './program-sessions.service';
import { ProgramsController } from './programs.controller';
import { ProgramsService } from './programs.service';

@Module({
  controllers: [ProgramSessionsController, ProgramsController],
  providers: [ProgramsService, ProgramSessionsService],
  exports: [ProgramsService, ProgramSessionsService],
})
export class ProgramsModule {}
