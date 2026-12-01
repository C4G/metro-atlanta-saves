import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, Injector } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import {
  ConfirmDialogComponent,
  LoaderComponent,
  PageTitleComponent,
  SectionPanelComponent,
} from '@mas/frontend-shared-components';
import { ProgramTemplatesStore } from '@mas/frontend-shared-data-access';
import { payoutCountLabel, ProgramTemplateView } from '@mas/models';
import { usageLabel } from '../programs/new-program/new-program-dialog.component';
import { openWindow } from '../program/ui/open-window';
import { CONTROL_SM, MENU, MENU_ITEM } from '../program/ui/staff-ui';
import { TemplateEditorData, TemplateEditorDialogComponent } from './template-editor-dialog.component';

export const templateChips = (template: ProgramTemplateView) => [
  {
    label:
      template.setup.savingsRule === 'monthly'
        ? `$${template.setup.savingsAmount} / month`
        : `$${template.setup.savingsAmount} by the end`,
    on: true,
  },
  ...(template.setup.savingsDestination === 'brokerage' ? [{ label: 'Brokerage', on: true }] : []),
  { label: 'Credit score', on: template.setup.creditScore },
  ...(template.setup.income ? [{ label: 'Income', on: true }] : []),
  { label: payoutCountLabel(template.setup), on: true },
];

export const templateCounts = (template: ProgramTemplateView) =>
  `${template.months} ${template.months === 1 ? 'month' : 'months'} · ${template.tasks.length} ${template.tasks.length === 1 ? 'task' : 'tasks'} · ${template.sessions.length} ${template.sessions.length === 1 ? 'session' : 'sessions'}`;

const MENU_POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
];

@Component({
  selector: 'mas-program-templates',
  imports: [
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    DatePipe,
    LoaderComponent,
    MatIcon,
    PageTitleComponent,
    RouterLink,
    SectionPanelComponent,
  ],
  providers: [ProgramTemplatesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="px-4 py-6 text-ink sm:px-6 sm:py-8 lg:px-8">
      <div class="mx-auto max-w-5xl space-y-6">
        <a
          routerLink="/admin"
          class="inline-flex items-center gap-1 text-xs font-bold text-brand-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">arrow_back</mat-icon>
          Admin settings
        </a>
        <mas-page-title title="Program templates" />
        <mas-section-panel
          heading="Saved templates"
          headingId="templates-heading"
          [count]="templates.templates().length"
        >
          <button
            panelActions
            type="button"
            class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-brand-strong bg-brand-strong px-3 text-sm font-bold text-brand-on transition-colors hover:bg-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            (click)="open(null)"
          >
            <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
            New template
          </button>
          <div class="flex flex-col gap-2.5 p-4 sm:p-5">
            <p class="text-sm text-ink-muted">
              Saved setups for starting new programs. Only admins can see and use them.
            </p>
            @if (templates.loading() && !templates.loaded()) {
              <mas-loader label="Loading templates" />
            } @else if (templates.error() && !templates.loaded()) {
              <p class="text-sm text-ink-muted" role="alert">{{ templates.error() }}</p>
            } @else {
              @for (template of templates.templates(); track template.id) {
                <article
                  class="grid grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-3 rounded-2xl border border-brand/25 bg-surface-raised/70 p-3.5 transition-colors hover:border-brand/70 hover:bg-surface-raised sm:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:p-4"
                >
                  <span
                    class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft/80 text-brand-strong sm:h-11 sm:w-11"
                    aria-hidden="true"
                  >
                    <mat-icon>layers</mat-icon>
                  </span>
                  <div class="min-w-0">
                    <h3 class="text-base font-bold leading-6">{{ template.name }}</h3>
                    @if (template.description) {
                      <p class="text-xs text-ink-muted">{{ template.description }}</p>
                    }
                    <ul class="mt-2 flex flex-wrap gap-1">
                      @for (chip of chips(template); track chip.label) {
                        <li
                          class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] font-bold"
                          [class]="chip.on ? 'border-brand/30 text-brand-strong' : 'border-outline text-ink-subtle'"
                        >
                          @if (!chip.on) {
                            <mat-icon class="!h-3 !w-3 !text-xs !leading-none" aria-hidden="true">block</mat-icon>
                            <span class="sr-only">No</span>
                          }
                          {{ chip.label }}
                        </li>
                      }
                    </ul>
                    <p class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-subtle">
                      <span class="inline-flex items-center gap-1">
                        <mat-icon class="mas-icon-sm" aria-hidden="true">event_note</mat-icon>
                        {{ counts(template) }}
                      </span>
                      <span class="inline-flex items-center gap-1">
                        <mat-icon class="mas-icon-sm" aria-hidden="true">school</mat-icon>
                        {{ usage(template.usedBy) }}
                      </span>
                      <span class="inline-flex items-center gap-1">
                        <mat-icon class="mas-icon-sm" aria-hidden="true">history</mat-icon>
                        Updated {{ template.updatedAt | date: 'MMM d'
                        }}{{ template.updatedBy ? ' by ' + template.updatedBy : '' }}
                      </span>
                    </p>
                  </div>
                  <div class="col-span-2 flex items-center gap-1.5 sm:col-span-1 sm:self-center">
                    <button
                      type="button"
                      [class]="controlSmClass"
                      [attr.aria-label]="'Edit ' + template.name"
                      (click)="open(template)"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      [class]="controlSmClass + ' !w-8 !px-0'"
                      [attr.aria-label]="'More actions for ' + template.name"
                      [cdkMenuTriggerFor]="menu"
                      [cdkMenuTriggerData]="{ $implicit: template }"
                      [cdkMenuPosition]="menuPositions"
                    >
                      <mat-icon class="mas-icon-sm" aria-hidden="true">more_horiz</mat-icon>
                    </button>
                  </div>
                </article>
              } @empty {
                <div
                  class="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-outline px-4 py-10 text-center"
                >
                  <mat-icon class="!h-8 !w-8 !text-[2rem] text-ink-subtle" aria-hidden="true">layers</mat-icon>
                  <p class="text-base font-bold">No templates yet</p>
                  <p class="max-w-md text-sm text-ink-muted">
                    Open any program’s settings and choose “Save as template” on the Setup tab, or start one here with
                    New template.
                  </p>
                </div>
              }
            }
          </div>
        </mas-section-panel>
      </div>
    </div>

    <ng-template #menu let-template>
      <div cdkMenu [class]="menuClass" [attr.aria-label]="'Actions for ' + template.name">
        <button
          cdkMenuItem
          type="button"
          [class]="menuItemClass"
          (cdkMenuItemTriggered)="templates.duplicate(template.id)"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">content_copy</mat-icon>
          Duplicate
        </button>
        <button
          cdkMenuItem
          type="button"
          [class]="menuItemClass + ' text-danger'"
          (cdkMenuItemTriggered)="confirmDelete(template)"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">delete</mat-icon>
          Delete
        </button>
      </div>
    </ng-template>
  `,
  host: { class: 'block' },
})
export default class ProgramTemplatesComponent {
  readonly templates = inject(ProgramTemplatesStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  readonly controlSmClass = CONTROL_SM;
  readonly menuClass = MENU;
  readonly menuItemClass = MENU_ITEM;
  readonly menuPositions = MENU_POSITIONS;
  readonly chips = templateChips;
  readonly counts = templateCounts;
  readonly usage = usageLabel;

  constructor() {
    this.templates.load();
  }

  open(template: ProgramTemplateView | null): void {
    openWindow<TemplateEditorDialogComponent, TemplateEditorData>(this.dialog, TemplateEditorDialogComponent, {
      width: '60rem',
      labelledBy: 'template-editor-heading',
      data: { template },
      injector: this.injector,
    });
  }

  confirmDelete(template: ProgramTemplateView): void {
    this.dialog.open(ConfirmDialogComponent, {
      data: {
        color: 'warn',
        title: 'Delete template',
        content: `Delete ${template.name}? Programs made from it stay as they are.`,
        onYesClick: () => this.templates.remove(template.id),
      },
      maxWidth: 'calc(100vw - 2rem)',
      width: '28rem',
    });
  }
}
