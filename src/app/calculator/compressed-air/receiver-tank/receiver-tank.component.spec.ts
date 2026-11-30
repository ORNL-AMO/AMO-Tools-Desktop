import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { ReceiverTankComponent } from './receiver-tank.component';
import { ReceiverTankService } from './receiver-tank.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { Calculator } from '../../../shared/models/calculators';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const MOCK_ASSESSMENT = { id: 7 } as Assessment;

const METHOD_CHILDREN: Array<{ method: number, form: string, help: string }> = [
  { method: 0, form: 'app-general-method-form', help: 'app-general-method-help' },
  { method: 1, form: 'app-dedicated-storage-form', help: 'app-dedicated-storage-help' },
  { method: 2, form: 'app-metered-storage-form', help: 'app-metered-storage-help' },
  { method: 3, form: 'app-delay-method-form', help: 'app-delay-method-help' },
  { method: 4, form: 'app-compressor-cycle-form', help: 'app-compressor-cycle-help' },
];
const ALL_METHOD_ELEMENTS: string[] = METHOD_CHILDREN.flatMap(child => [child.form, child.help]);

describe('ReceiverTankComponent', () => {
  let component: ReceiverTankComponent;
  let fixture: ComponentFixture<ReceiverTankComponent>;
  let service: ReceiverTankService;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let calculatorDbServiceSpy: jasmine.SpyObj<CalculatorDbService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;
  let routerMock: { url: string };

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function texts(selector: string): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>)
      .map(el => el.textContent.trim());
  }

  function present(selectors: string[]): string[] {
    return selectors.filter(selector => query(selector) !== null);
  }

  function createComponent(inputs: { [key: string]: any } = { settings: MOCK_SETTINGS, calcType: 'size-calculations' }): void {
    fixture = TestBed.createComponent(ReceiverTankComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    spyOn(ReceiverTankComponent.prototype, 'resizeTabs');
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    calculatorDbServiceSpy = jasmine.createSpyObj('CalculatorDbService', ['getByAssessmentId', 'saveAssessmentCalculator']);
    calculatorDbServiceSpy.saveAssessmentCalculator.and.returnValue(Promise.resolve() as any);
    settingsDbServiceMock = { globalSettings: { ...MOCK_SETTINGS } as Settings };
    routerMock = { url: '/calculators/receiver-tank' };

    await TestBed.configureTestingModule({
      declarations: [ReceiverTankComponent],
      providers: [
        ReceiverTankService,
        ConvertUnitsService,
        { provide: CalculatorDbService, useValue: calculatorDbServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: Router, useValue: routerMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(ReceiverTankService);
  });

  describe('initialization', () => {
    it('sends the analytics event and clears the saving flag', () => {
      calculatorDbServiceSpy.isSaving = true;
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-receiver-tank');
      expect(calculatorDbServiceSpy.isSaving).toBe(false);
    });

    it('derives size-calculations from the route without a calcType', () => {
      createComponent({ settings: MOCK_SETTINGS });
      expect(component.calcType).toBe('size-calculations');
    });

    it('derives usable-air from the route without a calcType', () => {
      routerMock.url = '/calculators/usable-air';
      createComponent({ settings: MOCK_SETTINGS });
      expect(component.calcType).toBe('usable-air');
    });

    it('falls back to global settings', () => {
      createComponent({ calcType: 'size-calculations' });
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });

    it('tracks the current field', () => {
      createComponent();
      service.currentField.next('lengthOfDemand');
      expect(component.currentField).toBe('lengthOfDemand');
    });

    it('does not use the assessment calculator without an assessment', () => {
      createComponent();
      expect(calculatorDbServiceSpy.getByAssessmentId).not.toHaveBeenCalled();
      expect(service.inAssessmentCalculator).toBe(false);
    });
  });

  describe('assessment calculator', () => {
    it('creates and saves a new calculator when none exists', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ settings: MOCK_SETTINGS, calcType: 'size-calculations', assessment: MOCK_ASSESSMENT });
      expect(calculatorDbServiceSpy.getByAssessmentId).toHaveBeenCalledWith(7);
      expect(component.assessmentCalculator.assessmentId).toBe(7);
      expect(component.assessmentCalculator.receiverTankInput.dedicatedStorageInputs).toBe(service.dedicatedStorageInputs);
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(MOCK_ASSESSMENT, component.assessmentCalculator);
      expect(service.inAssessmentCalculator).toBe(true);
    });

    it('loads saved inputs into the service', () => {
      const dedicatedStorageInputs = service.getDedicatedStorageExamples();
      const compressorCycleInputs = service.getCompressorCycleExample();
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue({
        id: 3, assessmentId: 7, receiverTankInput: { dedicatedStorageInputs, compressorCycleInputs }
      } as Calculator);
      createComponent({ settings: MOCK_SETTINGS, calcType: 'size-calculations', assessment: MOCK_ASSESSMENT });
      expect(service.dedicatedStorageInputs).toBe(dedicatedStorageInputs);
      expect(service.compressorCycleInputs).toBe(compressorCycleInputs);
    });

    it('fills missing receiver tank inputs on an existing calculator', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue({ assessmentId: 7 } as Calculator);
      createComponent({ settings: MOCK_SETTINGS, calcType: 'size-calculations', assessment: MOCK_ASSESSMENT });
      expect(component.assessmentCalculator.receiverTankInput.generalMethodInputs).toBe(service.generalMethodInputs);
    });

    it('saves published inputs for a stored calculator', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue({ id: 3, assessmentId: 7, receiverTankInput: {} } as Calculator);
      createComponent({ settings: MOCK_SETTINGS, calcType: 'size-calculations', assessment: MOCK_ASSESSMENT });
      calculatorDbServiceSpy.saveAssessmentCalculator.calls.reset();
      const compressorCycleInputs = service.getCompressorCycleExample();
      service.inputs.next({ compressorCycleInputs });
      expect(component.assessmentCalculator.receiverTankInput.compressorCycleInputs).toBe(compressorCycleInputs);
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(MOCK_ASSESSMENT, component.assessmentCalculator);
    });
  });

  describe('template visibility', () => {
    it('shows the size-calculations header, method select, and help text', () => {
      createComponent();
      expect(texts('h3')).toEqual(['Receiver Tank Sizing']);
      expect(texts('.nav-link')).toEqual(['Receiver Tank Data', 'Details']);
      expect(query('select#method')).not.toBeNull();
      expect(texts('h5')).toEqual(['Receiver Tank Sizing Help']);
      expect(texts('small.text-muted')[0]).toContain('This calculator uses one of four methods');
      expect(query('app-air-capacity-form')).toBeNull();
      expect(query('app-air-capacity-help')).toBeNull();
    });

    it('lists every calculation method', () => {
      createComponent();
      expect(texts('select#method option')).toEqual([
        'General', 'Dedicated Storage', 'Metered Storage', 'Bridging Compressor Reaction Delay', 'Compressor Cycle'
      ]);
    });

    METHOD_CHILDREN.forEach(({ method, form, help }) => {
      it(`shows only the method ${method} form and help`, () => {
        service.receiverTankMethod = method;
        createComponent();
        expect(present(ALL_METHOD_ELEMENTS)).toEqual([form, help]);
      });
    });

    it('swaps the method form when the method changes', () => {
      createComponent();
      service.receiverTankMethod = 4;
      fixture.detectChanges();
      expect(present(ALL_METHOD_ELEMENTS)).toEqual(['app-compressor-cycle-form', 'app-compressor-cycle-help']);
    });

    it('shows the usable-air header, form, and help', () => {
      createComponent({ settings: MOCK_SETTINGS, calcType: 'usable-air' });
      expect(texts('h3')).toEqual(['Usable Air Capacity']);
      expect(texts('.nav-link')).toEqual(['Usable Air Data', 'Details']);
      expect(texts('h5')).toEqual(['Usable Air Capacity Help']);
      expect(texts('small.text-muted')[0]).toContain('This calculator computes the quantity of compressed air');
      expect(query('app-air-capacity-form')).not.toBeNull();
      expect(query('app-air-capacity-help')).not.toBeNull();
      expect(query('select#method')).toBeNull();
      expect(present(ALL_METHOD_ELEMENTS)).toEqual([]);
    });

    it('shows both action buttons for each calc type', () => {
      createComponent();
      expect(texts('button.btn-form')).toEqual(['Reset Data', 'Generate Example']);
      fixture.componentRef.setInput('calcType', 'usable-air');
      fixture.detectChanges();
      expect(texts('button.btn-form')).toEqual(['Reset Data', 'Generate Example']);
    });

    it('shows no calculator content for an unknown calc type', () => {
      createComponent({ settings: MOCK_SETTINGS, calcType: 'other' });
      expect(query('h3')).toBeNull();
      expect(query('h5')).toBeNull();
      expect(query('button.btn-form')).toBeNull();
      expect(query('app-air-capacity-form')).toBeNull();
      expect(present(ALL_METHOD_ELEMENTS)).toEqual([]);
    });
  });

  describe('user actions', () => {
    it('resets size-calculation defaults', () => {
      createComponent();
      spyOn(service, 'setDefaults');
      spyOn(service, 'setAirCapacityDefault');
      const setFormSpy = spyOn(service.setForm, 'next');
      component.btnResetData();
      expect(service.setDefaults).toHaveBeenCalled();
      expect(service.setAirCapacityDefault).not.toHaveBeenCalled();
      expect(setFormSpy).toHaveBeenCalledWith(true);
    });

    it('resets usable-air defaults', () => {
      createComponent({ settings: MOCK_SETTINGS, calcType: 'usable-air' });
      spyOn(service, 'setDefaults');
      spyOn(service, 'setAirCapacityDefault');
      component.btnResetData();
      expect(service.setAirCapacityDefault).toHaveBeenCalled();
      expect(service.setDefaults).not.toHaveBeenCalled();
    });

    it('generates size-calculation example data', () => {
      createComponent();
      spyOn(service, 'setExampleData');
      spyOn(service, 'setAirCapacityExample');
      const setFormSpy = spyOn(service.setForm, 'next');
      component.btnGenerateExample();
      expect(service.setExampleData).toHaveBeenCalledWith(MOCK_SETTINGS);
      expect(service.setAirCapacityExample).not.toHaveBeenCalled();
      expect(setFormSpy).toHaveBeenCalledWith(true);
    });

    it('generates usable-air example data', () => {
      createComponent({ settings: MOCK_SETTINGS, calcType: 'usable-air' });
      spyOn(service, 'setExampleData');
      spyOn(service, 'setAirCapacityExample');
      component.btnGenerateExample();
      expect(service.setAirCapacityExample).toHaveBeenCalledWith(MOCK_SETTINGS);
      expect(service.setExampleData).not.toHaveBeenCalled();
    });

    it('sets the small screen tab', () => {
      createComponent();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('destroy', () => {
    it('stops tracking the current field', () => {
      createComponent();
      fixture.destroy();
      service.currentField.next('loadTime');
      expect(component.currentField).not.toBe('loadTime');
    });

    it('stops saving published inputs for an assessment', () => {
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue({ id: 3, assessmentId: 7, receiverTankInput: {} } as Calculator);
      createComponent({ settings: MOCK_SETTINGS, calcType: 'size-calculations', assessment: MOCK_ASSESSMENT });
      calculatorDbServiceSpy.saveAssessmentCalculator.calls.reset();
      fixture.destroy();
      service.inputs.next({ compressorCycleInputs: service.getCompressorCycleExample() });
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).not.toHaveBeenCalled();
    });
  });
});
