import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { BehaviorSubject } from 'rxjs';
import { SystemCurveComponent } from './system-curve.component';
import { SystemAndEquipmentCurveService } from '../system-and-equipment-curve.service';
import { Settings } from '../../../shared/models/settings';

const MOCK_SETTINGS = { fanFlowRate: 'ft3/min' } as Settings;

function makeCurveService() {
  return {
    systemCurveCollapsed: new BehaviorSubject<string>('closed'),
    focusedCalculator: new BehaviorSubject<string>(undefined),
  };
}

describe('SystemCurveComponent', () => {
  let component: SystemCurveComponent;
  let fixture: ComponentFixture<SystemCurveComponent>;
  let curveService: ReturnType<typeof makeCurveService>;

  function render(equipmentType: string, isPrimaryCalculator: boolean, collapsed: string = 'closed') {
    curveService.systemCurveCollapsed.next(collapsed);
    fixture.componentRef.setInput('equipmentType', equipmentType);
    fixture.componentRef.setInput('isPrimaryCalculator', isPrimaryCalculator);
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  beforeEach(async () => {
    curveService = makeCurveService();

    await TestBed.configureTestingModule({
      imports: [NoopAnimationsModule],
      declarations: [SystemCurveComponent],
      providers: [{ provide: SystemAndEquipmentCurveService, useValue: curveService }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(SystemCurveComponent);
    component = fixture.componentInstance;
  });

  describe('initialization', () => {
    it('takes systemCurveCollapsed from the service', () => {
      render('fan', false, 'open');
      expect(component.systemCurveCollapsed).toBe('open');
    });

    it('follows later systemCurveCollapsed emissions', () => {
      render('fan', false);
      curveService.systemCurveCollapsed.next('open');
      expect(component.systemCurveCollapsed).toBe('open');
    });
  });

  describe('toggleCollapse', () => {
    it('opens and focuses the equipment system curve when closed and not primary', () => {
      render('pump', false);
      component.toggleCollapse();
      expect(curveService.systemCurveCollapsed.value).toBe('open');
      expect(curveService.focusedCalculator.value).toBe('pump-system-curve');
    });

    it('closes when open and not primary', () => {
      render('fan', false, 'open');
      component.toggleCollapse();
      expect(curveService.systemCurveCollapsed.value).toBe('closed');
      expect(curveService.focusedCalculator.value).toBeUndefined();
    });

    it('does nothing when it is the primary calculator', () => {
      render('fan', true);
      component.toggleCollapse();
      expect(curveService.systemCurveCollapsed.value).toBe('closed');
      expect(curveService.focusedCalculator.value).toBeUndefined();
    });

    it('is triggered by clicking the group label', () => {
      render('fan', false);
      query('h5.group-label').click();
      expect(curveService.systemCurveCollapsed.value).toBe('open');
    });
  });

  describe('template visibility', () => {
    const iconCases = [
      { collapsed: 'open', primary: false, minus: true, plus: false },
      { collapsed: 'closed', primary: false, minus: false, plus: true },
      { collapsed: 'open', primary: true, minus: false, plus: false },
      { collapsed: 'closed', primary: true, minus: false, plus: false },
    ];
    iconCases.forEach(c => {
      it(`collapsed=${c.collapsed}, primary=${c.primary}: minus ${c.minus ? 'shown' : 'hidden'}, plus ${c.plus ? 'shown' : 'hidden'}`, () => {
        render('fan', c.primary, c.collapsed);
        expect(query('.remove-curve') !== null).toBe(c.minus);
        expect(query('.add-curve') !== null).toBe(c.plus);
      });
    });

    it('hides both forms when closed', () => {
      render('fan', false, 'closed');
      expect(query('app-fan-system-curve-form')).toBeNull();
      expect(query('app-pump-system-curve-form')).toBeNull();
    });

    it('shows only the fan form when open and equipmentType is fan', () => {
      render('fan', false, 'open');
      expect(query('app-fan-system-curve-form')).not.toBeNull();
      expect(query('app-pump-system-curve-form')).toBeNull();
    });

    it('shows only the pump form when open and equipmentType is pump', () => {
      render('pump', false, 'open');
      expect(query('app-fan-system-curve-form')).toBeNull();
      expect(query('app-pump-system-curve-form')).not.toBeNull();
    });

    it('shows neither form when open and equipmentType is unknown', () => {
      render('other', false, 'open');
      expect(query('.mb-3.d-block')).not.toBeNull();
      expect(query('app-fan-system-curve-form')).toBeNull();
      expect(query('app-pump-system-curve-form')).toBeNull();
    });

    it('re-renders when the service collapse state changes', () => {
      render('fan', true, 'closed');
      curveService.systemCurveCollapsed.next('open');
      fixture.detectChanges();
      expect(query('app-fan-system-curve-form')).not.toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops following systemCurveCollapsed after destroy', () => {
      render('fan', false);
      fixture.destroy();
      curveService.systemCurveCollapsed.next('open');
      expect(component.systemCurveCollapsed).toBe('closed');
    });
  });
});
