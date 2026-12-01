import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { AuthStore } from '@mas/frontend-shared-auth';
import { fileSize, SpinnerComponent } from '@mas/frontend-shared-components';
import {
  MaterialDraft,
  ProgramMaterialsStore,
  ProgramSessionsStore,
  TaskReviewStore,
} from '@mas/frontend-shared-data-access';
import {
  kindForFile,
  kindForLink,
  MATERIAL_FILE_TYPES,
  MATERIAL_KINDS,
  MATERIAL_VIDEO_TYPES,
  MAX_MATERIAL_FILE_BYTES,
  MAX_MATERIAL_VIDEO_BYTES,
  POWERPOINT_TYPES,
  ProgramMaterialView,
  sessionDateParts,
} from '@mas/models';
import { CONTROL, CONTROL_SOLID, FIELD, LABEL, SEGMENT, SEGMENT_BUTTON } from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';

export type MaterialDialogData = { material: ProgramMaterialView | null; month: number };

const LINK = /^https:\/\/\S+$/i;

export const materialFileProblem = (file: File) =>
  !MATERIAL_FILE_TYPES.includes(file.type)
    ? 'Upload a video (MP4, MOV, WebM), PDF, PowerPoint, Word document or image.'
    : MATERIAL_VIDEO_TYPES.includes(file.type)
      ? file.size > MAX_MATERIAL_VIDEO_BYTES
        ? 'Videos can be up to 500 MB. Put longer videos on YouTube or Vimeo and add the link.'
        : ''
      : file.size > MAX_MATERIAL_FILE_BYTES
        ? 'Files other than videos can be up to 50 MB.'
        : '';

export const draftFor = (material: ProgramMaterialView | null, month: number): MaterialDraft => ({
  title: material?.title ?? '',
  description: material?.description ?? '',
  kind: material?.kind ?? 'document',
  placement: material?.sessionId ? 'session' : material?.month ? 'month' : material ? 'program' : 'month',
  month: material?.month ?? month,
  sessionId: material?.sessionId ?? null,
  url: material?.url ?? '',
  everyProgram: material?.isShared ?? false,
  notify: false,
});

export const draftProblem = (draft: MaterialDraft, hasFile: boolean, isNew: boolean, source: 'file' | 'link') =>
  !draft.title.trim()
    ? 'Give the material a title.'
    : isNew && source === 'file' && !hasFile
      ? 'Choose a file to upload.'
      : isNew && source === 'link' && !LINK.test(draft.url.trim())
        ? 'Paste a link that starts with https://'
        : draft.placement === 'session' && !draft.sessionId
          ? 'Choose the session.'
          : '';

@Component({
  selector: 'mas-material-dialog',
  imports: [MatIcon, SpinnerComponent, WindowFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let value = draft();
    <mas-window-frame
      [heading]="isNew ? 'Add material' : 'Edit material'"
      headingId="material-dialog-heading"
      [busy]="materials.saving()"
    >
      <form class="flex flex-col gap-3.5 p-4 sm:p-5" (submit)="$event.preventDefault(); save()" novalidate>
        @if (isNew) {
          <div [class]="segmentClass + ' self-start'" role="group" aria-label="What to add">
            <button
              type="button"
              [class]="segmentButtonClass"
              [attr.aria-pressed]="source() === 'file'"
              (click)="source.set('file')"
            >
              <mat-icon class="mas-icon-sm" aria-hidden="true">upload</mat-icon>
              Upload a file
            </button>
            <button
              type="button"
              [class]="segmentButtonClass"
              [attr.aria-pressed]="source() === 'link'"
              (click)="source.set('link')"
            >
              <mat-icon class="mas-icon-sm" aria-hidden="true">link</mat-icon>
              Add a link
            </button>
          </div>
          @if (source() === 'file') {
            <label
              class="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed px-4 py-6 text-center transition-colors focus-within:ring-2 focus-within:ring-brand"
              [class]="
                dragging() ? 'border-brand bg-brand-soft/40' : 'border-brand/45 bg-brand-soft/15 hover:border-brand'
              "
              (dragover)="$event.preventDefault(); dragging.set(true)"
              (dragleave)="dragging.set(false)"
              (drop)="drop($event)"
            >
              <input type="file" class="sr-only" [accept]="accept" (change)="pick($event)" />
              @if (file(); as chosen) {
                <mat-icon class="!h-8 !w-8 !text-[2rem] text-brand-strong" aria-hidden="true">check_circle</mat-icon>
                <span class="max-w-full truncate text-sm font-bold">{{ chosen.name }}</span>
                <span class="text-xs text-ink-muted">{{ size(chosen.size) }} · choose another file to replace it</span>
              } @else {
                <mat-icon class="!h-8 !w-8 !text-[2rem] text-brand-strong" aria-hidden="true">cloud_upload</mat-icon>
                <span class="text-sm font-bold">Drag a file here or choose one</span>
                <span class="text-xs text-ink-muted">
                  Videos (MP4, MOV, WebM) up to 500 MB · PDF, PowerPoint, Word or images up to 50 MB
                </span>
              }
            </label>
            @if (isPowerPoint()) {
              <p
                class="flex items-start gap-2 rounded-xl border border-warn-ink/40 bg-warn-soft px-3 py-2.5 text-xs font-bold leading-5 text-warn-ink"
              >
                <mat-icon class="mas-icon-sm shrink-0" aria-hidden="true">info</mat-icon>
                Participants have to download PowerPoint files to see them. Upload a PDF version so it opens in the
                portal.
              </p>
            }
          } @else {
            <div class="flex flex-col gap-1.5">
              <label for="material-url" [class]="labelClass">Link</label>
              <input
                #url
                id="material-url"
                type="url"
                inputmode="url"
                [class]="fieldClass"
                placeholder="https://www.youtube.com/watch?v=…"
                [value]="value.url"
                (input)="setUrl(url.value)"
              />
              <p class="text-xs text-ink-muted">
                YouTube and Vimeo links play inside the portal. Other links open in a new tab.
              </p>
            </div>
          }
        }
        <div class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div class="flex flex-col gap-1.5">
            <label for="material-title" [class]="labelClass">Title</label>
            <input
              #title
              id="material-title"
              [class]="fieldClass"
              [value]="value.title"
              placeholder="For example Credit and debt workshop"
              (input)="patch({ title: title.value })"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="material-kind" [class]="labelClass">Type</label>
            <select #kind id="material-kind" [class]="fieldClass" (change)="patch({ kind: $any(kind.value) })">
              @for (option of kinds; track option.value) {
                <option [value]="option.value" [selected]="option.value === value.kind">{{ option.label }}</option>
              }
            </select>
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="material-description" [class]="labelClass">
            Description
            <span class="font-normal">(optional)</span>
          </label>
          <input
            #description
            id="material-description"
            [class]="fieldClass"
            [value]="value.description"
            placeholder="For example The slides from the Month 4 workshop"
            (input)="patch({ description: description.value })"
          />
        </div>
        @if (!value.everyProgram) {
          <div class="flex flex-col gap-1.5">
            <span id="material-placement" [class]="labelClass">Show it</span>
            <div [class]="segmentClass + ' flex-wrap self-start'" role="group" aria-labelledby="material-placement">
              <button
                type="button"
                [class]="segmentButtonClass"
                [attr.aria-pressed]="value.placement === 'program'"
                (click)="patch({ placement: 'program' })"
              >
                Whole program
              </button>
              <button
                type="button"
                [class]="segmentButtonClass"
                [attr.aria-pressed]="value.placement === 'month'"
                (click)="patch({ placement: 'month' })"
              >
                In a month
              </button>
              <button
                type="button"
                [class]="segmentButtonClass"
                [attr.aria-pressed]="value.placement === 'session'"
                [disabled]="!sessionOptions().length"
                (click)="patch({ placement: 'session' })"
              >
                With a session
              </button>
            </div>
          </div>
          @if (value.placement === 'month') {
            <div class="flex flex-col gap-1.5 sm:max-w-60">
              <label for="material-month" [class]="labelClass">Month</label>
              <select #month id="material-month" [class]="fieldClass" (change)="patch({ month: +month.value })">
                @for (option of monthOptions(); track option) {
                  <option [value]="option" [selected]="option === value.month">Month {{ option }}</option>
                }
              </select>
            </div>
          } @else if (value.placement === 'session') {
            <div class="flex flex-col gap-1.5">
              <label for="material-session" [class]="labelClass">Session</label>
              <select
                #session
                id="material-session"
                [class]="fieldClass"
                (change)="patch({ sessionId: session.value || null })"
              >
                <option value="" [selected]="!value.sessionId">Choose a session</option>
                @for (option of sessionOptions(); track option.id) {
                  <option [value]="option.id" [selected]="option.id === value.sessionId">{{ option.label }}</option>
                }
              </select>
            </div>
          }
        }
        @if (isNew) {
          <div class="flex flex-col gap-2">
            <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                class="h-4 w-4 accent-brand"
                [checked]="value.notify"
                [disabled]="value.everyProgram"
                (change)="patch({ notify: !value.notify })"
              />
              Email participants that it’s up
            </label>
            @if (isAdmin()) {
              <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  class="h-4 w-4 accent-brand"
                  [checked]="value.everyProgram"
                  (change)="patch({ everyProgram: !value.everyProgram, notify: false })"
                />
                Show it in every program, as a portal how-to
              </label>
            }
          </div>
        }
        @if (materials.progress() !== null) {
          <div class="flex flex-col gap-1">
            <div
              class="h-2 overflow-hidden rounded-full bg-ink/10"
              role="progressbar"
              aria-label="Upload progress"
              [attr.aria-valuenow]="materials.progress()"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <span
                class="block h-full rounded-full bg-brand transition-[width]"
                [style.width.%]="materials.progress()"
              ></span>
            </div>
            <span class="text-xs text-ink-muted">Uploading · {{ materials.progress() }}%</span>
          </div>
        }
        @if (problem() || materials.error()) {
          <p role="alert" class="text-xs font-bold text-danger">{{ problem() || materials.error() }}</p>
        }
      </form>
      <button
        windowFooter
        type="button"
        [class]="controlClass"
        [disabled]="materials.saving()"
        (click)="dialogRef.close()"
      >
        Cancel
      </button>
      <button windowFooter type="button" [class]="solidClass" [disabled]="materials.saving()" (click)="save()">
        @if (materials.saving()) {
          <mas-spinner />
        }
        {{ isNew ? 'Add material' : 'Save material' }}
      </button>
    </mas-window-frame>
  `,
})
export class MaterialDialogComponent {
  readonly dialogRef = inject(MatDialogRef<MaterialDialogComponent>);
  readonly data = inject<MaterialDialogData>(MAT_DIALOG_DATA);
  readonly materials = inject(ProgramMaterialsStore);
  private readonly sessions = inject(ProgramSessionsStore);
  private readonly review = inject(TaskReviewStore);
  readonly isAdmin = inject(AuthStore).isAdmin;
  readonly isNew = !this.data.material;
  readonly kinds = MATERIAL_KINDS;
  readonly accept = MATERIAL_FILE_TYPES.join(',');
  readonly size = fileSize;
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlClass = CONTROL;
  readonly solidClass = CONTROL_SOLID;
  readonly segmentClass = SEGMENT;
  readonly segmentButtonClass = SEGMENT_BUTTON + ' disabled:opacity-40';

  readonly source = signal<'file' | 'link'>('file');
  readonly draft = signal<MaterialDraft>(draftFor(this.data.material, this.data.month));
  readonly file = signal<File | null>(null);
  readonly fileProblem = signal('');
  readonly dragging = signal(false);
  readonly showProblem = signal(false);
  readonly isPowerPoint = computed(() => POWERPOINT_TYPES.includes(this.file()?.type ?? ''));
  readonly monthOptions = computed(() =>
    Array.from({ length: Math.max(this.review.months().length, 1) }, (_, index) => index + 1),
  );
  readonly sessionOptions = computed(() =>
    this.sessions.sessions().map((session) => {
      const { weekday, month, day } = sessionDateParts(session.startsAt, session.timeZone);
      return { id: session.id, label: `${session.name} · ${weekday}, ${month} ${day}` };
    }),
  );
  readonly problem = computed(
    () =>
      this.fileProblem() ||
      (this.showProblem() ? draftProblem(this.draft(), !!this.file(), this.isNew, this.source()) : ''),
  );

  constructor() {
    this.materials.clearError();
  }

  patch(changes: Partial<MaterialDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...changes }));
  }

  setUrl(url: string): void {
    this.patch({ url, kind: url.trim() ? kindForLink(url.trim()) : this.draft().kind });
  }

  pick(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const chosen = input.files?.[0];
    input.value = '';
    if (chosen) this.useFile(chosen);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const chosen = event.dataTransfer?.files?.[0];
    if (chosen) this.useFile(chosen);
  }

  save(): void {
    this.showProblem.set(true);
    if (this.problem()) return;
    const draft = { ...this.draft(), url: this.source() === 'link' ? this.draft().url : '' };
    const material = this.data.material;
    if (material) {
      this.materials.update({ id: material.id, draft, onSaved: () => this.dialogRef.close() });
    } else {
      this.materials.add({
        draft,
        file: this.source() === 'file' ? this.file() : null,
        onSaved: () => this.dialogRef.close(),
      });
    }
  }

  private useFile(chosen: File): void {
    const problem = materialFileProblem(chosen);
    this.fileProblem.set(problem);
    if (problem) return;
    this.file.set(chosen);
    const title = this.draft().title || chosen.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    this.patch({ title, kind: kindForFile(chosen.type) });
  }
}
