import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@mas/frontend-shared-auth';
import { PageTitleComponent, ProgramTabsComponent } from '@mas/frontend-shared-components';
import { MainNavStore, ProgramsStore, UsersOnProgramsStore } from '@mas/frontend-shared-data-access';
import { CoordinatorDialogComponent, CoordinatorDialogData } from './coordinator-dialog.component';

@Component({
  selector: 'mas-program-profile',
  imports: [MatIcon, PageTitleComponent, ProgramTabsComponent, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="px-4 py-6 text-ink sm:px-6 sm:py-8 lg:px-8">
      <div class="mx-auto max-w-7xl space-y-6 sm:space-y-8">
        <mas-page-title [title]="programName()">
          <div class="flex max-w-full flex-wrap items-center gap-2">
            <mas-program-tabs />
            @if (!authStore.isStaff()) {
              <button
                type="button"
                class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-brand/25 bg-surface-raised/70 px-3 text-xs font-bold text-ink transition-colors hover:border-brand/70 hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                (click)="emailCoordinator()"
              >
                <mat-icon class="mas-icon-sm" aria-hidden="true">mail</mat-icon>
                Email your coordinator
              </button>
            }
          </div>
        </mas-page-title>

        <router-outlet />
      </div>
    </div>
  `,
  host: { class: 'block min-h-full' },
})
export default class ProgramProfileComponent {
  readonly id = input.required<string>();
  readonly authStore = inject(AuthStore);
  readonly programsStore = inject(ProgramsStore);
  readonly usersOnProgramsStore = inject(UsersOnProgramsStore);
  readonly mainNavStore = inject(MainNavStore);
  readonly programName = computed(() => {
    const program = this.programsStore.program();
    return program?.id === this.id() ? program.name : 'Program';
  });

  readonly getProgramEffect = effect(() => {
    const id = this.id();
    untracked(() => this.programsStore.getProgram(id));
  });

  readonly programContextEffect = effect(() => {
    const id = this.id();
    const name = this.programName();
    untracked(() => this.mainNavStore.enterProgram({ id, name }));
  });

  readonly userOnProgramsEffect = effect(() => {
    const id = this.id();
    const isStaff = this.authStore.isStaff();
    untracked(() => {
      this.usersOnProgramsStore.setProgramId(id);
      this.usersOnProgramsStore.getUsers();
      if (!isStaff) this.usersOnProgramsStore.getUserOnProgram();
    });
  });

  private readonly dialog = inject(MatDialog);

  emailCoordinator(): void {
    this.dialog.open<CoordinatorDialogComponent, CoordinatorDialogData>(CoordinatorDialogComponent, {
      data: { programId: this.id(), programName: this.programName(), participantName: this.authStore.fullName() },
      width: '28rem',
      maxWidth: 'calc(100vw - 1rem)',
      panelClass: 'mas-card-dialog',
      backdropClass: 'mas-card-backdrop',
      ariaLabelledBy: 'coordinator-heading',
      autoFocus: 'dialog',
    });
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.mainNavStore.leaveProgram());
  }
}
