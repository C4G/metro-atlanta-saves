import { CheckpointsService } from './checkpoints.service';

jest.mock('@mas/backend-prisma', () => ({ PrismaService: class {} }));
jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));

describe('Receipt review', () => {
  const setup = () => {
    const updateMany = jest.fn((args) => ({ op: 'images', args }));
    const update = jest.fn((args) => ({ op: 'checkpoint', args }));
    const saved = { id: 'month-id', name: 'Month 1', images: [], user: { email: 'participant@example.com' } };
    const sendCheckpointImageChanged = jest.fn().mockRejectedValue(new Error('Resend unavailable'));
    const service = new CheckpointsService(
      {
        image: { updateMany },
        checkpoint: { update },
        $transaction: jest.fn().mockResolvedValue([{ count: 1 }, saved]),
      } as never,
      { sendCheckpointImageChanged } as never,
    );
    return { service, updateMany, update, sendCheckpointImageChanged };
  };

  it('saves the amount staff entered, who entered it, and verifies the statement', async () => {
    const { service, updateMany, update, sendCheckpointImageChanged } = setup();
    await expect(service.approve('month-id', 180, 'staff-1')).resolves.toEqual({
      id: 'month-id',
      name: 'Month 1',
      images: [],
    });
    expect(updateMany).toHaveBeenCalledWith({ where: { checkpointId: 'month-id' }, data: { imageVerified: true } });
    expect(update.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        savedMoney: 180,
        savingsConfirmedById: 'staff-1',
        savingsConfirmedAt: expect.any(Date),
        savingsRejectedAt: null,
      }),
    );
    expect(sendCheckpointImageChanged).toHaveBeenCalledWith(true, 'participant@example.com', 'Month 1');
  });

  it('records a rejection and clears any amount, even when the email fails', async () => {
    const { service, updateMany, update, sendCheckpointImageChanged } = setup();
    await service.reject('month-id');
    expect(updateMany).toHaveBeenCalledWith({ where: { checkpointId: 'month-id' }, data: { imageVerified: false } });
    expect(update.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ savedMoney: null, savingsConfirmedById: null, savingsRejectedAt: expect.any(Date) }),
    );
    expect(sendCheckpointImageChanged).toHaveBeenCalledWith(false, 'participant@example.com', 'Month 1');
  });

  it('stamps staff edits of the amount and clears the stamp when the amount is removed', () => {
    const { service } = setup();
    expect(service.confirmedBy(undefined, 'staff-1')).toEqual({});
    expect(service.confirmedBy(90, 'staff-1')).toEqual({
      savingsConfirmedAt: expect.any(Date),
      savingsConfirmedById: 'staff-1',
    });
    expect(service.confirmedBy(null, 'staff-1')).toEqual({ savingsConfirmedAt: null, savingsConfirmedById: null });
  });
});
