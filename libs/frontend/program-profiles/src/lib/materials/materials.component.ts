import { ChangeDetectionStrategy, Component, effect, inject, input, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import {
  LoaderComponent,
  materialIcon,
  materialMeta,
  openMaterial,
  SectionPanelComponent,
} from '@mas/frontend-shared-components';
import { MATERIAL_FILTERS, ProgramMaterialsStore } from '@mas/frontend-shared-data-access';
import { MaterialKind, ProgramMaterialView } from '@mas/models';

const THUMB: Record<MaterialKind, string> = {
  video: 'bg-gradient-to-br from-brand-strong to-review text-brand-on',
  slides: 'bg-warn-soft text-warn-ink',
  document: 'bg-review-soft text-review-ink',
  image: 'bg-brand-soft text-brand-strong',
  link: 'bg-surface-subtle text-ink-muted',
};

@Component({
  selector: 'mas-materials',
  imports: [LoaderComponent, MatIcon, SectionPanelComponent],
  providers: [ProgramMaterialsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-section-panel heading="Materials" headingId="materials-heading" [count]="store.materials().length">
      <div panelActions class="flex flex-wrap gap-1.5" role="group" aria-label="Show">
        @for (option of filters; track option.value) {
          <button
            type="button"
            class="min-h-8 rounded-full border px-3 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            [class]="
              store.kindFilter() === option.value
                ? 'border-brand bg-brand-soft/45 text-brand-strong'
                : 'border-outline text-ink-muted hover:border-brand/60 hover:text-ink'
            "
            [attr.aria-pressed]="store.kindFilter() === option.value"
            (click)="store.setKindFilter(option.value)"
          >
            {{ option.label }}
          </button>
        }
      </div>
      <div class="flex flex-col gap-6 p-4 sm:p-5">
        @if (store.loading() && !store.loaded()) {
          <mas-loader label="Loading materials" />
        } @else if (store.error() && !store.loaded()) {
          <p class="text-sm text-ink-muted" role="alert">{{ store.error() }}</p>
        } @else {
          @for (group of store.groups(); track group.key) {
            <section class="flex flex-col gap-3" [attr.aria-labelledby]="'materials-' + group.key">
              <div class="flex items-baseline justify-between gap-2">
                <h3
                  [id]="'materials-' + group.key"
                  class="text-sm font-bold"
                  [class.text-brand-strong]="group.key === 'now'"
                >
                  {{ group.title }}
                </h3>
                <span class="text-xs text-ink-muted">
                  {{ group.items.length }} {{ group.items.length === 1 ? 'item' : 'items' }}
                </span>
              </div>
              <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                @for (material of group.items; track material.id) {
                  <li>
                    <button
                      type="button"
                      class="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-brand/25 bg-surface-raised/70 text-left transition-colors hover:border-brand/70 hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      [attr.aria-label]="'Open ' + material.title + (material.viewed ? '' : ', new')"
                      (click)="open(material)"
                    >
                      <span
                        class="relative flex aspect-[16/7] w-full items-center justify-center"
                        [class]="thumb[material.kind]"
                        aria-hidden="true"
                      >
                        @if (material.kind === 'video') {
                          <span
                            class="flex h-11 w-11 items-center justify-center rounded-full bg-surface-raised/90 text-brand-strong shadow-sm transition-transform group-hover:scale-105 motion-reduce:transition-none"
                          >
                            <mat-icon>play_arrow</mat-icon>
                          </span>
                        } @else {
                          <mat-icon class="!h-9 !w-9 !text-[2.25rem]">{{ icon(material.kind) }}</mat-icon>
                        }
                      </span>
                      <span class="flex flex-1 flex-col gap-1 p-3.5">
                        <span class="flex items-start gap-2 text-sm font-bold leading-5">
                          @if (!material.viewed) {
                            <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" aria-hidden="true"></span>
                          }
                          {{ material.title }}
                        </span>
                        <span class="text-xs text-ink-muted">{{ meta(material) }}</span>
                        @if (material.description) {
                          <span class="line-clamp-2 text-xs text-ink-muted">{{ material.description }}</span>
                        }
                      </span>
                    </button>
                  </li>
                }
              </ul>
            </section>
          } @empty {
            <div
              class="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-outline px-4 py-10 text-center"
            >
              <mat-icon class="!h-8 !w-8 !text-[2rem] text-ink-subtle" aria-hidden="true">folder_open</mat-icon>
              <p class="text-sm font-bold">
                {{ store.kindFilter() === 'all' ? 'No materials yet' : 'Nothing of this type yet' }}
              </p>
              <p class="max-w-sm text-sm text-ink-muted">
                Your program team will add videos, slides and resources here.
              </p>
            </div>
          }
        }
      </div>
    </mas-section-panel>
  `,
  host: { class: 'block' },
})
export default class MaterialsComponent {
  readonly id = input.required<string>();
  readonly store = inject(ProgramMaterialsStore);
  private readonly dialog = inject(MatDialog);
  readonly filters = MATERIAL_FILTERS;
  readonly thumb = THUMB;
  readonly icon = materialIcon;
  readonly meta = materialMeta;
  readonly loadEffect = effect(() => {
    const id = this.id();
    untracked(() => this.store.load(id));
  });

  open(material: ProgramMaterialView): void {
    openMaterial(this.dialog, material, this.store.fileUrl(material.id), () => this.store.markViewed(material.id));
    if (material.fileName) this.store.markViewed(material.id);
  }
}
