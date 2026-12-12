import { ChangeDetectionStrategy, Component, computed, inject, Injector, LOCALE_ID, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { AuthStore } from '@mas/frontend-shared-auth';
import { DateInputComponent, RichTextEditorComponent, SpinnerComponent } from '@mas/frontend-shared-components';
import { PartnersStore, ProgramsStore, TaskReviewStore } from '@mas/frontend-shared-data-access';
import {
  daysBetween,
  MonthDates,
  monthDatesFor,
  monthDatesProblem,
  ProgramSetup,
  resolveSetup,
  savedMonthDates,
  shiftMonthDates,
} from '@mas/models';
import { htmlToText } from '@mas/frontend-shared-util';
import { toDateInput } from '../monthly-progress/monthly-plan-editor.store';
import { MonthDatesEditorComponent, shortDate } from '../setup/month-dates-editor.component';
import { SetupEditorComponent } from '../setup/setup-editor.component';
import { SetupSummaryComponent } from '../setup/setup-summary.component';
import { WorkshopsEditorComponent } from '../setup/workshops-editor.component';
import { openWindow } from '../ui/open-window';
import { CONTROL, CONTROL_SOLID, FIELD, LABEL } from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';
import { ProgramStatusComponent } from './program-status.component';
import { SaveTemplateDialogComponent } from './save-template-dialog.component';

export type SettingsTab = 'details' | 'setup';

export const toProgramDate = (value: string) => (value ? new Date(`${value}T00:00`) : null);

export const setupChanged = (before: ProgramSetup, after: ProgramSetup) =>
  JSON.stringify(before) !== JSON.stringify(after);

@Component({
  selector: 'mas-program-settings-dialog',
  imports: [
    DateInputComponent,
    MatIcon,
    MonthDatesEditorComponent,
    ProgramStatusComponent,
    ReactiveFormsModule,
    RichTextEditorComponent,
    SetupEditorComponent,
    SetupSummaryComponent,
    SpinnerComponent,
    WindowFrameComponent,
    WorkshopsEditorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame
      heading="Program settings"
      headingId="program-settings-heading"
      [subtitle]="program?.name ?? ''"
      [busy]="programs.programSaving()"
    >
      <div
        windowActions
        class="inline-flex gap-1 rounded-xl border border-brand/25 bg-surface-raised/70 p-1 max-sm:order-last max-sm:w-full"
        role="tablist"
        aria-label="Settings"
      >
        @for (item of tabs; track item.key) {
          <button
            type="button"
            role="tab"
            class="flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-xs font-bold text-ink-muted transition-colors hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand aria-selected:border-brand/70 aria-selected:bg-surface-raised aria-selected:text-brand-strong max-sm:flex-1"
            [attr.aria-selected]="tab() === item.key"
            [attr.aria-controls]="'settings-panel-' + item.key"
            (click)="tab.set(item.key)"
          >
            @if (item.key === 'setup' && !isAdmin()) {
              <mat-icon class="mas-icon-sm" aria-hidden="true">lock</mat-icon>
            }
            {{ item.label }}
          </button>
        }
      </div>

      @if (tab() === 'details') {
        <form
          id="settings-panel-details"
          role="tabpanel"
          [formGroup]="form"
          class="flex flex-col gap-3.5 p-4 sm:p-5"
          (ngSubmit)="saveDetails()"
        >
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="settings-name" [class]="labelClass">Program name</label>
              <input id="settings-name" formControlName="name" [class]="fieldClass" autocomplete="off" />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="settings-partner" [class]="labelClass">Partner</label>
              <span class="relative block">
                <select
                  id="settings-partner"
                  formControlName="partnerId"
                  [class]="
                    fieldClass + ' cursor-pointer appearance-none pr-9 disabled:cursor-default disabled:opacity-60'
                  "
                  [attr.aria-describedby]="isAdmin() ? null : 'settings-partner-hint'"
                >
                  @for (partner of partnerOptions(); track partner.id) {
                    <option [value]="partner.id">{{ partner.name }}</option>
                  }
                </select>
                <mat-icon
                  class="mas-icon-sm pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                >
                  {{ isAdmin() ? 'expand_more' : 'lock' }}
                </mat-icon>
              </span>
              @if (!isAdmin()) {
                <p id="settings-partner-hint" class="text-xs text-ink-muted">
                  Only admins can move a program to another partner.
                </p>
              }
            </div>
          </div>
          <div class="flex flex-col gap-1.5">
            <span id="settings-description-label" [class]="labelClass">Description</span>
            <mas-rich-text-editor
              formControlName="description"
              minHeight="110px"
              aria-labelledby="settings-description-label"
            />
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="settings-start" [class]="labelClass">Start date</label>
              <mas-date-input inputId="settings-start" formControlName="startDate" [warn]="!form.value.startDate" />
              <p class="text-xs" [class]="form.value.startDate ? 'text-ink-muted' : 'text-warn-ink'">
                {{
                  form.value.startDate
                    ? 'Month 1 starts on the start date.'
                    : 'Add a start date so Tasks review knows the current month.'
                }}
              </p>
            </div>
            <div class="flex flex-col gap-1.5">
              <span id="settings-length" [class]="labelClass">Length</span>
              <div class="flex flex-wrap items-center gap-2.5">
                <div
                  class="inline-flex items-center gap-1 rounded-xl border border-brand/25 bg-surface-raised/70 p-1"
                  role="group"
                  aria-labelledby="settings-length"
                >
                  <button
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                    aria-label="Shorten the program"
                    [disabled]="months() <= 1"
                    (click)="months.set(months() - 1)"
                  >
                    <mat-icon class="mas-icon-sm" aria-hidden="true">remove</mat-icon>
                  </button>
                  <output class="min-w-20 text-center text-sm font-bold tabular-nums" aria-live="polite">
                    {{ months() }} {{ months() === 1 ? 'month' : 'months' }}
                  </output>
                  <button
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                    aria-label="Lengthen the program"
                    [disabled]="months() >= 36"
                    (click)="months.set(months() + 1)"
                  >
                    <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                  </button>
                </div>
                <span class="text-xs text-ink-muted">{{ endLabel() }}</span>
              </div>
              <p class="text-xs text-ink-muted">The graduation payout moves with the last month.</p>
            </div>
          </div>
          <mas-month-dates-editor
            [dates]="monthDates()"
            [custom]="!!customDates()"
            [problem]="monthDatesProblem()"
            (valueChange)="customDates.set($event)"
          />
          <div class="flex flex-col gap-1.5">
            <span id="settings-workshops" [class]="labelClass">Workshops</span>
            <mas-workshops-editor
              labelledBy="settings-workshops"
              [value]="workshops()"
              (valueChange)="workshops.set($event)"
            />
          </div>
          <mas-program-status
            [programName]="program?.name ?? 'this program'"
            [inactiveAt]="programs.program()?.inactiveAt ?? null"
            [busy]="programs.programSaving()"
            (changed)="setActive($event)"
          />
          <button type="submit" class="hidden" aria-hidden="true" tabindex="-1"></button>
        </form>
      } @else {
        <div id="settings-panel-setup" role="tabpanel" class="flex flex-col gap-3 p-4 sm:p-5">
          @if (isAdmin()) {
            <mas-setup-editor [value]="setup()" [months]="months()" (valueChange)="setup.set($event)" />
            @if (creditTurnedOff()) {
              <p
                class="flex items-start gap-2 rounded-xl border border-warn-ink/40 bg-warn-soft px-3 py-2.5 text-xs font-bold leading-5 text-warn-ink"
              >
                <mat-icon class="mas-icon-sm shrink-0" aria-hidden="true">warning</mat-icon>
                Turning off the credit score hides it for everyone. Scores already entered stay saved and come back if
                you turn it on again.
              </p>
            }
          } @else {
            <p class="flex items-start gap-2.5 rounded-xl border border-outline bg-ink/5 px-3.5 py-3 text-sm">
              <mat-icon class="mas-icon-sm shrink-0 text-ink-muted" aria-hidden="true">lock</mat-icon>
              <span>
                <b>Set by an admin.</b>
                Ask an admin if this program needs to track something different.
              </span>
            </p>
            <mas-setup-summary [setup]="setup()" [months]="months()" />
          }
        </div>
      }

      @if (tab() === 'setup' && isAdmin()) {
        <button windowFooter type="button" [class]="controlClass + ' sm:mr-auto'" (click)="saveAsTemplate()">
          <mat-icon class="mas-icon-sm" aria-hidden="true">layers</mat-icon>
          Save as template
        </button>
      }
      <button windowFooter type="button" [class]="controlClass" (click)="dialogRef.close()">
        {{ tab() === 'setup' && !isAdmin() ? 'Done' : 'Cancel' }}
      </button>
      @if (tab() === 'details') {
        <button
          windowFooter
          type="button"
          [class]="solidClass"
          [disabled]="form.invalid || !!monthDatesProblem() || programs.programSaving()"
          (click)="saveDetails()"
        >
          @if (programs.programSaving()) {
            <mas-spinner />
          }
          Save details
        </button>
      } @else if (isAdmin()) {
        <button
          windowFooter
          type="button"
          [class]="solidClass"
          [disabled]="programs.programSaving() || !setupDirty()"
          (click)="saveSetup()"
        >
          @if (programs.programSaving()) {
            <mas-spinner />
          }
          Save setup
        </button>
      }
    </mas-window-frame>
  `,
})
export class ProgramSettingsDialogComponent {
  readonly dialogRef = inject(MatDialogRef<ProgramSettingsDialogComponent>);
  readonly programs = inject(ProgramsStore);
  private readonly partners = inject(PartnersStore);
  private readonly review = inject(TaskReviewStore);
  private readonly dialog = inject(MatDialog);
  private readonly locale = inject(LOCALE_ID);
  private readonly injector = inject(Injector);
  readonly isAdmin = inject(AuthStore).isAdmin;
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlClass = CONTROL;
  readonly solidClass = CONTROL_SOLID;
  readonly tabs: { key: SettingsTab; label: string }[] = [
    { key: 'details', label: 'Details' },
    { key: 'setup', label: 'Setup' },
  ];

  readonly program = this.programs.program();
  private readonly savedSetup = resolveSetup(this.program?.setup);
  private readonly savedMonths = Math.max(this.review.months().length, 1);
  readonly tab = signal<SettingsTab>('details');
  readonly months = signal(this.savedMonths);
  readonly workshops = signal<string[]>([...(this.program?.workshops ?? [])]);
  readonly setup = signal<ProgramSetup>(this.savedSetup);
  readonly setupDirty = computed(() => setupChanged(this.savedSetup, this.setup()));
  readonly creditTurnedOff = computed(() => this.savedSetup.creditScore && !this.setup().creditScore);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.program?.name ?? '', Validators.required],
    partnerId: [{ value: this.program?.partnerId ?? '', disabled: !this.isAdmin() }],
    startDate: toDateInput(this.program?.startDate),
    description: this.program?.description ?? '',
  });
  private readonly startValue = signal(this.form.controls.startDate.value);
  private readonly savedDates = savedMonthDates(this.program?.monthDates);
  readonly customDates = signal<MonthDates[] | null>(this.savedDates.length ? this.savedDates : null);
  readonly monthDates = computed(() => monthDatesFor(this.startValue() || null, this.months(), this.customDates()));
  readonly monthDatesProblem = computed(() => (this.customDates() ? monthDatesProblem(this.monthDates()) : null));
  readonly endLabel = computed(() => {
    const last = this.monthDates().at(-1);
    return last ? `Ends ${shortDate(last.end, this.locale)}` : '';
  });

  readonly partnerOptions = computed(() => {
    const current = this.program?.partnerId
      ? [{ id: this.program.partnerId, name: this.program.partner?.name ?? 'Current partner' }]
      : [];
    const all = this.partners.partners().map(({ id, name }) => ({ id, name }));
    return [...current.filter(({ id }) => !all.some((partner) => partner.id === id)), ...all];
  });

  constructor() {
    if (this.isAdmin() && !this.partners.partners().length) this.partners.getPartners();
    this.form.controls.startDate.valueChanges.subscribe((value) => {
      const previous = this.startValue();
      const custom = this.customDates();
      if (custom && previous && value) this.customDates.set(shiftMonthDates(custom, daysBetween(previous, value)));
      this.startValue.set(value);
    });
  }

  saveDetails(): void {
    if (this.form.invalid || this.monthDatesProblem() || !this.program) return;
    const { name, partnerId, startDate, description } = this.form.getRawValue();
    const id = this.program.id;
    this.programs.patchProgram({
      id,
      name: name.trim(),
      ...(this.isAdmin() && partnerId ? { partnerId } : {}),
      startDate: toProgramDate(startDate),
      description: htmlToText(description) ? description : null,
      workshops: this.workshops(),
      ...(this.months() !== this.savedMonths && { months: this.months() }),
      ...(this.customDates() ? { monthDates: this.monthDates() } : this.savedDates.length ? { monthDates: null } : {}),
      keepOpen: true,
      onSaved: () => {
        this.programs.getProgram(id);
        this.review.load(id);
        this.dialogRef.close();
      },
    });
  }

  setActive(active: boolean): void {
    if (!this.program) return;
    this.programs.setProgramActive({ id: this.program.id, active });
  }

  saveSetup(): void {
    if (!this.program) return;
    const id = this.program.id;
    this.programs.saveSetup({
      id,
      setup: this.setup(),
      onSaved: () => {
        this.programs.getProgram(id);
        this.dialogRef.close();
      },
    });
  }

  saveAsTemplate(): void {
    openWindow(this.dialog, SaveTemplateDialogComponent, {
      width: '34rem',
      labelledBy: 'save-template-heading',
      injector: this.injector,
    });
  }
}
