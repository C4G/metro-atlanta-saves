import { emailGroups, GroupPerson, recipientSummary } from './email-participants-dialog.component';

const person = (id: string, overrides: Partial<GroupPerson> = {}): GroupPerson => ({
  id,
  name: `Person ${id}`,
  email: `${id}@example.com`,
  saved: 0,
  tasksDone: 0,
  receiptsThisMonth: 0,
  isPaid: false,
  ...overrides,
});

describe('emailGroups', () => {
  const people = [
    person('a', { saved: 600, tasksDone: 4, receiptsThisMonth: 1 }),
    person('b', { saved: 200, tasksDone: 1 }),
    person('c'),
    person('d', { saved: 700, isPaid: true, receiptsThisMonth: 2 }),
  ];

  it('sorts people into the program groups', () => {
    const groups = Object.fromEntries(
      emailGroups(people, 500).map(({ key, people }) => [key, people.map(({ id }) => id)]),
    );
    expect(groups).toEqual({
      everyone: ['a', 'b', 'c', 'd'],
      active: ['a', 'b', 'd'],
      below: ['b', 'c'],
      noReceipt: ['b', 'c'],
      ready: ['a'],
    });
  });

  it('leaves out goal groups when the program has no goal', () => {
    expect(emailGroups(people, null).map(({ key }) => key)).toEqual(['everyone', 'active', 'noReceipt']);
  });
});

describe('recipientSummary', () => {
  it('names a few people and counts the rest', () => {
    expect(recipientSummary(['Maya', 'Jo'])).toBe('Maya, Jo');
    expect(recipientSummary(['A', 'B', 'C', 'D', 'E', 'F'])).toBe('A, B, C, D and 2 more');
  });
});
