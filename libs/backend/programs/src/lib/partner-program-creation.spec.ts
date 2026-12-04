import { BadRequestException, UnauthorizedException } from '@nestjs/common';

jest.mock('@mas/backend-prisma', () => ({ PrismaService: class {} }));
jest.mock('@mas/backend-shared', () => ({
  ...jest.requireActual('../../../shared/src/lib/util/validate-user-any-role'),
  ...jest.requireActual('../../../shared/src/lib/util/validate-user-is-admin-or-staff'),
  ...jest.requireActual('../../../shared/src/lib/util/decorator/role.decorator'),
  ...jest.requireActual('../../../shared/src/lib/util/guard/role.guard'),
  ...jest.requireActual('../../../shared/src/lib/util/is-user-admin'),
  ManagedSessionGuard: class {},
}));
import { ProgramTemplatesController } from './program-templates.controller';
import { ProgramsController } from './programs.controller';

describe('Partner staff creating programs', () => {
  const create = jest.fn();
  const controller = new ProgramsController({ create } as never);
  const request = (role: string) => ({ user: { id: 'user-1', role, partnerId: 'partner-1' } }) as never;
  const body = { name: 'Fall cohort', partnerId: 'partner-1', templateId: 'template-1' };

  beforeEach(() => create.mockReset());

  it('creates a program for their partner from a template, keeping the template setup', () => {
    controller.create(request('Partner_Staff'), 'partner-1', {
      ...body,
      setup: { creditScore: false } as never,
      isTemplate: true,
    });
    expect(create).toHaveBeenCalledWith('partner-1', body);
  });

  it('needs a template', () => {
    expect(() =>
      controller.create(request('Partner_Staff'), 'partner-1', { name: 'Blank', partnerId: 'partner-1' }),
    ).toThrow(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('only creates programs for their own partner', () => {
    expect(() => controller.create(request('Partner_Staff'), 'partner-2', body)).toThrow(UnauthorizedException);
    expect(create).not.toHaveBeenCalled();
  });

  it('leaves admins free to start blank with any setup', () => {
    const blank = { name: 'Blank', partnerId: 'partner-2', setup: { creditScore: false } as never };
    controller.create(request('Administrator'), 'partner-2', blank);
    expect(create).toHaveBeenCalledWith('partner-2', blank);
  });
});

describe('Who can use templates', () => {
  const roles = (method: keyof ProgramTemplatesController) =>
    Reflect.getMetadata('roles', ProgramTemplatesController.prototype[method]);

  it('lets partner staff read templates but only admins change them', () => {
    expect(roles('list')).toEqual(['Administrator', 'Partner_Staff']);
    expect(roles('get')).toEqual(['Administrator', 'Partner_Staff']);
    for (const method of ['create', 'fromProgram', 'duplicate', 'update', 'remove'] as const) {
      expect(roles(method)).toEqual(['Administrator']);
    }
  });
});
