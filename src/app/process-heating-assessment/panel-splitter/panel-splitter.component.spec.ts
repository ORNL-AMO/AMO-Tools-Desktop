import { ComponentFixture, TestBed } from '@angular/core/testing';
import { clampSplitPercent, MAX_SPLIT_PERCENT, MIN_SPLIT_PERCENT, PanelSplitterComponent } from './panel-splitter.component';

describe('PanelSplitterComponent', () => {
  let fixture: ComponentFixture<PanelSplitterComponent>;
  let emitted: number[];
  let toggles: number;

  const handle = (): HTMLElement => fixture.nativeElement.querySelector('.splitter');
  const toggleButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('.splitter-toggle');
  const pressKey = (key: string): void => {
    handle().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [PanelSplitterComponent] });
    fixture = TestBed.createComponent(PanelSplitterComponent);
    fixture.componentRef.setInput('label', 'Resize results panel');
    fixture.componentRef.setInput('percent', 50);
    emitted = [];
    toggles = 0;
    fixture.componentInstance.percentChange.subscribe(percent => emitted.push(percent));
    fixture.componentInstance.toggleCollapsed.subscribe(() => toggles++);
    fixture.detectChanges();
  });

  it('keeps a split percent within the allowed range', () => {
    expect(clampSplitPercent(5)).toBe(MIN_SPLIT_PERCENT);
    expect(clampSplitPercent(95)).toBe(MAX_SPLIT_PERCENT);
    expect(clampSplitPercent(40)).toBe(40);
  });

  it('labels the handle as a focusable vertical separator with its current value', () => {
    expect(handle().getAttribute('role')).toBe('separator');
    expect(handle().getAttribute('aria-label')).toBe('Resize results panel');
    expect(handle().getAttribute('tabindex')).toBe('0');
    expect(handle().getAttribute('aria-valuenow')).toBe('50');
  });

  it('resizes by a small step with the arrow keys, within the allowed range', () => {
    pressKey('ArrowLeft');
    pressKey('ArrowRight');
    pressKey('Enter');
    expect(emitted).toEqual([48, 52]);

    fixture.componentRef.setInput('percent', MAX_SPLIT_PERCENT);
    fixture.detectChanges();
    pressKey('ArrowRight');
    expect(emitted[2]).toBe(MAX_SPLIT_PERCENT);
  });

  it('shows no collapse button unless the handle is collapsible', () => {
    expect(toggleButton()).toBeNull();
  });

  describe('when collapsible', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('collapsible', true);
      fixture.componentRef.setInput('collapsibleName', 'results');
      fixture.detectChanges();
    });

    it('collapses the panel after it from the handle button', () => {
      expect(toggleButton().getAttribute('aria-label')).toBe('Collapse results');
      expect(toggleButton().getAttribute('aria-expanded')).toBe('true');

      toggleButton().click();

      expect(toggles).toBe(1);
    });

    it('offers to expand, and no longer resizes, while collapsed', () => {
      fixture.componentRef.setInput('collapsed', true);
      fixture.detectChanges();

      expect(toggleButton().getAttribute('aria-label')).toBe('Expand results');
      expect(toggleButton().getAttribute('aria-expanded')).toBe('false');
      expect(handle().getAttribute('tabindex')).toBeNull();

      pressKey('ArrowLeft');
      fixture.componentInstance.onPointerDown(new PointerEvent('pointerdown', { pointerId: 1 }));
      fixture.componentInstance.onPointerMove(new PointerEvent('pointermove', { clientX: 10 }));

      expect(emitted).toEqual([]);
    });
  });
});
