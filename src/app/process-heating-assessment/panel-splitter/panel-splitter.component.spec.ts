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

  it('reports the measured width of the panel before it once focused, while that panel keeps its default width', () => {
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; width: 1000px;';
    const before = document.createElement('div');
    before.style.cssText = 'flex: 0 0 300px;';
    row.append(before, fixture.nativeElement);
    document.body.appendChild(row);
    fixture.componentRef.setInput('percent', undefined);

    handle().dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();

    expect(handle().getAttribute('aria-valuenow')).toBe('30');
    row.remove();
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

  describe('collapse button', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('collapsibleName', 'results');
      fixture.detectChanges();
    });

    it('keeps the collapse button outside the separator, whose children assistive technology treats as plain content', () => {
      expect(handle().contains(toggleButton())).toBeFalse();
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
