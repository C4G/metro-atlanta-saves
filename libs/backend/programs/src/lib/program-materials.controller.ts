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
  Res,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  guidFileName,
  IMAGES_DIR,
  ManagedSessionGuard,
  privateDir,
  RoleGuard,
  Roles,
  validateUserAnyRole,
} from '@mas/backend-shared';
import { MAX_MATERIAL_VIDEO_BYTES, UserFull } from '@mas/models';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { SaveMaterialDto } from './dto/save-material.dto';
import { checkMaterialFile, MaterialViewer, parseRange, ProgramMaterialsService } from './program-materials.service';
import { ProgramsService } from './programs.service';

type AuthedRequest = Request & { user: UserFull; headers: Record<string, string | undefined> };

const MATERIAL_UPLOAD = FileInterceptor('file', {
  storage: diskStorage({
    destination: (_, __, callback) => callback(null, privateDir(join(IMAGES_DIR, 'materials'))),
    filename: guidFileName,
  }),
  limits: { fileSize: MAX_MATERIAL_VIDEO_BYTES },
});

@Controller('programs')
@ApiBearerAuth()
@ApiTags('program materials')
@UseGuards(ManagedSessionGuard)
export class ProgramMaterialsController {
  constructor(
    private readonly materials: ProgramMaterialsService,
    private readonly programs: ProgramsService,
  ) {}

  @Get(':id/materials')
  async list(@Req() request: AuthedRequest, @Param('id') id: string) {
    return this.materials.list(id, await this.viewer(request, id));
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Post(':id/materials')
  @UseInterceptors(MATERIAL_UPLOAD)
  async create(
    @Req() request: AuthedRequest,
    @Param('id') id: string,
    @Body() body: SaveMaterialDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const viewer = await this.viewer(request, id);
    return this.materials.create(id, viewer, body, file ? checkMaterialFile(file) : undefined);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Patch(':id/materials/:materialId')
  async update(
    @Req() request: AuthedRequest,
    @Param('id') id: string,
    @Param('materialId') materialId: string,
    @Body() body: SaveMaterialDto,
  ) {
    return this.materials.update(id, materialId, await this.viewer(request, id), body);
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Delete(':id/materials/:materialId')
  @HttpCode(204)
  async remove(@Req() request: AuthedRequest, @Param('id') id: string, @Param('materialId') materialId: string) {
    await this.materials.remove(id, materialId, await this.viewer(request, id));
  }

  @Post(':id/materials/:materialId/views')
  @HttpCode(204)
  async view(@Req() request: AuthedRequest, @Param('id') id: string, @Param('materialId') materialId: string) {
    await this.materials.view(id, materialId, await this.viewer(request, id));
  }

  @Get(':id/materials/:materialId/file')
  async file(
    @Req() request: AuthedRequest,
    @Res() response: Response,
    @Param('id') id: string,
    @Param('materialId') materialId: string,
  ) {
    const { path, size, type, name } = await this.materials.file(id, materialId, await this.viewer(request, id));
    const range = parseRange(request.headers['range'], size);
    response.setHeader('Content-Type', type);
    response.setHeader('Accept-Ranges', 'bytes');
    response.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(name)}"`);
    response.setHeader('Cache-Control', 'private, max-age=300');
    if (range) {
      response.status(206);
      response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
      response.setHeader('Content-Length', String(range.end - range.start + 1));
      createReadStream(path, range).pipe(response);
      return;
    }
    response.setHeader('Content-Length', String(size));
    createReadStream(path).pipe(response);
  }

  private async viewer(request: AuthedRequest, programId: string): Promise<MaterialViewer> {
    const { user } = request;
    if (user.role) {
      const partnerId = await this.programs.getPartnerId(programId);
      if (validateUserAnyRole(request, partnerId)) {
        throw new UnauthorizedException(['You can only see materials for programs your partner runs.']);
      }
      return { userId: user.id, isAdmin: user.role === 'Administrator', isStaff: true };
    }
    if (!(await this.programs.isUserInProgram(user.id, programId))) {
      throw new UnauthorizedException(['You are not enrolled in this program.']);
    }
    return { userId: user.id, isAdmin: false, isStaff: false };
  }
}
