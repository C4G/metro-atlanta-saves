import { Body, Controller, Get, Param, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ManagedSessionGuard, RoleGuard, Roles, validateUserAnyRole } from '@mas/backend-shared';
import { UserFull } from '@mas/models';
import { SendProgramEmailDto } from './dto/send-program-email.dto';
import { ProgramEmailsService } from './program-emails.service';
import { ProgramsService } from './programs.service';

type AuthedRequest = Request & { user: UserFull };

@Controller('programs')
@ApiBearerAuth()
@ApiTags('program emails')
@UseGuards(ManagedSessionGuard)
export class ProgramEmailsController {
  constructor(
    private readonly emails: ProgramEmailsService,
    private readonly programs: ProgramsService,
  ) {}

  @Get(':id/coordinators')
  async coordinators(@Req() request: AuthedRequest, @Param('id') id: string) {
    if (request.user.role) await this.assertManages(request, id);
    else if (!(await this.programs.isUserInProgram(request.user.id, id))) {
      throw new UnauthorizedException(['You are not enrolled in this program.']);
    }
    return this.emails.coordinators(id);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Get(':id/emails')
  async list(@Req() request: AuthedRequest, @Param('id') id: string) {
    await this.assertManages(request, id);
    return this.emails.list(id);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Post(':id/emails')
  async send(@Req() request: AuthedRequest, @Param('id') id: string, @Body() body: SendProgramEmailDto) {
    await this.assertManages(request, id);
    return this.emails.send(id, request.user, body);
  }

  private async assertManages(request: AuthedRequest, programId: string) {
    const partnerId = await this.programs.getPartnerId(programId);
    if (validateUserAnyRole(request, partnerId)) {
      throw new UnauthorizedException(['You can only email participants in programs your partner runs.']);
    }
  }
}
