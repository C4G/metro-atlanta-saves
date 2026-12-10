import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { AuthStore } from '@mas/frontend-shared-auth';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import {
  payoutStatus,
  ProgramEmailsStore,
  ProgramPaymentsStore,
  ProgramsStore,
  TaskReviewStore,
} from '@mas/frontend-shared-data-access';
import { FIRST_NAME_TOKEN, ProgramEmailView } from '@mas/models';
import { CONTROL, CONTROL_SM, CONTROL_SOLID, FIELD, LABEL } from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';

export type EmailGroupKey = 'everyone' | 'active' | 'below' | 'noReceipt' | 'ready' | 'chosen';

export type EmailRecipient = { id: string; name: string; email: string };

export type EmailGroup = { key: EmailGroupKey; label: string; people: EmailRecipient[] };

export type GroupPerson = EmailRecipient & {
  saved: number;
  tasksDone: number;
  receiptsThisMonth: number;
  isPaid: boolean;
};

export const emailGroups = (people: GroupPerson[], goal: number | null): EmailGroup[] => [
  { key: 'everyone', label: 'Everyone', people },
  { key: 'active', label: 'Active', people: people.filter(({ saved, tasksDone }) => saved > 0 || tasksDone > 0) },
  ...(goal == null
    ? []
    : [
        {
          key: 'below' as const,
          label: 'Below goal',
          people: people.filter(
            (person) => payoutStatus({ isPaid: person.isPaid, saved: person.saved, goal }) === 'below',
          ),
        },
      ]),
  {
    key: 'noReceipt',
    label: 'No receipt this month',
    people: people.filter(({ receiptsThisMonth }) => receiptsThisMonth === 0),
  },
  ...(goal == null
    ? []
    : [
        {
          key: 'ready' as const,
          label: 'Ready to pay',
          people: people.filter(
            (person) => payoutStatus({ isPaid: person.isPaid, saved: person.saved, goal }) === 'ready',
          ),
        },
      ]),
];

export const recipientSummary = (names: string[], shown = 4) =>
  names.length <= shown ? names.join(', ') : `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`;

const CHIP =
  'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-default disabled:opacity-45';

@Component({
  selector: 'mas-email-participants-dialog',
  imports: [MatIcon, SpinnerComponent, WindowFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame
      heading="Email participants"
      headingId="email-participants-heading"
      [subtitle]="programs.programName()"
      [busy]="emails.sending()"
    >
      <form class="flex flex-col gap-4 p-4 sm:p-5" (submit)="$event.preventDefault(); send()">
        <fieldset class="flex flex-col gap-2">
          <legend [class]="labelClass + ' mb-2'">To</legend>
          <div class="flex flex-wrap gap-1.5">
            @for (group of groups(); track group.key) {
              <button
                type="button"
                [class]="chipClass(group.key)"
                [attr.aria-pressed]="groupKey() === group.key"
                [disabled]="!group.people.length"
                (click)="groupKey.set(group.key)"
              >
                {{ group.label }}
                <span class="font-normal tabular-nums opacity-80">{{ group.people.length }}</span>
              </button>
            }
            <button
              type="button"
              [class]="chipClass('chosen')"
              [attr.aria-pressed]="groupKey() === 'chosen'"
              [disabled]="!everyone().length"
              (click)="groupKey.set('chosen')"
            >
              Choose people
              @if (chosen().size) {
                <span class="font-normal tabular-nums opacity-80">{{ chosen().size }}</span>
              }
            </button>
          </div>

          @if (groupKey() === 'chosen') {
            <div class="rounded-xl border border-brand/25 bg-surface-raised/50">
              <div class="flex items-center justify-between gap-2 border-b border-outline/45 px-3 py-1.5">
                <span class="text-xs text-ink-muted">{{ chosen().size }} of {{ everyone().length }} chosen</span>
                <button
                  type="button"
                  class="min-h-8 rounded-lg px-2 text-xs font-bold text-brand-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  (click)="toggleAll()"
                >
                  {{ chosen().size === everyone().length ? 'Clear all' : 'Choose all' }}
                </button>
              </div>
              <ul class="max-h-52 overflow-y-auto px-3 py-1" aria-label="Participants">
                @for (person of everyone(); track person.id) {
                  @let isChosen = chosen().has(person.id);
                  <li class="border-b border-outline/35 last:border-b-0">
                    <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                      <input type="checkbox" class="peer sr-only" [checked]="isChosen" (change)="toggle(person.id)" />
                      <span
                        class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-brand"
                        [class]="isChosen ? 'border-brand bg-brand text-brand-on' : 'border-ink-muted/60'"
                        aria-hidden="true"
                      >
                        @if (isChosen) {
                          <mat-icon class="mas-icon-sm">check</mat-icon>
                        }
                      </span>
                      <span class="min-w-0 flex-1">
                        <span class="block truncate font-bold">{{ person.name }}</span>
                        <span class="block truncate text-xs text-ink-muted">{{ person.email }}</span>
                      </span>
                    </label>
                  </li>
                }
              </ul>
            </div>
          } @else {
            <p class="text-xs text-ink-muted">
              @if (recipients().length) {
                {{ recipientLine() }}
              } @else {
                Nobody is in this group right now.
              }
            </p>
          }
        </fieldset>

        <div class="flex flex-col gap-1.5">
          <label for="email-subject" [class]="labelClass">Subject</label>
          <input
            #subjectInput
            id="email-subject"
            maxlength="200"
            [class]="fieldClass"
            [value]="subject()"
            (input)="subject.set(subjectInput.value); emails.clearError()"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <label for="email-body" [class]="labelClass">Message</label>
            <button type="button" [class]="controlSmClass" (click)="insertFirstName()">
              <mat-icon class="mas-icon-sm" aria-hidden="true">person</mat-icon>
              Insert first name
            </button>
          </div>
          <textarea
            #bodyInput
            id="email-body"
            rows="8"
            maxlength="10000"
            [class]="fieldClass + ' min-h-44 resize-y py-2.5 leading-6'"
            [value]="body()"
            (input)="body.set(bodyInput.value); emails.clearError()"
          ></textarea>
          <p class="text-xs text-ink-muted">
            {{ firstNameToken }} becomes each person’s first name, for example “Hi {{ sampleName() }},”.
          </p>
        </div>

        <div class="flex items-start gap-2.5 rounded-xl bg-brand-soft/40 px-3 py-2.5 text-xs text-ink-muted">
          <mat-icon class="mas-icon-sm mt-px shrink-0 text-brand-strong" aria-hidden="true">forward_to_inbox</mat-icon>
          <p>
            Each person gets their own email. Replies go to
            <span class="font-bold text-ink">{{ senderEmail() }}</span>
            and you get a copy.
          </p>
        </div>

        @if (emails.error()) {
          <p role="alert" class="text-xs font-bold text-danger">{{ emails.error() }}</p>
        }
      </form>

      <button windowFooter type="button" [class]="controlClass" (click)="dialogRef.close()">Cancel</button>
      <button windowFooter type="button" [class]="solidClass" [disabled]="!canSend()" (click)="send()">
        @if (emails.sending()) {
          <mas-spinner />
        } @else {
          <mat-icon class="mas-icon-sm" aria-hidden="true">send</mat-icon>
        }
        {{ sendLabel() }}
      </button>
    </mas-window-frame>
  `,
})
export class EmailParticipantsDialogComponent {
  readonly dialogRef = inject(MatDialogRef<EmailParticipantsDialogComponent>);
  readonly emails = inject(ProgramEmailsStore);
  readonly programs = inject(ProgramsStore);
  private readonly review = inject(TaskReviewStore);
  private readonly payments = inject(ProgramPaymentsStore);
  private readonly auth = inject(AuthStore);
  private readonly bodyInput = viewChild<ElementRef<HTMLTextAreaElement>>('bodyInput');
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlClass = CONTROL;
  readonly controlSmClass = CONTROL_SM;
  readonly solidClass = CONTROL_SOLID;
  readonly firstNameToken = FIRST_NAME_TOKEN;

  readonly groupKey = signal<EmailGroupKey>('everyone');
  readonly chosen = signal(new Set<string>());
  readonly subject = signal('');
  readonly body = signal(`Hi ${FIRST_NAME_TOKEN},\n\n`);

  readonly everyone = computed<GroupPerson[]>(() => {
    const totals = this.review.participantTotals();
    const paid = this.payments.byParticipant();
    const month = this.review.currentMonth();
    return this.review.participantRows().map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      saved: totals.get(row.id)?.saved ?? 0,
      tasksDone: totals.get(row.id)?.tasksDone ?? 0,
      receiptsThisMonth: row.months.get(month)?.documents.length ?? 0,
      isPaid: paid.has(row.id),
    }));
  });
  readonly groups = computed(() => emailGroups(this.everyone(), this.programs.program()?.savingsGoal ?? null));
  readonly recipients = computed<EmailRecipient[]>(() =>
    this.groupKey() === 'chosen'
      ? this.everyone().filter(({ id }) => this.chosen().has(id))
      : (this.groups().find(({ key }) => key === this.groupKey())?.people ?? []),
  );
  readonly groupLabel = computed(() =>
    this.groupKey() === 'chosen'
      ? 'Chosen people'
      : (this.groups().find(({ key }) => key === this.groupKey())?.label ?? 'Everyone'),
  );
  readonly recipientLine = computed(() => recipientSummary(this.recipients().map(({ name }) => name)));
  readonly sampleName = computed(() => this.recipients()[0]?.name.split(' ')[0] || 'Maya');
  readonly senderEmail = computed(() => this.auth.user()?.email ?? 'you');
  readonly canSend = computed(
    () => !this.emails.sending() && !!this.recipients().length && !!this.subject().trim() && !!this.body().trim(),
  );
  readonly sendLabel = computed(() => {
    const count = this.recipients().length;
    return count ? `Send to ${count} ${count === 1 ? 'person' : 'people'}` : 'Send';
  });

  chipClass(key: EmailGroupKey): string {
    return `${CHIP} ${
      this.groupKey() === key
        ? 'border-brand/70 bg-surface-raised text-brand-strong'
        : 'border-brand/25 bg-surface-raised/70 text-ink-muted hover:border-brand/70 hover:text-ink'
    }`;
  }

  toggle(id: string): void {
    const next = new Set(this.chosen());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.chosen.set(next);
  }

  toggleAll(): void {
    this.chosen.set(
      this.chosen().size === this.everyone().length ? new Set() : new Set(this.everyone().map(({ id }) => id)),
    );
  }

  insertFirstName(): void {
    const area = this.bodyInput()?.nativeElement;
    const text = this.body();
    const start = area?.selectionStart ?? text.length;
    const end = area?.selectionEnd ?? text.length;
    this.body.set(`${text.slice(0, start)}${FIRST_NAME_TOKEN}${text.slice(end)}`);
    if (!area) return;
    area.value = this.body();
    const caret = start + FIRST_NAME_TOKEN.length;
    area.focus();
    area.setSelectionRange(caret, caret);
  }

  send(): void {
    if (!this.canSend()) return;
    this.emails.send({
      email: {
        subject: this.subject().trim(),
        body: this.body().trim(),
        userIds: this.recipients().map(({ id }) => id),
        groupLabel: this.groupLabel(),
      },
      onSent: () => this.dialogRef.close(true),
    });
  }
}

@Component({
  selector: 'mas-sent-email-dialog',
  imports: [DatePipe, WindowFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let email = data;
    <mas-window-frame [heading]="email.subject" headingId="sent-email-heading">
      <div class="flex flex-col gap-3 p-4 sm:p-5">
        <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
          <dt class="text-ink-muted">Sent</dt>
          <dd class="font-bold">{{ email.createdAt | date: 'EEE, MMM d, y, h:mm a' }}</dd>
          <dt class="text-ink-muted">From</dt>
          <dd class="font-bold">{{ email.senderName ?? 'Someone who no longer has access' }}</dd>
          <dt class="text-ink-muted">To</dt>
          <dd class="font-bold">{{ toLine() }}</dd>
        </dl>
        <div
          class="whitespace-pre-line break-words rounded-xl border border-brand/25 bg-surface-raised/70 p-4 text-sm leading-6"
          [textContent]="email.body"
        ></div>
      </div>
      <button windowFooter type="button" [class]="controlClass" (click)="dialogRef.close()">Close</button>
    </mas-window-frame>
  `,
})
export class SentEmailDialogComponent {
  readonly dialogRef = inject(MatDialogRef<SentEmailDialogComponent>);
  readonly data = inject<ProgramEmailView>(MAT_DIALOG_DATA);
  readonly controlClass = CONTROL;
  readonly toLine = computed(() => {
    const total = this.data.recipientCount;
    const people = `${total} ${total === 1 ? 'person' : 'people'}`;
    return this.data.sentCount === total
      ? `${this.data.groupLabel}, ${people}`
      : `${this.data.groupLabel}, delivered to ${this.data.sentCount} of ${people}`;
  });
}
