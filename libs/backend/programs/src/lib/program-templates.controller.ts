import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ManagedSessionGuard, RoleGuard, Roles } from '@mas/backend-shared';
import { UserFull } from '@mas/models';
import { SaveTemplateDto, TemplateFromProgramDto } from './dto/program-setup.dto';
import { ProgramTemplatesService } from './program-templates.service';

type AuthedRequest = Request & { user: UserFull };

@Controller('program-templates')
@ApiBearerAuth()
@ApiTags('program templates')
@UseGuards(ManagedSessionGuard, RoleGuard)
export class ProgramTemplatesController {
  constructor(private readonly templates: ProgramTemplatesService) {}

  @Get()
  @Roles('Administrator', 'Partner_Staff')
  list() {
    return this.templates.list();
  }

  @Get(':id')
  @Roles('Administrator', 'Partner_Staff')
  get(@Param('id') id: string) {
    return this.templates.get(id);
  }

  @Post()
  @Roles('Administrator')
  create(@Req() request: AuthedRequest, @Body() body: SaveTemplateDto) {
    return this.templates.create(body, request.user.id);
  }

  @Post('from-program/:programId')
  @Roles('Administrator')
  fromProgram(
    @Req() request: AuthedRequest,
    @Param('programId') programId: string,
    @Body() body: TemplateFromProgramDto,
  ) {
    return this.templates.fromProgram(programId, body, request.user.id);
  }

  @Post(':id/duplicate')
  @Roles('Administrator')
  duplicate(@Req() request: AuthedRequest, @Param('id') id: string) {
    return this.templates.duplicate(id, request.user.id);
  }

  @Patch(':id')
  @Roles('Administrator')
  update(@Req() request: AuthedRequest, @Param('id') id: string, @Body() body: SaveTemplateDto) {
    return this.templates.update(id, body, request.user.id);
  }

  @Delete(':id')
  @Roles('Administrator')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.templates.remove(id);
  }
}
