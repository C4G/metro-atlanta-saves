import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { AuthStore } from '@mas/frontend-shared-auth';
import {
  ConfirmDialogComponent,
  LoaderComponent,
  materialIcon,
  materialMeta,
  openMaterial,
  SectionPanelComponent,
} from '@mas/frontend-shared-components';
import { ProgramMaterialsStore, ProgramSessionsStore, TaskReviewStore } from '@mas/frontend-shared-data-access';
import { ProgramMaterialView, sessionDateParts } from '@mas/models';
import { openWindow } from '../ui/open-window';
import { CONTROL_SM, MENU, MENU_ITEM } from '../ui/staff-ui';
import { MaterialDialogComponent, MaterialDialogData } from './material-dialog.component';

export const placementLabel = (material: ProgramMaterialView, sessionNames: Map<string, string>) =>
  material.isShared
    ? 'Every program'
    : material.sessionId
      ? (sessionNames.get(material.sessionId) ?? 'A session')
      : material.month
        ? `Month ${material.month}`
        : 'Whole program';

const MENU_POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
];

@Component({
  selector: 'mas-staff-materials',
  imports: [CdkMenu, CdkMenuItem, CdkMenuTrigger, LoaderComponent, MatIcon, SectionPanelComponent],
  providers: [ProgramMaterialsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-section-panel heading="Materials" headingId="staff-materials-heading" [count]="store.materials().length">
      <button
        panelActions
        type="button"
        class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-brand-strong bg-brand-strong px-3 text-sm font-bold text-brand-on transition-colors hover:bg-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        (click)="open(null)"
      >
        <mat-icon class="mas-icon-sm" aria-hidden="true">upload</mat-icon>
        Add material
      </button>
      <div class="flex flex-col gap-3 p-4 sm:p-5">
        <p class="text-sm text-ink-muted">
          Videos, slides and resources for participants. They can view them but can’t upload.
        </p>
        <div class="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]" role="group" aria-label="Show">
          @for (option of store.placementOptions(); track option.label) {
            <button
              type="button"
              class="min-h-8 shrink-0 rounded-full border px-3 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              [class]="
                store.placementFilter() === option.value
                  ? 'border-brand bg-brand-soft/45 text-brand-strong'
                  : 'border-outline text-ink-muted hover:border-brand/60 hover:text-ink'
              "
              [attr.aria-pressed]="store.placementFilter() === option.value"
              (click)="store.setPlacementFilter(option.value)"
            >
              {{ option.label }}
            </button>
          }
        </div>
        @if (store.loading() && !store.loaded()) {
          <mas-loader label="Loading materials" />
        } @else {
          @for (material of store.placedMaterials(); track material.id) {
            <article
              class="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-brand/25 bg-surface-raised/70 px-3 py-2.5 transition-colors hover:border-brand/70 hover:bg-surface-raised"
            >
              <span
                class="flex h-10 w-10 items-center justify-center rounded-[10px] bg-brand-soft/80 text-brand-strong"
                aria-hidden="true"
              >
                <mat-icon>{{ icon(material.kind) }}</mat-icon>
              </span>
              <button
                type="button"
                class="min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                [attr.aria-label]="'Preview ' + material.title"
                (click)="preview(material)"
              >
                <span class="block truncate text-sm font-bold">{{ material.title }}</span>
                <span class="block truncate text-xs text-ink-muted">
                  {{ meta(material, true) }} · {{ placement(material) }}
                </span>
              </button>
              <span class="flex items-center gap-2">
                <span
                  class="hidden items-center gap-2 text-xs text-ink-muted sm:inline-flex"
                  [attr.aria-label]="
                    'Opened by ' + (material.openedCount ?? 0) + ' of ' + participantCount() + ' participants'
                  "
                >
                  <span class="h-1.5 w-14 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                    <span class="block h-full rounded-full bg-brand" [style.width.%]="openedPercent(material)"></span>
                  </span>
                  <span class="tabular-nums" aria-hidden="true">
                    {{ material.openedCount ?? 0 }} of {{ participantCount() }}
                  </span>
                </span>
                @if (canEdit(material)) {
                  <button
                    type="button"
                    [class]="controlSmClass + ' !w-8 !px-0'"
                    [attr.aria-label]="'More actions for ' + material.title"
                    [cdkMenuTriggerFor]="menu"
                    [cdkMenuTriggerData]="{ $implicit: material }"
                    [cdkMenuPosition]="menuPositions"
                  >
                    <mat-icon class="mas-icon-sm" aria-hidden="true">more_horiz</mat-icon>
                  </button>
                } @else {
                  <span
                    class="inline-flex items-center gap-1 rounded-full border border-ink-muted/45 px-2 py-0.5 text-[0.6875rem] font-bold text-ink-muted"
                  >
                    <mat-icon class="!h-3.5 !w-3.5 !text-sm !leading-none" aria-hidden="true">lock</mat-icon>
                    Admins
                  </span>
                }
              </span>
            </article>
          } @empty {
            <div
              class="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-outline px-4 py-10 text-center"
            >
              <mat-icon class="!h-8 !w-8 !text-[2rem] text-ink-subtle" aria-hidden="true">folder_open</mat-icon>
              <p class="text-sm font-bold">
                {{ store.placementFilter() === 'all' ? 'No materials yet' : 'Nothing here yet' }}
              </p>
              <p class="max-w-sm text-sm text-ink-muted">
                Add session slides, how-to videos, worksheets or useful links.
              </p>
            </div>
          }
          @if (store.error() && store.loaded()) {
            <p role="alert" class="text-xs font-bold text-danger">{{ store.error() }}</p>
          }
        }
      </div>
    </mas-section-panel>

    <ng-template #menu let-material>
      <div cdkMenu [class]="menuClass" [attr.aria-label]="'Actions for ' + material.title">
        <button cdkMenuItem type="button" [class]="menuItemClass" (cdkMenuItemTriggered)="open(material)">
          <mat-icon class="mas-icon-sm" aria-hidden="true">edit</mat-icon>
          Edit
        </button>
        <button
          cdkMenuItem
          type="button"
          [class]="menuItemClass + ' text-danger'"
          (cdkMenuItemTriggered)="confirmRemove(material)"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">delete</mat-icon>
          Remove
        </button>
      </div>
    </ng-template>
  `,
  host: { class: 'block' },
})
export default class StaffMaterialsComponent {
  readonly id = input.required<string>();
  readonly store = inject(ProgramMaterialsStore);
  private readonly sessions = inject(ProgramSessionsStore);
  private readonly review = inject(TaskReviewStore);
  private readonly isAdmin = inject(AuthStore).isAdmin;
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  readonly controlSmClass = CONTROL_SM;
  readonly menuClass = MENU;
  readonly menuItemClass = MENU_ITEM;
  readonly menuPositions = MENU_POSITIONS;
  readonly icon = materialIcon;
  readonly meta = (material: ProgramMaterialView, withoutShared = false) =>
    materialMeta(withoutShared ? { ...material, isShared: false } : material);
  readonly participantCount = computed(() => this.review.data()?.participants.length ?? 0);
  private readonly sessionNames = computed(
    () =>
      new Map(
        this.sessions.sessions().map((session) => {
          const { month, day } = sessionDateParts(session.startsAt, session.timeZone);
          return [session.id, `${session.name} · ${month} ${day}`];
        }),
      ),
  );
  readonly loadEffect = effect(() => {
    const id = this.id();
    untracked(() => this.store.load(id));
  });

  placement(material: ProgramMaterialView): string {
    return placementLabel(material, this.sessionNames());
  }

  openedPercent(material: ProgramMaterialView): number {
    return this.participantCount() ? Math.round(((material.openedCount ?? 0) / this.participantCount()) * 100) : 0;
  }

  canEdit(material: ProgramMaterialView): boolean {
    return !material.isShared || this.isAdmin();
  }

  open(material: ProgramMaterialView | null): void {
    openWindow<MaterialDialogComponent, MaterialDialogData>(this.dialog, MaterialDialogComponent, {
      width: '40rem',
      labelledBy: 'material-dialog-heading',
      data: { material, month: this.review.currentMonth() },
      injector: this.injector,
    });
  }

  preview(material: ProgramMaterialView): void {
    openMaterial(this.dialog, material, this.store.fileUrl(material.id), () => undefined);
  }

  confirmRemove(material: ProgramMaterialView): void {
    this.dialog.open(ConfirmDialogComponent, {
      data: {
        color: 'warn',
        title: 'Remove material',
        content: `Remove ${material.title}? Participants won’t see it anymore.`,
        onYesClick: () => this.store.remove(material.id),
      },
      maxWidth: 'calc(100vw - 2rem)',
      width: '28rem',
    });
  }
}
