import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { AuthStore } from '@mas/frontend-shared-auth';
import { ProgramsStore, UsersOnProgramsStore } from '@mas/frontend-shared-data-access';
import { BehaviorSubject } from 'rxjs';
import ProgressComponent from './progress.component';

describe('ProgressComponent', () => {
  const setRequirementCompletion = jest.fn();
  const task = (requirementId: string, month: number | null, isCompleted: boolean) => ({
    requirementId,
    requirementName: `Task ${requirementId}`,
    month,
    isCompleted,
    dueAt: null,
    actionInstructions: null,
    isActionRequirement: false,
    completionLink: null,
  });
  const fragment = new BehaviorSubject<string | null>(null);

  const setup = (checkpoints: unknown[] = []) => {
    const start = new Date();
    start.setDate(1);
    start.setMonth(start.getMonth() - 1);
    TestBed.configureTestingModule({
      imports: [ProgressComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
        { provide: ActivatedRoute, useValue: { fragment } },
        {
          provide: AuthStore,
          useValue: {
            user: signal({ id: 'user-1' }),
            isAdmin: signal(false),
            isStaff: signal(false),
            fullName: signal('Brianna Lee'),
          },
        },
        { provide: ProgramsStore, useValue: { program: signal({ startDate: start.toISOString() }) } },
        {
          provide: UsersOnProgramsStore,
          useValue: {
            userProgramProgress: signal([
              task('a', 1, true),
              task('b', 2, false),
              task('c', 2, true),
              task('d', null, false),
            ]),
            savingRequirementIds: signal([]),
            setRequirementCompletion,
            getUserOnProgram: jest.fn(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ProgressComponent);
    fixture.componentRef.setInput('id', 'program-1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/checkpoints/my/program/program-1').flush({
      checkpointNames: ['Month 1', 'Month 2', 'Month 3'].map((name) => ({ name, type: 'Savings', sequence: 999 })),
      checkpoints,
    });
    http.match(() => true).forEach((request) => request.flush([]));
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    return { fixture, element };
  };
  afterEach(() => {
    setRequirementCompletion.mockReset();
    fragment.next(null);
    TestBed.resetTestingModule();
  });

  it('opens the current month with its tasks and leaves out tasks without a month', () => {
    const { element } = setup();
    expect(element.querySelector('ol [aria-current="step"]')?.textContent).toContain('Month 2');
    expect(element.querySelector('[role="status"][aria-live="polite"]')?.textContent).toContain('This month');
    const month = element.querySelector('[aria-labelledby="month-heading-2"]');
    expect(month?.textContent).toContain('This month');
    expect(Array.from(month?.querySelectorAll('ul label') ?? []).map((item) => item.id)).toEqual(['b', 'c']);
    expect(element.textContent).not.toContain('Task d');
    expect(element.textContent).not.toContain('Earlier receipts without a month');
  });

  it('checks and unchecks tasks through the participant store', () => {
    const { element } = setup();
    element.querySelector<HTMLInputElement>('#b input')?.click();
    expect(setRequirementCompletion).toHaveBeenCalledWith({ requirementId: 'b', isCompleted: true });
    element.querySelector<HTMLInputElement>('#c input')?.click();
    expect(setRequirementCompletion).toHaveBeenLastCalledWith({ requirementId: 'c', isCompleted: false });
  });

  it('moves between months and follows calendar links to a task', () => {
    const { fixture, element } = setup();
    element.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')?.click();
    fixture.detectChanges();
    expect(element.querySelector('#month-heading-1')).not.toBeNull();
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')?.disabled).toBe(true);

    const current = Array.from(element.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('This month'),
    );
    expect(current?.disabled).toBe(false);
    current?.click();
    fixture.detectChanges();
    expect(element.querySelector('#month-heading-2')).not.toBeNull();
    expect(current?.disabled).toBe(true);
    const dots = element.querySelectorAll<HTMLButtonElement>('[aria-label="Jump to a month"] button');
    expect(dots.length).toBe(3);
    dots[2].click();
    fixture.detectChanges();
    expect(element.querySelector('#month-heading-3')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')?.click();
    fixture.detectChanges();
    fragment.next('b');
    fixture.detectChanges();
    expect(element.querySelector('#month-heading-2')).not.toBeNull();
  });

  it('leaves the amount to the program team and saves only the participant’s own fields', () => {
    const { element } = setup();
    const update = element.querySelector('[aria-labelledby="update-heading-2"]');
    expect(update?.querySelector('#saved-2')).toBeNull();
    expect(update?.textContent).toContain('Not entered yet');
    update?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    const request = TestBed.inject(HttpTestingController).expectOne((req) => req.method === 'PUT');
    expect(request.request.body).toEqual({ creditScore: null, application: '' });
  });

  it('shows the amount staff confirmed and statements still waiting', () => {
    const image = { id: 'img', imageVerified: false, createdAt: '2026-11-02T12:00:00.000Z' };
    const { fixture, element } = setup([
      {
        id: 'm1',
        name: 'Month 1',
        savedMoney: 180,
        updatedAt: image.createdAt,
        images: [{ ...image, imageVerified: true }],
      },
      { id: 'm2', name: 'Month 2', savedMoney: null, updatedAt: image.createdAt, images: [image] },
    ]);
    expect(element.querySelector('[aria-labelledby="update-heading-2"]')?.textContent).toContain('Waiting for review');
    element.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')?.click();
    fixture.detectChanges();
    const first = element.querySelector('[aria-labelledby="update-heading-1"]')?.textContent;
    expect(first).toContain('$180.00');
    expect(first).toContain('Confirmed by your program team');
  });
});
