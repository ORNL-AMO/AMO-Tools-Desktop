import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CompressorCycleFormComponent } from './compressor-cycle-form.component';
import { ReceiverTankService } from '../receiver-tank.service';
import { StandaloneService } from '../../../standalone.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { ReceiverTankCompressorCycle, ReceiverTankCompressorCycleOutput } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const PLACEHOLDER = '— —';

function makeInputs(overrides: Partial<ReceiverTankCompressorCycle> = {}): ReceiverTankCompressorCycle {
  return {
    method: 2, atmosphericPressure: 14.5, loadTime: 34, unloadTime: 27, compressorCapacity: 430,
    fullLoadPressure: 100, unloadPressure: 110,
    ...overrides
  };
}

function makeOutput(overrides: Partial<ReceiverTankCompressorCycleOutput> = {}): ReceiverTankCompressorCycleOutput {
  return { pressureChange: 10.123, capacity: 430.456, areaStorageVolume: 1500.789, liquidStorageVolume: 11226.111, ...overrides };
}

describe('CompressorCycleFormComponent', () => {
  let component: CompressorCycleFormComponent;
  let fixture: ComponentFixture<CompressorCycleFormComponent>;
  let service: ReceiverTankService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;

  function texts(selector: string): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>)
      .map(el => el.textContent.trim().replace(/\s+/g, ' '));
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS): void {
    fixture = TestBed.createComponent(CompressorCycleFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['calculateReceiverTankCompressorCycleSize']);
    standaloneServiceSpy.calculateReceiverTankCompressorCycleSize.and.returnValue(makeOutput());

    await TestBed.configureTestingModule({
      declarations: [CompressorCycleFormComponent],
      providers: [
        ReceiverTankService,
        ConvertUnitsService,
        { provide: StandaloneService, useValue: standaloneServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(ReceiverTankService);
    service.compressorCycleInputs = makeInputs();
  });

  describe('initialization', () => {
    it('reads the service inputs and calculates the output', () => {
      createComponent();
      expect(component.inputs).toBe(service.compressorCycleInputs);
      expect(standaloneServiceSpy.calculateReceiverTankCompressorCycleSize).toHaveBeenCalledWith(service.compressorCycleInputs, IMPERIAL_SETTINGS);
      expect(component.output).toEqual(makeOutput());
    });
  });

  describe('setForm observer', () => {
    it('reloads inputs and recalculates when the form is reset', () => {
      createComponent();
      const next = makeInputs({ loadTime: 1 });
      service.compressorCycleInputs = next;
      standaloneServiceSpy.calculateReceiverTankCompressorCycleSize.and.returnValue(makeOutput({ capacity: 1 }));
      service.setForm.next(true);
      expect(component.inputs).toBe(next);
      expect(component.output.capacity).toBe(1);
    });
  });

  describe('calculation triggers', () => {
    it('does not publish inputs outside an assessment calculator', () => {
      createComponent();
      expect(service.inputs).toBeUndefined();
    });

    it('publishes inputs inside an assessment calculator', () => {
      service.setAssessmentCalculatorSubject();
      createComponent();
      expect(service.inputs.getValue()).toEqual({ compressorCycleInputs: component.inputs });
    });

    it('renders updated output after recalculating', () => {
      createComponent();
      standaloneServiceSpy.calculateReceiverTankCompressorCycleSize.and.returnValue(makeOutput({ pressureChange: 20 }));
      component.save();
      fixture.detectChanges();
      expect(texts('.text-center.small > span')[0]).toBe('20 psig');
    });
  });

  describe('user actions', () => {
    it('publishes the focused field', () => {
      createComponent();
      component.changeField('loadTime');
      expect(service.currentField.getValue()).toBe('loadTime');
    });
  });

  describe('template visibility', () => {
    it('shows imperial units and results', () => {
      createComponent();
      expect(texts('.input-group-addon.units')).toEqual(['sec.', 'sec.', 'acfm', 'psig', 'psig', 'psia']);
      expect(texts('.text-center.small > span')).toEqual(['10.12 psig', '430.46 acfm', '1,500.79 ft3', '11,226.11 gal']);
    });

    it('shows metric units and results', () => {
      createComponent(METRIC_SETTINGS);
      expect(texts('.input-group-addon.units')).toEqual(['sec.', 'sec.', 'm3/min', 'kPag', 'kPag', 'kPaa']);
      expect(texts('.text-center.small > span')).toEqual(['10.12 kPag', '430.46 m3/min', '1,500.79 m3', '11,226.11 L']);
    });

    it('shows placeholders without an output', () => {
      standaloneServiceSpy.calculateReceiverTankCompressorCycleSize.and.returnValue(undefined);
      createComponent();
      expect(texts('.text-center.small > span')).toEqual([PLACEHOLDER, PLACEHOLDER, PLACEHOLDER, PLACEHOLDER]);
    });
  });

  describe('destroy', () => {
    it('stores inputs on the service and stops reacting to form resets', () => {
      createComponent();
      const inputs = component.inputs;
      service.compressorCycleInputs = makeInputs({ loadTime: 9 });
      standaloneServiceSpy.calculateReceiverTankCompressorCycleSize.calls.reset();
      fixture.destroy();
      expect(service.compressorCycleInputs).toBe(inputs);
      service.setForm.next(true);
      expect(standaloneServiceSpy.calculateReceiverTankCompressorCycleSize).not.toHaveBeenCalled();
    });
  });
});
