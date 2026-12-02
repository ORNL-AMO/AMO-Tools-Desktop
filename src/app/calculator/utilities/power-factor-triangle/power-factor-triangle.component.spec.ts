import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { PowerFactorTriangleComponent } from './power-factor-triangle.component';
import { PowerFactorTriangleService } from './power-factor-triangle.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { PowerFactorTriangleInputs, PowerFactorTriangleOutputs } from '../../../shared/models/standalone';

function makeInputs(overrides: Partial<PowerFactorTriangleInputs> = {}): PowerFactorTriangleInputs {
  return { mode: 1, apparentPower: 100, realPower: 87, reactivePower: 49.31, phaseAngle: 29.5, powerFactor: 0.87, ...overrides };
}

function makeForm(inputs: PowerFactorTriangleInputs): UntypedFormGroup {
  const controls = {};
  Object.keys(inputs).forEach(key => controls[key] = new UntypedFormControl(inputs[key]));
  return new UntypedFormGroup(controls);
}

const RESULTS: PowerFactorTriangleOutputs = { apparentPower: 1, realPower: 2, reactivePower: 3, phaseAngle: 4, powerFactor: 0.5 };

describe('PowerFactorTriangleComponent', () => {
  let component: PowerFactorTriangleComponent;
  let fixture: ComponentFixture<PowerFactorTriangleComponent>;
  let serviceSpy: jasmine.SpyObj<PowerFactorTriangleService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;

  const query = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);

  function create() {
    fixture = TestBed.createComponent(PowerFactorTriangleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('PowerFactorTriangleService', [
      'generateExample', 'getResetData', 'getFormFromObj', 'getObjFromForm', 'getResults',
    ]);
    serviceSpy.inputData = undefined;
    serviceSpy.generateExample.and.callFake(() => makeInputs());
    serviceSpy.getResetData.and.callFake(() => makeInputs({ apparentPower: 0, realPower: 0 }));
    serviceSpy.getFormFromObj.and.callFake((inputs: PowerFactorTriangleInputs) => makeForm(inputs));
    serviceSpy.getObjFromForm.and.callFake((form: UntypedFormGroup) => form.getRawValue());
    serviceSpy.getResults.and.returnValue(RESULTS);

    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [PowerFactorTriangleComponent],
      providers: [
        { provide: PowerFactorTriangleService, useValue: serviceSpy },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      create();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-power-factor-correction');
    });

    it('generates example data when the service has no saved inputs', () => {
      create();
      expect(serviceSpy.generateExample).toHaveBeenCalled();
      expect(serviceSpy.inputData).toEqual(makeInputs());
      expect(component.results).toEqual(RESULTS);
    });

    it('restores saved service inputs when present', () => {
      const saved = makeInputs({ mode: 5, realPower: 40 });
      serviceSpy.inputData = saved;
      create();
      expect(serviceSpy.generateExample).not.toHaveBeenCalled();
      expect(serviceSpy.getFormFromObj).toHaveBeenCalledWith(saved);
      expect(serviceSpy.getResults).toHaveBeenCalledWith(saved);
    });
  });

  describe('calculation triggers', () => {
    it('calculate stores the form and recalculates from its value', () => {
      create();
      const form = makeForm(makeInputs({ mode: 2, apparentPower: 50 }));
      component.calculate(form);
      expect(component.powerFactorTriangleForm).toBe(form);
      expect(serviceSpy.getResults).toHaveBeenCalledWith(makeInputs({ mode: 2, apparentPower: 50 }));
    });

    it('btnResetData resets inputs and recalculates', () => {
      create();
      component.btnResetData();
      expect(component.inputData).toEqual(makeInputs({ apparentPower: 0, realPower: 0 }));
      expect(serviceSpy.getResults).toHaveBeenCalledWith(makeInputs({ apparentPower: 0, realPower: 0 }));
    });

    it('btnGenerateExample regenerates the example and recalculates', () => {
      create();
      serviceSpy.getResults.calls.reset();
      component.btnGenerateExample();
      expect(serviceSpy.getResults).toHaveBeenCalledWith(makeInputs());
    });
  });

  describe('user actions', () => {
    it('changeField sets the current field', () => {
      create();
      component.changeField('phaseAngle');
      expect(component.currentField).toBe('phaseAngle');
    });

    it('setSmallScreenTab updates the small screen tab', () => {
      create();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('template visibility: graph/help tabs', () => {
    it('shows the graph and hides help by default', () => {
      create();
      expect(query('app-power-factor-triangle-results')).not.toBeNull();
      expect(query('#systemCurveGraph')).not.toBeNull();
      expect(query('app-power-factor-triangle-help')).toBeNull();
    });

    it('shows help and hides the graph when the help tab is selected', () => {
      create();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-power-factor-triangle-help')).not.toBeNull();
      expect(query('app-power-factor-triangle-results')).toBeNull();
      expect(query('#systemCurveGraph')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('saves the current inputs to the service', () => {
      create();
      component.calculate(makeForm(makeInputs({ mode: 7 })));
      fixture.destroy();
      expect(serviceSpy.inputData).toEqual(makeInputs({ mode: 7 }));
    });
  });
});
