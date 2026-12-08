import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';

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
 * Vertical handle between two side-by-side panels: drag it, or focus it and press the arrow keys, to resize the panel before it.
 * A collapsible handle also holds the button that collapses and expands the panel after it.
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
  readonly collapsible = input(false);
  readonly collapsed = input(false);
  /** Names the panel after the handle in the collapse button's label, e.g. "results" */
  readonly collapsibleName = input('panel');

  readonly percentChange = output<number>();
  readonly toggleCollapsed = output<void>();

  readonly MIN_SPLIT_PERCENT = MIN_SPLIT_PERCENT;
  readonly MAX_SPLIT_PERCENT = MAX_SPLIT_PERCENT;

  private dragging = false;

  /** @returns the percent shown to assistive technology: the set percent, or the panel's measured width while it has its default */
  currentPercent(): number {
    const percent = this.percent();
    if (percent != null) return Math.round(percent);
    const before = this.elementRef.nativeElement.previousElementSibling;
    const row = this.elementRef.nativeElement.parentElement;
    const rowWidth = row?.getBoundingClientRect().width ?? 0;
    return before && rowWidth ? Math.round(before.getBoundingClientRect().width / rowWidth * 100) : 50;
  }

  onPointerDown(event: PointerEvent): void {
    if (this.collapsed() || (event.target as HTMLElement).closest('button')) return;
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
    const step = event.key === 'ArrowLeft' ? -KEYBOARD_STEP_PERCENT : event.key === 'ArrowRight' ? KEYBOARD_STEP_PERCENT : 0;
    if (!step) return;
    event.preventDefault();
    this.percentChange.emit(clampSplitPercent(this.currentPercent() + step));
  }
}
