import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { UntypedFormBuilder } from '@angular/forms';
import { PipeSizingComponent } from './pipe-sizing.component';
import { PipeSizingService } from './pipe-sizing.service';
import { StandaloneService } from '../../standalone.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { PipeSizingInput, PipeSizingOutput } from '../../../shared/models/standalone';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { Calculator } from '../../../shared/models/calculators';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const MOCK_OUTPUTS: PipeSizingOutput = { crossSectionalArea: 12, pipeDiameter: 4 };
const MOCK_ASSESSMENT = { id: 7 } as Assessment;

function makeInputs(overrides: Partial<PipeSizingInput> = {}): PipeSizingInput {
  return { airFlow: 500, airlinePressure: 80, designVelocity: 20, atmosphericPressure: 14.7, ...overrides };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const SECTIONS: Array<{ field: string, heading: string, hasAlert: boolean }> = [
  { field: 'airFlow', heading: 'Air Flow', hasAlert: false },
  { field: 'airlinePressure', heading: 'Airline Pressure', hasAlert: false },
  { field: 'designVelocity', heading: 'Design Velocity', hasAlert: true },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure', hasAlert: false },
];

describe('PipeSizingComponent', () => {
  let component: PipeSizingComponent;
  let fixture: ComponentFixture<PipeSizingComponent>;
  let service: PipeSizingService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let calculatorDbServiceSpy: jasmine.SpyObj<CalculatorDbService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function fieldSections(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'))
      .filter((section: HTMLElement) => section.querySelector('h6 > br')) as Array<HTMLElement>;
  }

  function createComponent(inputs: { [key: string]: any } = { settings: IMPERIAL_SETTINGS }): void {
    fixture = TestBed.createComponent(PipeSizingComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['pipeSizing']);
    standaloneServiceSpy.pipeSizing.and.returnValue(MOCK_OUTPUTS);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    calculatorDbServiceSpy = jasmine.createSpyObj('CalculatorDbService', ['getByAssessmentId', 'saveAssessmentCalculator']);
    calculatorDbServiceSpy.saveAssessmentCalculator.and.returnValue(Promise.resolve() as any);
    settingsDbServiceMock = { globalSettings: { ...METRIC_SETTINGS } as Settings };

    await TestBed.configureTestingModule({
      declarations: [PipeSizingComponent],
      providers: [
        PipeSizingService,
        UntypedFormBuilder,
        ConvertUnitsService,
        { provide: StandaloneService, useValue: standaloneServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
        { provide: CalculatorDbService, useValue: calculatorDbServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(PipeSizingService);
  });

  describe('initialization', () => {
    it('sends analytics and calculates the service inputs without an assessment', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-pipe-sizing');
      expect(component.inputs).toBe(service.inputs);
      expect(standaloneServiceSpy.pipeSizing).toHaveBeenCalledWith(service.inputs, IMPERIAL_SETTINGS);
      expect(component.outputs).toBe(MOCK_OUTPUTS);
    });

    it('falls back to global settings', () => {
      createComponent({});
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });

    it('uses saved assessment calculator inputs', () => {
      const saved = makeInputs({ airFlow: 42 });
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue({ assessmentId: 7, pipeSizingInputs: saved } as Calculator);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: MOCK_ASSESSMENT });
      expect(calculatorDbServiceSpy.getByAssessmentId).toHaveBeenCalledWith(7);
      expect(component.inputs).toBe(saved);
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalled();
    });

    it('creates a new assessment calculator when none exists', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: MOCK_ASSESSMENT });
      expect(component.assessmentCalculator).toEqual({ assessmentId: 7, pipeSizingInputs: service.inputs });
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(MOCK_ASSESSMENT, component.assessmentCalculator);
    });
  });

  describe('calculation', () => {
    it('recalculates and stores new inputs', () => {
      createComponent();
      const updatedOutputs = { crossSectionalArea: 1, pipeDiameter: 2 };
      standaloneServiceSpy.pipeSizing.and.returnValue(updatedOutputs);
      component.inputs = makeInputs();
      component.calculatePipeSize(component.inputs);
      expect(component.outputs).toBe(updatedOutputs);
      expect(service.inputs).toBe(component.inputs);
    });

    it('resets to default data', () => {
      createComponent();
      component.btnResetData();
      expect(component.inputs).toEqual(service.getDefaultData());
      expect(service.inputs).toBe(component.inputs);
    });

    it('generates example data', () => {
      createComponent();
      component.btnGenerateExample();
      expect(component.inputs).toEqual(service.getExampleData());
      expect(standaloneServiceSpy.pipeSizing).toHaveBeenCalledWith(component.inputs, IMPERIAL_SETTINGS);
    });
  });

  describe('help field sections', () => {
    it('renders no field section without a current field', () => {
      createComponent();
      expect(fieldSections().length).toBe(0);
    });

    SECTIONS.forEach(s => {
      it(`renders only the ${s.heading} section for ${s.field}`, () => {
        createComponent();
        component.setField(s.field);
        fixture.detectChanges();
        const sections = fieldSections();
        expect(sections.length).toBe(1);
        expect(normalize(sections[0].querySelector('h6').childNodes[0].textContent)).toBe(s.heading);
        expect(sections[0].querySelector('.alert') !== null).toBe(s.hasAlert);
      });
    });
  });

  describe('velocity heuristics', () => {
    it('shows imperial velocities', () => {
      createComponent();
      expect(normalize(fixture.nativeElement.textContent)).toContain('20 ft/s in the compressed air room');
      expect(normalize(fixture.nativeElement.textContent)).not.toContain('6 m/s');
    });

    it('shows metric velocities', () => {
      createComponent({ settings: METRIC_SETTINGS });
      expect(normalize(fixture.nativeElement.textContent)).toContain('6 m/s in the compressed air room');
      expect(normalize(fixture.nativeElement.textContent)).not.toContain('20 ft/s');
    });
  });

  describe('destroy', () => {
    it('resets service inputs on destroy when tied to an assessment', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue({ assessmentId: 7, pipeSizingInputs: makeInputs() } as Calculator);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: MOCK_ASSESSMENT });
      service.inputs = makeInputs({ airFlow: 99 });
      fixture.destroy();
      expect(service.inputs).toEqual(service.getDefaultData());
    });

    it('keeps service inputs on destroy without an assessment', () => {
      createComponent();
      service.inputs = makeInputs({ airFlow: 99 });
      fixture.destroy();
      expect(service.inputs.airFlow).toBe(99);
    });
  });
});
