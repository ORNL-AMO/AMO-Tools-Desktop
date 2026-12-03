import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { SystemAndEquipmentCurveHelpComponent } from './system-and-equipment-curve-help.component';
import { SystemAndEquipmentCurveService } from '../system-and-equipment-curve.service';

const HELP_SELECTORS = [
  'app-fan-curve-help',
  'app-fan-system-curve-help',
  'app-pump-curve-help',
  'app-pump-system-curve-help',
];

function makeCurveService(focusedCalculator: string, currentField: string) {
  return {
    focusedCalculator: new BehaviorSubject<string>(focusedCalculator),
    currentField: new BehaviorSubject<string>(currentField),
  };
}

describe('SystemAndEquipmentCurveHelpComponent', () => {
  let component: SystemAndEquipmentCurveHelpComponent;
  let fixture: ComponentFixture<SystemAndEquipmentCurveHelpComponent>;
  let curveService: ReturnType<typeof makeCurveService>;

  beforeEach(async () => {
    curveService = makeCurveService(undefined, 'default');

    await TestBed.configureTestingModule({
      declarations: [SystemAndEquipmentCurveHelpComponent],
      providers: [{ provide: SystemAndEquipmentCurveService, useValue: curveService as Partial<SystemAndEquipmentCurveService> }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(SystemAndEquipmentCurveHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function renderedHelpSelectors(): string[] {
    return HELP_SELECTORS.filter(selector => fixture.nativeElement.querySelector(selector) !== null);
  }

  describe('initialization', () => {
    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('reads focusedCalculator and currentField from the service', () => {
      expect(component.focusedCalculator).toBeUndefined();
      expect(component.currentField).toBe('default');
    });

    it('updates when the service emits new values', () => {
      curveService.focusedCalculator.next('pump-curve');
      curveService.currentField.next('maxFlow');
      expect(component.focusedCalculator).toBe('pump-curve');
      expect(component.currentField).toBe('maxFlow');
    });
  });

  describe('template visibility', () => {
    it('renders no help panel when no calculator is focused', () => {
      expect(renderedHelpSelectors()).toEqual([]);
    });

    it('renders no help panel for an unknown calculator', () => {
      curveService.focusedCalculator.next('unknown');
      fixture.detectChanges();
      expect(renderedHelpSelectors()).toEqual([]);
    });

    const cases = [
      { focusedCalculator: 'fan-curve', selector: 'app-fan-curve-help' },
      { focusedCalculator: 'fan-system-curve', selector: 'app-fan-system-curve-help' },
      { focusedCalculator: 'pump-curve', selector: 'app-pump-curve-help' },
      { focusedCalculator: 'pump-system-curve', selector: 'app-pump-system-curve-help' },
    ];

    cases.forEach(({ focusedCalculator, selector }) => {
      it(`renders only ${selector} when focusedCalculator is '${focusedCalculator}'`, () => {
        curveService.focusedCalculator.next(focusedCalculator);
        fixture.detectChanges();
        expect(renderedHelpSelectors()).toEqual([selector]);
      });
    });

    it('switches panels when the focused calculator changes', () => {
      curveService.focusedCalculator.next('fan-curve');
      fixture.detectChanges();
      curveService.focusedCalculator.next('pump-system-curve');
      fixture.detectChanges();
      expect(renderedHelpSelectors()).toEqual(['app-pump-system-curve-help']);
    });
  });

  describe('destroy', () => {
    it('stops updating from the service after destroy', () => {
      fixture.destroy();
      curveService.focusedCalculator.next('fan-curve');
      curveService.currentField.next('constant');
      expect(component.focusedCalculator).toBeUndefined();
      expect(component.currentField).toBe('default');
    });
  });
});
