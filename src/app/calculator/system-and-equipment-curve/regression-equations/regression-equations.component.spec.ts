import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RegressionEquationsComponent } from './regression-equations.component';
import { SystemAndEquipmentCurveService } from '../system-and-equipment-curve.service';
import { RegressionEquationsService } from '../regression-equations.service';

interface CurveServiceMock {
  selectedEquipmentCurveFormView: BehaviorSubject<string>;
  equipmentCurveCollapsed: BehaviorSubject<string>;
  systemCurveCollapsed: BehaviorSubject<string>;
}

interface RegressionServiceMock {
  baselineEquipmentRegressionEquation: BehaviorSubject<string>;
  baselineEquipmentCurveByDataRSquared: BehaviorSubject<number>;
  modificationEquipmentRegressionEquation: BehaviorSubject<string>;
  systemCurveRegressionEquation: BehaviorSubject<string>;
}

function makeCurveService(): CurveServiceMock {
  return {
    selectedEquipmentCurveFormView: new BehaviorSubject<string>('Equation'),
    equipmentCurveCollapsed: new BehaviorSubject<string>('closed'),
    systemCurveCollapsed: new BehaviorSubject<string>('closed'),
  };
}

function makeRegressionService(): RegressionServiceMock {
  return {
    baselineEquipmentRegressionEquation: new BehaviorSubject<string>('baseline-eq'),
    baselineEquipmentCurveByDataRSquared: new BehaviorSubject<number>(0.98765),
    modificationEquipmentRegressionEquation: new BehaviorSubject<string>('modification-eq'),
    systemCurveRegressionEquation: new BehaviorSubject<string>('system-eq'),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('RegressionEquationsComponent', () => {
  let component: RegressionEquationsComponent;
  let fixture: ComponentFixture<RegressionEquationsComponent>;
  let curveService: CurveServiceMock;
  let regressionService: RegressionServiceMock;

  function createComponent(equipmentType: string = 'pump'): void {
    fixture = TestBed.createComponent(RegressionEquationsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('equipmentType', equipmentType);
    fixture.componentRef.setInput('isEquipmentCurvePrimary', true);
    fixture.detectChanges();
  }

  function tableTexts(): Array<Array<string>> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'))
      .map((table: HTMLElement) => Array.from(table.querySelectorAll('td')).map(td => normalize(td.textContent)));
  }

  function rowTexts(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('tr'))
      .map((row: HTMLElement) => normalize(row.textContent));
  }

  beforeEach(async () => {
    curveService = makeCurveService();
    regressionService = makeRegressionService();

    await TestBed.configureTestingModule({
      declarations: [RegressionEquationsComponent],
      providers: [
        { provide: SystemAndEquipmentCurveService, useValue: curveService },
        { provide: RegressionEquationsService, useValue: regressionService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('labels pump curves for pump equipment', () => {
      createComponent('pump');
      expect(component.equipmentLabel).toBe('Pump');
    });

    it('labels fan curves for non-pump equipment', () => {
      createComponent('fan');
      expect(component.equipmentLabel).toBe('Fan');
    });

    it('copies the current service values into component state', () => {
      createComponent();
      expect(component.selectedEquipmentCurveFormView).toBe('Equation');
      expect(component.equipmentCurveCollapsed).toBe('closed');
      expect(component.systemCurveCollapsed).toBe('closed');
      expect(component.baselineEquipmentRegressionEquation).toBe('baseline-eq');
      expect(component.baselineEquipmentCurveByDataRSquared).toBe(0.98765);
      expect(component.modificationEquipmentRegressionEquation).toBe('modification-eq');
      expect(component.systemCurveRegressionEquation).toBe('system-eq');
    });
  });

  describe('template visibility', () => {
    it('hides both tables when system and equipment curves are collapsed', () => {
      createComponent();
      expect(fixture.nativeElement.querySelectorAll('table').length).toBe(0);
    });

    it('shows only the system curve table when the system curve is open', () => {
      curveService.systemCurveCollapsed.next('open');
      createComponent();
      expect(tableTexts()).toEqual([['System Curve', 'system-eq']]);
    });

    it('shows only the equipment curve table when the equipment curve is open', () => {
      curveService.equipmentCurveCollapsed.next('open');
      createComponent('pump');
      expect(tableTexts()).toEqual([['Baseline Pump Curve', 'baseline-eq', 'Modified Pump Curve', 'modification-eq']]);
    });

    it('shows both tables when both curves are open', () => {
      curveService.systemCurveCollapsed.next('open');
      curveService.equipmentCurveCollapsed.next('open');
      createComponent('fan');
      expect(tableTexts()).toEqual([
        ['System Curve', 'system-eq'],
        ['Baseline Fan Curve', 'baseline-eq', 'Modified Fan Curve', 'modification-eq'],
      ]);
    });

    it('shows the r² row when the equipment curve is open and the form view is Data', () => {
      curveService.equipmentCurveCollapsed.next('open');
      curveService.selectedEquipmentCurveFormView.next('Data');
      createComponent();
      expect(rowTexts()).toContain('r2: 0.9877');
    });

    it('hides the r² row when the equipment curve is open and the form view is Equation', () => {
      curveService.equipmentCurveCollapsed.next('open');
      createComponent();
      expect(rowTexts().some(text => text.startsWith('r2'))).toBeFalse();
    });

    it('hides the r² row when the form view is Data but the equipment curve is collapsed', () => {
      curveService.selectedEquipmentCurveFormView.next('Data');
      curveService.systemCurveCollapsed.next('open');
      createComponent();
      expect(rowTexts().some(text => text.startsWith('r2'))).toBeFalse();
    });
  });

  describe('observers', () => {
    it('re-renders when the system curve regression equation changes', () => {
      curveService.systemCurveCollapsed.next('open');
      createComponent();
      regressionService.systemCurveRegressionEquation.next('new-system-eq');
      expect(tableTexts()).toEqual([['System Curve', 'new-system-eq']]);
    });

    it('re-renders when the baseline and modification equations change', () => {
      curveService.equipmentCurveCollapsed.next('open');
      createComponent();
      regressionService.baselineEquipmentRegressionEquation.next('new-baseline');
      regressionService.modificationEquipmentRegressionEquation.next('new-modification');
      expect(tableTexts()).toEqual([['Baseline Pump Curve', 'new-baseline', 'Modified Pump Curve', 'new-modification']]);
    });

    it('re-renders when the r² value changes', () => {
      curveService.equipmentCurveCollapsed.next('open');
      curveService.selectedEquipmentCurveFormView.next('Data');
      createComponent();
      regressionService.baselineEquipmentCurveByDataRSquared.next(0.5);
      expect(rowTexts()).toContain('r2: 0.5');
    });

    it('shows a table after its curve is opened', () => {
      createComponent();
      curveService.systemCurveCollapsed.next('open');
      fixture.detectChanges();
      expect(tableTexts()).toEqual([['System Curve', 'system-eq']]);
    });

    it('hides a table after its curve is collapsed', () => {
      curveService.equipmentCurveCollapsed.next('open');
      createComponent();
      curveService.equipmentCurveCollapsed.next('closed');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('table').length).toBe(0);
    });
  });

  describe('destroy', () => {
    it('stops updating component state after destroy', () => {
      createComponent();
      fixture.destroy();
      curveService.systemCurveCollapsed.next('open');
      curveService.equipmentCurveCollapsed.next('open');
      curveService.selectedEquipmentCurveFormView.next('Data');
      regressionService.systemCurveRegressionEquation.next('after-destroy');
      regressionService.baselineEquipmentRegressionEquation.next('after-destroy');
      regressionService.modificationEquipmentRegressionEquation.next('after-destroy');
      regressionService.baselineEquipmentCurveByDataRSquared.next(0.1);

      expect(component.systemCurveCollapsed).toBe('closed');
      expect(component.equipmentCurveCollapsed).toBe('closed');
      expect(component.selectedEquipmentCurveFormView).toBe('Equation');
      expect(component.systemCurveRegressionEquation).toBe('system-eq');
      expect(component.baselineEquipmentRegressionEquation).toBe('baseline-eq');
      expect(component.modificationEquipmentRegressionEquation).toBe('modification-eq');
      expect(component.baselineEquipmentCurveByDataRSquared).toBe(0.98765);
    });
  });
});
