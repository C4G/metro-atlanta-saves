import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import { coordinatorMailto, ProgramCoordinator } from '@mas/models';

export type CoordinatorDialogData = { programId: string; programName: string; participantName: string };

export const openCoordinatorDialog = (dialog: MatDialog, data: CoordinatorDialogData) =>
  dialog.open<CoordinatorDialogComponent, CoordinatorDialogData>(CoordinatorDialogComponent, {
    data,
    width: '28rem',
    maxWidth: 'calc(100vw - 1rem)',
    panelClass: 'mas-card-dialog',
    backdropClass: 'mas-card-backdrop',
    ariaLabelledBy: 'coordinator-heading',
    autoFocus: 'dialog',
  });

const BUTTON =
  'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

@Component({
  selector: 'mas-coordinator-dialog',
  imports: [MatIcon, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="flex max-h-[calc(100dvh-4rem)] flex-col overflow-hidden rounded-2xl border border-outline/65 bg-surface/95 text-ink shadow-xl backdrop-blur-lg"
      aria-labelledby="coordinator-heading"
    >
      <div class="flex items-center gap-3 border-b border-outline/55 py-3 pl-4 pr-3 sm:pl-5">
        <div class="min-w-0 flex-1">
          <h2 id="coordinator-heading" class="text-lg font-bold">Email your coordinator</h2>
          <p class="truncate text-xs text-ink-muted">{{ data.programName }}</p>
        </div>
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand/25 hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          aria-label="Close"
          (click)="dialogRef.close()"
        >
          <mat-icon class="mas-icon-md" aria-hidden="true">close</mat-icon>
        </button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        @if (loading()) {
          <div class="flex justify-center py-8"><mas-spinner /></div>
        } @else if (error()) {
          <p role="alert" class="text-sm font-bold text-danger">{{ error() }}</p>
        } @else if (!coordinators().length) {
          <p class="text-sm text-ink-muted">
            Your program doesn’t have a coordinator yet. Ask the person who invited you to the program.
          </p>
        } @else {
          <p class="mb-3 text-sm text-ink-muted">
            Questions about receipts, payouts or sessions? Your
            {{ coordinators().length === 1 ? 'coordinator' : 'coordinators' }} can help.
          </p>
          <ul class="flex flex-col gap-2">
            @for (person of coordinators(); track person.id) {
              <li class="flex items-center gap-3 rounded-xl border border-brand/25 bg-surface-raised/70 p-3">
                <span
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft/80 text-sm font-bold text-brand-strong"
                  aria-hidden="true"
                >
                  {{ person.firstName.charAt(0) }}{{ person.lastName.charAt(0) }}
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold">{{ person.firstName }} {{ person.lastName }}</p>
                  <p class="truncate text-xs text-ink-muted">{{ person.email }}</p>
                </div>
                <button
                  type="button"
                  [class]="iconButton"
                  [attr.aria-label]="'Copy ' + person.firstName + '’s email address'"
                  (click)="copy(person)"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">content_copy</mat-icon>
                </button>
              </li>
            }
          </ul>
          <p class="mt-3 text-xs text-ink-muted">
            “Open email app” starts a message in your usual email app. If nothing opens, copy the address instead.
          </p>
        }
      </div>

      @if (coordinators().length) {
        <div
          class="flex flex-wrap justify-end gap-2 border-t border-outline/55 px-4 py-3 [&>*]:flex-1 sm:[&>*]:flex-none"
        >
          <button type="button" [class]="secondary" (click)="dialogRef.close()">Close</button>
          <a [class]="primary" [href]="mailto()" target="_blank" rel="noopener" (click)="dialogRef.close()">
            <mat-icon class="mas-icon-sm" aria-hidden="true">mail</mat-icon>
            Open email app
          </a>
        </div>
      }
    </section>
  `,
})
export class CoordinatorDialogComponent {
  readonly dialogRef = inject(MatDialogRef<CoordinatorDialogComponent>);
  readonly data = inject<CoordinatorDialogData>(MAT_DIALOG_DATA);
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  readonly secondary = `${BUTTON} border-brand/25 bg-surface-raised/70 text-ink hover:border-brand/70`;
  readonly primary = `${BUTTON} border-brand-strong bg-brand-strong text-brand-on hover:border-brand hover:bg-brand`;
  readonly iconButton =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand/25 text-ink-muted transition-colors hover:border-brand/70 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';
  readonly loading = signal(true);
  readonly error = signal('');
  readonly coordinators = signal<ProgramCoordinator[]>([]);
  readonly mailto = computed(() =>
    coordinatorMailto(this.coordinators(), this.data.programName, this.data.participantName),
  );

  constructor() {
    this.http.get<ProgramCoordinator[]>(`/api/programs/${this.data.programId}/coordinators`).subscribe({
      next: (people) => {
        this.coordinators.set(people);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('We couldn’t load your coordinator. Try again in a moment.');
        this.loading.set(false);
      },
    });
  }

  async copy(person: ProgramCoordinator): Promise<void> {
    try {
      await navigator.clipboard.writeText(person.email);
      this.snackBar.open(`Copied ${person.email}`, 'Close');
    } catch {
      this.snackBar.open(`Copy this address: ${person.email}`, 'Close');
    }
  }
}
