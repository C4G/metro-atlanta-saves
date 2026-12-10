import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

const HELP_POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8, offsetX: -8 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -8, offsetX: -8 },
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 8 },
];

let nextHelpId = 0;

@Component({
  selector: 'mas-field-help',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      class="flex h-6 w-6 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-brand-soft hover:text-brand-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-brand aria-expanded:bg-brand-soft aria-expanded:text-brand-strong"
      [attr.aria-label]="'About ' + label().toLowerCase()"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() ? helpId : null"
      (click)="open.set(!open())"
    >
      <mat-icon class="mas-icon-sm" aria-hidden="true">info</mat-icon>
    </button>
    <ng-template
      cdkConnectedOverlay
      cdkConnectedOverlayHasBackdrop
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      (backdropClick)="open.set(false)"
      (detach)="open.set(false)"
      (overlayKeydown)="closeOnEscape($event)"
    >
      <div
        [id]="helpId"
        role="note"
        class="w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-brand/25 bg-surface-raised px-3.5 py-3 text-sm text-ink shadow-xl"
      >
        <p class="font-bold">{{ label() }}</p>
        <p class="mt-0.5 text-ink-muted">{{ text() }}</p>
      </div>
    </ng-template>
  `,
  host: { class: 'inline-flex' },
})
export class FieldHelpComponent {
  readonly label = input.required<string>();
  readonly text = input.required<string>();
  readonly open = signal(false);
  readonly positions = HELP_POSITIONS;
  readonly helpId = `field-help-${nextHelpId++}`;

  closeOnEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.open.set(false);
  }
}
