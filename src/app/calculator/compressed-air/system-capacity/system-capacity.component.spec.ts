import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { SystemCapacityComponent } from './system-capacity.component';
import { SystemCapacityService } from './system-capacity.service';
import { StandaloneService } from '../../standalone.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { Calculator } from '../../../shared/models/calculators';
import { AirSystemCapacityInput, AirSystemCapacityOutput } from '../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const MOCK_ASSESSMENT = { id: 7 } as Assessment;

function makeInput(receiver: number = 400): AirSystemCapacityInput {
  return {
    receiverCapacities: [receiver],
    leakRateInput: { airPressureIn: 100, airPressureOut: 50, dischargeTime: 1, atmosphericPressure: 14.7 },
    customPipes: [],
    allPipes: [{ pipeSize: 'oneHalf', customPipeSize: 0, pipeLength: 100 }]
  } as AirSystemCapacityInput;
}

function makeOutput(total: number): AirSystemCapacityOutput {
  return {
    totalPipeVolume: 1,
    totalReceiverVolume: 2,
    totalCapacityOfCompressedAirSystem: total,
    receiverCapacities: []
  } as AirSystemCapacityOutput;
}

const HELP_SECTIONS: Array<{ field: string, heading: string }> = [
  { field: 'pipeLength', heading: 'Pipe Length' },
  { field: 'pipeSize', heading: 'Pipe Size' },
  { field: 'receiverTanks', heading: 'Receiver Tanks' },
  { field: 'airPressureIn', heading: 'Normal Operating Pressure' },
  { field: 'airPressureOut', heading: 'Test Pressure' },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure' },
  { field: 'dischargeTime', heading: 'Time (in minutes)' },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('SystemCapacityComponent', () => {
  let component: SystemCapacityComponent;
  let fixture: ComponentFixture<SystemCapacityComponent>;
  let systemCapacityServiceSpy: jasmine.SpyObj<SystemCapacityService>;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;
  let calculatorDbServiceSpy: jasmine.SpyObj<CalculatorDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  // The last .my-2 block is the always-visible docs link; field sections precede it.
  function getFieldSections(): Array<HTMLElement> {
    return (Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2')) as Array<HTMLElement>).slice(0, -1);
  }

  function getFieldHeadings(): Array<string> {
    return getFieldSections().map(section => {
      const heading = section.querySelector('h6').cloneNode(true) as HTMLElement;
      heading.querySelectorAll('small').forEach(small => small.remove());
      return normalize(heading.textContent);
    });
  }

  function getPipeSizeUnits(): Array<string> {
    return Array.from(getFieldSections()[0].querySelectorAll('small span')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function createComponent(inputs: { [key: string]: any } = { settings: IMPERIAL_SETTINGS }): void {
    fixture = TestBed.createComponent(SystemCapacityComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  function showHelp(field: string): void {
    component.changeField(field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    systemCapacityServiceSpy = jasmine.createSpyObj('SystemCapacityService',
      ['getDefaultEmptyOutput', 'getSystemCapacityDefaults', 'getSystemCapacityExample', 'convertAirSystemCapacityExample']);
    systemCapacityServiceSpy.inputs = makeInput(400);
    systemCapacityServiceSpy.getDefaultEmptyOutput.and.returnValue(makeOutput(0));
    systemCapacityServiceSpy.getSystemCapacityDefaults.and.returnValue(makeInput(0));
    systemCapacityServiceSpy.getSystemCapacityExample.and.returnValue(makeInput(1000));
    systemCapacityServiceSpy.convertAirSystemCapacityExample.and.returnValue(makeInput(2000));
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['airSystemCapacity']);
    standaloneServiceSpy.airSystemCapacity.and.returnValue(makeOutput(50));
    calculatorDbServiceSpy = jasmine.createSpyObj('CalculatorDbService', ['getByAssessmentId', 'saveAssessmentCalculator']);
    calculatorDbServiceSpy.isSaving = true;
    calculatorDbServiceSpy.saveAssessmentCalculator.and.returnValue(Promise.resolve());
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbServiceMock = { globalSettings: { unitsOfMeasure: 'Metric' } as Settings };

    await TestBed.configureTestingModule({
      declarations: [SystemCapacityComponent],
      providers: [
        { provide: SystemCapacityService, useValue: systemCapacityServiceSpy },
        { provide: StandaloneService, useValue: standaloneServiceSpy },
        { provide: CalculatorDbService, useValue: calculatorDbServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event and clears the saving flag', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-system-capacity');
      expect(calculatorDbServiceSpy.isSaving).toBeFalse();
    });

    it('loads the saved inputs and calculates them', () => {
      createComponent();
      expect(component.inputs).toEqual(makeInput(400));
      expect(standaloneServiceSpy.airSystemCapacity).toHaveBeenCalledWith(makeInput(400), IMPERIAL_SETTINGS);
      expect(component.outputs).toEqual(makeOutput(50));
    });

    it('falls back to global settings when no settings input is given', () => {
      createComponent({});
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });

    it('does not look up an assessment calculator without an assessment', () => {
      createComponent();
      expect(calculatorDbServiceSpy.getByAssessmentId).not.toHaveBeenCalled();
    });
  });

  describe('assessment calculator', () => {
    it('loads and calculates the assessment calculator inputs when present', () => {
      const calculator: Calculator = { assessmentId: 7, airSystemCapacityInputs: makeInput(900) };
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(calculator);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: MOCK_ASSESSMENT });
      expect(calculatorDbServiceSpy.getByAssessmentId).toHaveBeenCalledWith(7);
      expect(component.inputs).toEqual(makeInput(900));
      expect(standaloneServiceSpy.airSystemCapacity).toHaveBeenCalledWith(makeInput(900), IMPERIAL_SETTINGS);
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(MOCK_ASSESSMENT, calculator);
    });

    it('stores the current inputs on an assessment calculator without inputs', () => {
      const calculator: Calculator = { assessmentId: 7 };
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(calculator);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: MOCK_ASSESSMENT });
      expect(calculator.airSystemCapacityInputs).toEqual(makeInput(400));
    });

    it('creates and saves a new assessment calculator when none exists', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ settings: IMPERIAL_SETTINGS, assessment: MOCK_ASSESSMENT });
      expect(component.assessmentCalculator).toEqual({ assessmentId: 7, airSystemCapacityInputs: makeInput(400) });
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(MOCK_ASSESSMENT, component.assessmentCalculator);
    });
  });

  describe('calculation', () => {
    it('saves the inputs to the service when not in a modal or assessment', async () => {
      createComponent();
      component.inputs = makeInput(10);
      standaloneServiceSpy.airSystemCapacity.and.returnValue(makeOutput(75));
      await component.calculate();
      expect(component.outputs).toEqual(makeOutput(75));
      expect(systemCapacityServiceSpy.inputs).toEqual(makeInput(10));
    });

    it('emits the total capacity when in a modal', async () => {
      createComponent({ settings: IMPERIAL_SETTINGS, inModal: true });
      const totalSpy = jasmine.createSpy('emitTotalCapacity');
      component.emitTotalCapacity.subscribe(totalSpy);
      standaloneServiceSpy.airSystemCapacity.and.returnValue(makeOutput(80));
      await component.calculate();
      expect(totalSpy).toHaveBeenCalledOnceWith(80);
    });
  });

  describe('user actions', () => {
    it('resets to the default data and recalculates', () => {
      createComponent();
      component.btnResetData();
      expect(component.inputs).toEqual(makeInput(0));
      expect(standaloneServiceSpy.airSystemCapacity).toHaveBeenCalledWith(makeInput(0), IMPERIAL_SETTINGS);
    });

    it('generates the converted example and recalculates', () => {
      createComponent();
      component.btnGenerateExample();
      expect(systemCapacityServiceSpy.convertAirSystemCapacityExample).toHaveBeenCalledOnceWith(makeInput(1000), IMPERIAL_SETTINGS);
      expect(component.inputs).toEqual(makeInput(2000));
      expect(standaloneServiceSpy.airSystemCapacity).toHaveBeenCalledWith(makeInput(2000), IMPERIAL_SETTINGS);
    });

    it('sets the small screen tab', () => {
      createComponent();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('help visibility', () => {
    it('shows no field help by default', () => {
      createComponent();
      expect(getFieldHeadings()).toEqual([]);
    });

    HELP_SECTIONS.forEach(section => {
      it(`shows only the ${section.field} help when that field is focused`, () => {
        createComponent();
        showHelp(section.field);
        expect(getFieldHeadings()).toEqual([section.heading]);
      });
    });

    it('shows the help image for the test pressure and time fields', () => {
      createComponent();
      showHelp('airPressureOut');
      expect(fixture.nativeElement.querySelector('.bleed-test-help')).not.toBeNull();
      showHelp('dischargeTime');
      expect(fixture.nativeElement.querySelector('.bleed-test-help')).not.toBeNull();
      showHelp('pipeLength');
      expect(fixture.nativeElement.querySelector('.bleed-test-help')).toBeNull();
    });

    it('shows the non-metric pipe size threshold', () => {
      createComponent({ settings: IMPERIAL_SETTINGS });
      showHelp('pipeSize');
      expect(getPipeSizeUnits()).toEqual(['2"']);
    });

    it('shows the metric pipe size threshold', () => {
      createComponent({ settings: METRIC_SETTINGS });
      showHelp('pipeSize');
      expect(getPipeSizeUnits()).toEqual(['50mm']);
    });

    it('always shows the docs link', () => {
      createComponent();
      expect(fixture.nativeElement.querySelector('.help-info a.click-link')).not.toBeNull();
    });
  });

  describe('destroy', () => {
    it('saves the current inputs back to the service', () => {
      createComponent({ settings: IMPERIAL_SETTINGS, inModal: true });
      component.inputs = makeInput(5);
      fixture.destroy();
      expect(systemCapacityServiceSpy.inputs).toEqual(makeInput(5));
    });
  });
});
