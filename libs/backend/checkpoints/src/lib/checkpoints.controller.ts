import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CheckpointsService } from './checkpoints.service';
import { ProgramsService } from '@mas/backend-programs';
import { CreateCheckpointDto } from './dto/create-checkpoint.dto';
import {
  ManagedSessionGuard,
  RoleGuard,
  Roles,
  validateUserAnyRole,
  validateUserIsAdminOrStaff,
} from '@mas/backend-shared';
import { UserFull } from '@mas/models';
import { UsersService } from '@mas/backend-users';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '@mas/backend-prisma';
import { SaveMonthlyProgressDto } from './dto/save-monthly-progress.dto';
import { ConfirmSavingsDto } from './dto/confirm-savings.dto';

@UseGuards(ManagedSessionGuard)
@Controller('checkpoints')
@ApiBearerAuth()
@ApiTags('checkpoints')
export class CheckpointsController {
  constructor(
    private readonly checkpointsService: CheckpointsService,
    private readonly programsService: ProgramsService,
    private readonly usersService: UsersService,
    private readonly prismaService: PrismaService,
  ) {}

  @Get('my/program/:programId')
  getMyProgress(@Req() request: Request & { user: UserFull }, @Param('programId') programId: string) {
    return this.checkpointsService.getParticipantProgress(request.user.id, programId);
  }

  @Put('my/program/:programId/month/:name')
  saveMyProgress(
    @Req() request: Request & { user: UserFull },
    @Param('programId') programId: string,
    @Param('name') name: string,
    @Body() body: SaveMonthlyProgressDto,
  ) {
    return this.checkpointsService.saveParticipantProgress(request.user.id, programId, name, body);
  }

  @Post('my/program/:programId/month/:name/receipt-checkpoint')
  ensureMyReceiptMonth(
    @Req() request: Request & { user: UserFull },
    @Param('programId') programId: string,
    @Param('name') name: string,
  ) {
    return this.checkpointsService.ensureParticipantReceiptMonth(request.user.id, programId, name);
  }

  @Post()
  async create(@Req() request: Request & { user: UserFull }, @Body() createCheckpointDto: CreateCheckpointDto) {
    this.assertStaffForSavings(request, createCheckpointDto.savedMoney);
    const program = await this.programsService.findOne(createCheckpointDto.programId);
    const userOnProgram = await this.prismaService.usersOnPrograms.count({
      where: {
        userId: createCheckpointDto.userId,
        programId: createCheckpointDto.programId,
      },
    });
    const checkpointName = await this.prismaService.checkpointName.findFirst({
      where: { name: createCheckpointDto.name },
    });
    if (!checkpointName) {
      throw new BadRequestException(['That checkpoint name does not exist']);
    }
    if (userOnProgram === 0 && validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only add checkpoints for your associated program']);
    }
    return this.checkpointsService.create(createCheckpointDto, request.user.id);
  }

  @Get()
  @UseGuards(RoleGuard)
  @Roles('Administrator')
  findAll() {
    return this.checkpointsService.findAll();
  }

  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  @Post('program/:programId/user/:userId/month/:name/receipt-checkpoint')
  async ensureReceiptMonth(
    @Req() request: Request & { user: UserFull },
    @Param('programId') programId: string,
    @Param('userId') userId: string,
    @Param('name') name: string,
  ) {
    const program = await this.programsService.findOne(programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only add receipts for programs managed by your partner.']);
    }
    return this.checkpointsService.ensureParticipantReceiptMonth(userId, programId, name);
  }

  @Get('program/:programId/user/:userId')
  async findAllForUserAndPrograms(
    @Req() request: Request & { user: UserFull },
    @Param('programId') programId: string,
    @Param('userId') userId: string,
  ) {
    const program = await this.programsService.findOne(programId);
    const user = await this.usersService.findOne(userId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only get checkpoints for your associated program']);
    }
    if (!user) {
      throw new BadRequestException(['That user does not exist']);
    }
    return this.checkpointsService.findAllForUserAndProgram(programId, userId);
  }

  @Get(':id')
  async findOne(@Req() request: Request & { user: UserFull }, @Param('id') id: string) {
    const checkpoint = await this.checkpointsService.findOne(id);
    if (checkpoint == null) {
      throw new BadRequestException(['You can only get checkpoints for your associated program']);
    }
    const program = await this.programsService.findOne(checkpoint.programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only get checkpoints for your associated program']);
    }
    return checkpoint;
  }

  @Patch(':id')
  async update(
    @Req() request: Request & { user: UserFull },
    @Param('id') id: string,
    @Body() updateCheckpointDto: Partial<CreateCheckpointDto>,
  ) {
    this.assertStaffForSavings(request, updateCheckpointDto.savedMoney);
    const checkpoint = await this.checkpointsService.findOne(id);
    if (checkpoint == null) {
      throw new BadRequestException(['You can only get checkpoints for your associated program']);
    }
    const program = await this.programsService.findOne(checkpoint.programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only get checkpoints for your associated program']);
    }
    return this.checkpointsService.update(id, updateCheckpointDto, request.user.id);
  }

  @Delete(':id')
  async remove(@Req() request: Request & { user: UserFull }, @Param('id') id: string) {
    const checkpoint = await this.checkpointsService.findOne(id);
    if (checkpoint == null) {
      throw new BadRequestException(['That checkpoint does not exist']);
    }
    const program = await this.programsService.findOne(checkpoint.programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only delete checkpoints for your associated program']);
    }
    return this.checkpointsService.remove(id);
  }

  @Post(':id/approve')
  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  async approve(
    @Req() request: Request & { user: UserFull },
    @Param('id') id: string,
    @Body() { savedMoney }: ConfirmSavingsDto,
  ) {
    const checkpoint = await this.prismaService.checkpoint.findUnique({
      where: { id },
      include: { images: true },
    });
    if (checkpoint == null) {
      throw new BadRequestException(['That checkpoint does not exist']);
    }
    if (checkpoint.images.length === 0) {
      throw new BadRequestException(['Upload a statement for this month before approving it.']);
    }
    const program = await this.programsService.findOne(checkpoint.programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only approve images for your associated program']);
    }
    return this.checkpointsService.approve(id, savedMoney, request.user.id);
  }

  @Post(':id/reject')
  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  async reject(@Req() request: Request & { user: UserFull }, @Param('id') id: string) {
    const checkpoint = await this.checkpointsService.findOne(id);
    if (checkpoint == null) {
      throw new BadRequestException(['That checkpoint does not exist']);
    }
    const program = await this.programsService.findOne(checkpoint.programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only reject images for your associated program']);
    }
    if (checkpoint.savedMoney !== null) {
      throw new BadRequestException(['This month is already approved. Change the amount instead.']);
    }
    return this.checkpointsService.reject(id);
  }

  @Put(':id/savings')
  @UseGuards(RoleGuard)
  @Roles('Administrator', 'Partner_Staff')
  async updateSavings(
    @Req() request: Request & { user: UserFull },
    @Param('id') id: string,
    @Body() { savedMoney }: ConfirmSavingsDto,
  ) {
    const checkpoint = await this.checkpointsService.findOne(id);
    if (checkpoint == null) {
      throw new BadRequestException(['That checkpoint does not exist']);
    }
    const program = await this.programsService.findOne(checkpoint.programId);
    if (validateUserAnyRole(request, program.partnerId)) {
      throw new UnauthorizedException(['You can only change savings for your associated program']);
    }
    if (checkpoint.savedMoney === null) {
      throw new BadRequestException(['Approve the statement for this month first.']);
    }
    return this.checkpointsService.updateSavings(id, savedMoney, request.user.id);
  }

  private assertStaffForSavings(request: Request & { user: UserFull }, savedMoney: number | null | undefined) {
    if (savedMoney !== undefined && !validateUserIsAdminOrStaff(request)) {
      throw new ForbiddenException(['Your program team enters the amount saved after checking your statement.']);
    }
  }
}
