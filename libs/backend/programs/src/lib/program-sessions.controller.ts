import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ManagedSessionGuard, RoleGuard, Roles, validateUserAnyRole } from '@mas/backend-shared';
import { UserFull } from '@mas/models';
import { SaveProgramSessionDto } from './dto/save-program-session.dto';
import { ProgramSessionsService } from './program-sessions.service';
import { ProgramsService } from './programs.service';

type AuthedRequest = Request & { user: UserFull };

@Controller('programs')
@ApiBearerAuth()
@ApiTags('program sessions')
@UseGuards(ManagedSessionGuard)
export class ProgramSessionsController {
  constructor(
    private readonly sessions: ProgramSessionsService,
    private readonly programs: ProgramsService,
  ) {}

  @Get('sessions/calendar')
  calendar(@Req() request: AuthedRequest) {
    return this.sessions.calendar(request.user);
  }

  @Get(':id/sessions')
  async list(@Req() request: AuthedRequest, @Param('id') id: string) {
    if (request.user.role) {
      await this.assertManages(request, id);
      return this.sessions.list(id);
    }
    return this.sessions.listForParticipant(id, request.user.id);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Post(':id/sessions')
  async create(@Req() request: AuthedRequest, @Param('id') id: string, @Body() body: SaveProgramSessionDto) {
    await this.assertManages(request, id);
    return this.sessions.create(id, body);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Patch(':id/sessions/:sessionId')
  async update(
    @Req() request: AuthedRequest,
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body() body: SaveProgramSessionDto,
  ) {
    await this.assertManages(request, id);
    return this.sessions.update(id, sessionId, body);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Delete(':id/sessions/:sessionId')
  @HttpCode(204)
  async remove(@Req() request: AuthedRequest, @Param('id') id: string, @Param('sessionId') sessionId: string) {
    await this.assertManages(request, id);
    await this.sessions.remove(id, sessionId);
  }

  private async assertManages(request: AuthedRequest, programId: string) {
    const partnerId = await this.programs.getPartnerId(programId);
    if (validateUserAnyRole(request, partnerId)) {
      throw new UnauthorizedException(['You can only manage sessions for programs your partner runs.']);
    }
  }
}
