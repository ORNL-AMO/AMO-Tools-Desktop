import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { UntypedFormBuilder } from '@angular/forms';
import { BleedTestComponent } from './bleed-test.component';
import { BleedTestService } from './bleed-test.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { Calculator } from '../../../shared/models/calculators';
import { BleedTestInput } from '../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const ASSESSMENT = { id: 7 } as Assessment;

function makeInput(overrides: Partial<BleedTestInput> = {}): BleedTestInput {
  return { totalSystemVolume: 100, atmosphericPressure: 14.7, normalOperatingPressure: 150, testPressure: 75, time: 120, ...overrides };
}

describe('BleedTestComponent', () => {
  let component: BleedTestComponent;
  let fixture: ComponentFixture<BleedTestComponent>;
  let service: BleedTestService;
  let calculatorDbServiceSpy: jasmine.SpyObj<CalculatorDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  function helpTitles(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info div.my-2 h6'))
      .map((h: HTMLElement) => h.childNodes[0].textContent.trim());
  }

  function button(text: string): HTMLButtonElement {
    return Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find((b: HTMLButtonElement) => b.textContent.trim() === text) as HTMLButtonElement;
  }

  function createComponent(inputs: { [key: string]: any } = { settings: IMPERIAL_SETTINGS }): void {
    fixture = TestBed.createComponent(BleedTestComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    calculatorDbServiceSpy = jasmine.createSpyObj('CalculatorDbService', ['getByAssessmentId', 'saveAssessmentCalculator']);
    calculatorDbServiceSpy.saveAssessmentCalculator.and.returnValue(Promise.resolve() as any);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbServiceMock = { globalSettings: { unitsOfMeasure: 'Metric' } as Settings };

    await TestBed.configureTestingModule({
      declarations: [BleedTestComponent],
      providers: [
        BleedTestService,
        ConvertUnitsService,
        UntypedFormBuilder,
        { provide: CalculatorDbService, useValue: calculatorDbServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(BleedTestService);
  });

  describe('initialization', () => {
    it('sends the analytics event, sets empty inputs, and calculates', () => {
      spyOn(service, 'calculate').and.callThrough();
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-bleed-test');
      expect(service.bleedTestInput.getValue()).toEqual({
        totalSystemVolume: 0, atmosphericPressure: 0, normalOperatingPressure: 150, testPressure: 0, time: 0
      });
      expect(service.calculate).toHaveBeenCalledWith(IMPERIAL_SETTINGS);
      expect(calculatorDbServiceSpy.getByAssessmentId).not.toHaveBeenCalled();
    });

    it('falls back to global settings when none are provided', () => {
      createComponent({});
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });

    it('loads saved inputs from an assessment calculator', () => {
      const saved: Calculator = { assessmentId: 7, bleedTestInputs: makeInput() };
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(saved);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: ASSESSMENT });
      expect(calculatorDbServiceSpy.getByAssessmentId).toHaveBeenCalledWith(7);
      expect(service.bleedTestInput.getValue()).toEqual(makeInput());
    });

    it('fills an assessment calculator that has no bleed test inputs', () => {
      const saved: Calculator = { assessmentId: 7 };
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(saved);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: ASSESSMENT });
      expect(saved.bleedTestInputs).toEqual(service.bleedTestInput.getValue());
    });

    it('creates and saves a new assessment calculator when none exists', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: ASSESSMENT });
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(ASSESSMENT, {
        assessmentId: 7, bleedTestInputs: service.bleedTestInput.getValue()
      });
    });
  });

  describe('observeBleedTestInput', () => {
    it('recalculates and saves to the assessment calculator when inputs change', async () => {
      const saved: Calculator = { assessmentId: 7, bleedTestInputs: makeInput() };
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(saved);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: ASSESSMENT });
      calculatorDbServiceSpy.saveAssessmentCalculator.calls.reset();

      service.bleedTestInput.next(makeInput({ time: 60 }));
      await fixture.whenStable();

      expect(service.bleedTestOutput.getValue()).toBeCloseTo(100 * 75 / (60 * 14.7) * 1.25, 6);
      expect(saved.bleedTestInputs).toEqual(makeInput({ time: 60 }));
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(ASSESSMENT, saved);
    });

    it('does not calculate when inputs are cleared', () => {
      createComponent();
      spyOn(service, 'calculate');
      service.bleedTestInput.next(undefined);
      expect(service.calculate).not.toHaveBeenCalled();
    });
  });

  describe('template visibility: help', () => {
    it('shows no field help by default', () => {
      createComponent();
      expect(helpTitles()).toEqual([]);
    });

    const cases: Array<{ field: string, title: string, image: boolean }> = [
      { field: 'totalSystemVolume', title: 'Total System Volume', image: false },
      { field: 'normalOperatingPressure', title: 'Normal Operating Pressure', image: false },
      { field: 'atmosphericPressure', title: 'Atmospheric Pressure', image: false },
      { field: 'testPressure', title: 'Test Pressure', image: true },
      { field: 'time', title: 'Time (in minutes)', image: true },
    ];
    cases.forEach(({ field, title, image }) => {
      it(`shows only the ${field} help`, () => {
        createComponent();
        component.setField(field);
        fixture.detectChanges();
        expect(helpTitles()).toEqual([title]);
        expect(!!fixture.nativeElement.querySelector('img.bleed-test-help')).toBe(image);
      });
    });
  });

  describe('buttons', () => {
    beforeEach(() => createComponent());

    it('generates the example and notifies the form', () => {
      const spy = jasmine.createSpy('generateExample');
      service.generateExample.subscribe(spy);
      button('Generate Example').click();
      expect(service.bleedTestInput.getValue()).toEqual(makeInput());
      expect(spy).toHaveBeenCalledWith(true);
    });

    it('resets to empty inputs and notifies the form', () => {
      service.bleedTestInput.next(makeInput());
      const spy = jasmine.createSpy('resetData');
      service.resetData.subscribe(spy);
      button('Reset Data').click();
      expect(service.bleedTestInput.getValue().totalSystemVolume).toBe(0);
      expect(spy).toHaveBeenCalledWith(true);
    });
  });

  describe('small screen tabs', () => {
    it('sets the selected tab', () => {
      createComponent();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('destroy', () => {
    it('stops calculating after destroy', () => {
      createComponent();
      spyOn(service, 'calculate');
      fixture.destroy();
      service.bleedTestInput.next(makeInput());
      expect(service.calculate).not.toHaveBeenCalled();
    });
  });
});
