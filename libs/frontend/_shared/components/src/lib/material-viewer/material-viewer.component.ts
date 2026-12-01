import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { MATERIAL_KINDS, MaterialKind, POWERPOINT_TYPES, ProgramMaterialView, videoEmbedUrl } from '@mas/models';

export type MaterialViewerData = { material: ProgramMaterialView; fileUrl: string };

export const materialIcon = (kind: MaterialKind) =>
  MATERIAL_KINDS.find(({ value }) => value === kind)?.icon ?? 'description';

export const fileSize = (bytes: number | null) =>
  !bytes
    ? ''
    : bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const linkHost = (url: string | null) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
};

export const materialMeta = (material: ProgramMaterialView) =>
  [
    MATERIAL_KINDS.find(({ value }) => value === material.kind)?.label,
    material.url ? linkHost(material.url) : fileSize(material.fileSize),
    material.isShared ? 'Portal how-to' : null,
  ]
    .filter(Boolean)
    .join(' · ');

export type MaterialDisplay = 'video' | 'embed' | 'pdf' | 'image' | 'download' | 'link';

export const materialDisplay = (material: ProgramMaterialView): MaterialDisplay => {
  if (material.url) return videoEmbedUrl(material.url) ? 'embed' : 'link';
  const type = material.fileType ?? '';
  if (type.startsWith('video/')) return 'video';
  if (type === 'application/pdf') return 'pdf';
  if (type.startsWith('image/')) return 'image';
  return 'download';
};

export const openMaterial = (
  dialog: MatDialog,
  material: ProgramMaterialView,
  fileUrl: string,
  onViewed: () => void,
) => {
  if (materialDisplay(material) === 'link' && material.url) {
    window.open(material.url, '_blank', 'noopener');
    onViewed();
    return;
  }
  if (materialDisplay(material) === 'embed') onViewed();
  dialog.open<MaterialViewerComponent, MaterialViewerData>(MaterialViewerComponent, {
    data: { material, fileUrl },
    width: '56rem',
    maxWidth: 'calc(100vw - 1rem)',
    panelClass: 'mas-card-dialog',
    backdropClass: 'mas-card-backdrop',
    ariaLabelledBy: 'material-viewer-heading',
    autoFocus: 'dialog',
  });
};

@Component({
  selector: 'mas-material-viewer',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let material = data.material;
    <section
      class="flex max-h-[calc(100dvh-4rem)] flex-col overflow-hidden rounded-2xl border border-outline/65 bg-surface/95 text-ink shadow-xl backdrop-blur-lg"
      aria-labelledby="material-viewer-heading"
    >
      <div class="flex items-center gap-3 border-b border-outline/55 py-3 pl-4 pr-3 sm:pl-5">
        <span
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft/80 text-brand-strong"
          aria-hidden="true"
        >
          <mat-icon class="mas-icon-md">{{ icon() }}</mat-icon>
        </span>
        <div class="min-w-0 flex-1">
          <h2 id="material-viewer-heading" class="truncate text-lg font-bold">{{ material.title }}</h2>
          <p class="truncate text-xs text-ink-muted">{{ meta() }}</p>
        </div>
        @if (display() !== 'embed') {
          <a
            [href]="data.fileUrl"
            target="_blank"
            rel="noopener"
            class="hidden min-h-9 items-center gap-1.5 rounded-xl border border-brand/25 px-3 text-xs font-bold hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:inline-flex"
          >
            <mat-icon class="mas-icon-sm" aria-hidden="true">open_in_new</mat-icon>
            Open in a new tab
          </a>
        }
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand/25 hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          aria-label="Close"
          (click)="dialogRef.close()"
        >
          <mat-icon class="mas-icon-md" aria-hidden="true">close</mat-icon>
        </button>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto bg-ink/5 p-3 sm:p-4">
        @switch (display()) {
          @case ('video') {
            <video class="aspect-video w-full rounded-xl bg-black" controls preload="metadata" [src]="data.fileUrl">
              Your browser can’t play this video. Use “Open in a new tab” to download it.
            </video>
          }
          @case ('embed') {
            <iframe
              class="aspect-video w-full rounded-xl border-0 bg-black"
              [src]="embedUrl()"
              [title]="material.title"
              allow="autoplay; fullscreen; picture-in-picture"
              allowfullscreen
            ></iframe>
          }
          @case ('pdf') {
            <iframe
              class="h-[70dvh] w-full rounded-xl border-0 bg-surface-raised"
              [src]="safeFileUrl()"
              [title]="material.title"
            ></iframe>
          }
          @case ('image') {
            <img class="mx-auto max-h-[70dvh] rounded-xl object-contain" [src]="data.fileUrl" [alt]="material.title" />
          }
          @default {
            <div class="flex flex-col items-center gap-3 rounded-xl bg-surface-raised px-4 py-10 text-center">
              <mat-icon class="!h-10 !w-10 !text-[2.5rem] text-brand-strong" aria-hidden="true">{{ icon() }}</mat-icon>
              <p class="max-w-md text-sm text-ink-muted">
                {{
                  isPowerPoint()
                    ? 'PowerPoint files can’t be shown in the browser. Download it to view the slides.'
                    : 'This file can’t be shown in the browser. Download it to open it.'
                }}
              </p>
              <a
                [href]="data.fileUrl"
                [attr.download]="material.fileName"
                class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-brand-strong bg-brand-strong px-4 text-sm font-bold text-brand-on hover:bg-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <mat-icon class="mas-icon-sm" aria-hidden="true">download</mat-icon>
                Download {{ material.fileName }}
              </a>
            </div>
          }
        }
        @if (material.description) {
          <p class="mt-3 max-w-prose text-sm text-ink-muted">{{ material.description }}</p>
        }
      </div>
    </section>
  `,
})
export class MaterialViewerComponent {
  readonly data = inject<MaterialViewerData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<MaterialViewerComponent>);
  private readonly sanitizer = inject(DomSanitizer);
  readonly display = computed(() => materialDisplay(this.data.material));
  readonly icon = computed(() => materialIcon(this.data.material.kind));
  readonly meta = computed(() => materialMeta(this.data.material));
  readonly isPowerPoint = computed(() => POWERPOINT_TYPES.includes(this.data.material.fileType ?? ''));
  readonly embedUrl = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(videoEmbedUrl(this.data.material.url ?? '') ?? 'about:blank'),
  );
  readonly safeFileUrl = computed(() => this.sanitizer.bypassSecurityTrustResourceUrl(this.data.fileUrl));
}
