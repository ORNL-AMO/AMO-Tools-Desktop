import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';

/** Narrowest and widest the panel before the handle may be, as a percent of the row */
export const MIN_SPLIT_PERCENT = 25;
export const MAX_SPLIT_PERCENT = 75;
const KEYBOARD_STEP_PERCENT = 2;

/**
 * @param percent width of the panel before the handle, as a percent of the row
 * @returns the percent kept within {@link MIN_SPLIT_PERCENT} and {@link MAX_SPLIT_PERCENT}
 */
export function clampSplitPercent(percent: number): number {
  return Math.min(MAX_SPLIT_PERCENT, Math.max(MIN_SPLIT_PERCENT, percent));
}

/**
 * @param key the pressed key
 * @returns the percent an arrow key moves the handle by, or 0 for any other key
 */
function keyboardStep(key: string): number {
  if (key === 'ArrowLeft') return -KEYBOARD_STEP_PERCENT;
  if (key === 'ArrowRight') return KEYBOARD_STEP_PERCENT;
  return 0;
}

/**
 * Vertical handle between two side-by-side panels: drag it, or focus it and press the arrow keys, to resize the panel before it.
 * It also holds the button that collapses and expands the panel after it.
 * Place it as a direct child of the flex row, between the two panels.
 */
@Component({
  selector: 'app-panel-splitter',
  standalone: false,
  templateUrl: './panel-splitter.component.html',
  styleUrl: './panel-splitter.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PanelSplitterComponent {
  private readonly elementRef: ElementRef<HTMLElement> = inject(ElementRef);

  /** Width of the panel before the handle, as a percent of the row; undefined while it keeps its default width */
  readonly percent = input<number | undefined>();
  /** Names what the handle resizes, e.g. "Resize results panel" */
  readonly label = input.required<string>();
  readonly collapsed = input(false);
  /** Names the panel after the handle in the collapse button's label, e.g. "results" */
  readonly collapsibleName = input('panel');

  readonly percentChange = output<number>();
  readonly toggleCollapsed = output<void>();

  readonly MIN_SPLIT_PERCENT = MIN_SPLIT_PERCENT;
  readonly MAX_SPLIT_PERCENT = MAX_SPLIT_PERCENT;

  readonly toggleLabel = computed(() => (this.collapsed() ? 'Expand ' : 'Collapse ') + this.collapsibleName());

  // Measured on focus rather than in the template, so change detection doesn't force a layout read.
  private readonly measuredPercent = signal(50);
  readonly valueNow = computed(() => this.collapsed() ? null : Math.round(this.percent() ?? this.measuredPercent()));

  private dragging = false;

  onFocus(): void {
    this.measuredPercent.set(this.measurePercent());
  }

  /** @returns the panel's measured width before the handle, as a percent of the row */
  private measurePercent(): number {
    const before = this.elementRef.nativeElement.previousElementSibling;
    const row = this.elementRef.nativeElement.parentElement;
    const rowWidth = row?.getBoundingClientRect().width ?? 0;
    return before && rowWidth ? Math.round(before.getBoundingClientRect().width / rowWidth * 100) : 50;
  }

  onPointerDown(event: PointerEvent): void {
    if (this.collapsed()) return;
    this.dragging = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragging) return;
    const row = this.elementRef.nativeElement.parentElement?.getBoundingClientRect();
    if (!row?.width) return;
    this.percentChange.emit(clampSplitPercent((event.clientX - row.left) / row.width * 100));
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.collapsed()) return;
    const step = keyboardStep(event.key);
    if (!step) return;
    event.preventDefault();
    this.percentChange.emit(clampSplitPercent((this.percent() ?? this.measurePercent()) + step));
  }
}
