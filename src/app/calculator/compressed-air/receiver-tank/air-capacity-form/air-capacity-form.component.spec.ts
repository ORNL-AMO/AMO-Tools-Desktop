import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { AirCapacityFormComponent } from './air-capacity-form.component';
import { ReceiverTankService } from '../receiver-tank.service';
import { StandaloneService } from '../../../standalone.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { CalculateUsableCapacity } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const PLACEHOLDER = '— —';

function makeInputs(overrides: Partial<CalculateUsableCapacity> = {}): CalculateUsableCapacity {
  return {
    tankSize: 1000, airPressureIn: 110, airPressureOut: 100,
    leakRateInput: { dischargeTime: 120, atmosphericPressure: 14.7 },
    ...overrides
  };
}

describe('AirCapacityFormComponent', () => {
  let component: AirCapacityFormComponent;
  let fixture: ComponentFixture<AirCapacityFormComponent>;
  let service: ReceiverTankService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;

  function texts(selector: string): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>)
      .map(el => el.textContent.trim().replace(/\s+/g, ' '));
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS): void {
    fixture = TestBed.createComponent(AirCapacityFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['usableAirCapacity']);
    standaloneServiceSpy.usableAirCapacity.and.returnValue(250.456);

    await TestBed.configureTestingModule({
      declarations: [AirCapacityFormComponent],
      providers: [
        ReceiverTankService,
        ConvertUnitsService,
        { provide: StandaloneService, useValue: standaloneServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(ReceiverTankService);
    service.airCapacityInputs = makeInputs();
  });

  describe('initialization', () => {
    it('reads the service inputs and calculates air capacity', () => {
      createComponent();
      expect(component.inputs).toBe(service.airCapacityInputs);
      expect(standaloneServiceSpy.usableAirCapacity).toHaveBeenCalledWith(service.airCapacityInputs, IMPERIAL_SETTINGS);
      expect(component.airCapacity).toBe(250.456);
    });

    it('converts tank size from gal to ft3 for imperial units', () => {
      createComponent();
      expect(component.tankCubicFoot).toBeCloseTo(133.68, 2);
    });

    it('uses tank size directly for metric units', () => {
      createComponent(METRIC_SETTINGS);
      expect(component.tankCubicFoot).toBe(1000);
    });
  });

  describe('setForm observer', () => {
    it('reloads inputs and recalculates when the form is reset', () => {
      createComponent();
      const next = makeInputs({ tankSize: 500 });
      service.airCapacityInputs = next;
      standaloneServiceSpy.usableAirCapacity.and.returnValue(10);
      service.setForm.next(true);
      expect(component.inputs).toBe(next);
      expect(component.airCapacity).toBe(10);
    });
  });

  describe('user actions', () => {
    it('publishes the focused field', () => {
      createComponent();
      component.changeField('airPressureIn');
      expect(service.currentField.getValue()).toBe('airPressureIn');
    });
  });

  describe('template visibility', () => {
    it('shows imperial input units', () => {
      createComponent();
      expect(texts('.input-group-addon.units')).toEqual(['gal', 'psig', 'psig', 'psia']);
    });

    it('shows metric input units', () => {
      createComponent(METRIC_SETTINGS);
      expect(texts('.input-group-addon.units')).toEqual(['m3', 'kPag', 'kPag', 'kPaa']);
    });

    it('shows imperial results when tank volume and air capacity exist', () => {
      createComponent();
      expect(texts('.text-center.small > span')).toEqual(['133.68 ft3', '250.46 ft3']);
    });

    it('shows metric results when tank volume and air capacity exist', () => {
      createComponent(METRIC_SETTINGS);
      expect(texts('.text-center.small > span')).toEqual(['1,000 m3', '250.46 m3']);
    });

    it('shows placeholders when tank volume and air capacity are zero', () => {
      service.airCapacityInputs = makeInputs({ tankSize: 0 });
      standaloneServiceSpy.usableAirCapacity.and.returnValue(0);
      createComponent();
      expect(texts('.text-center.small > span')).toEqual([PLACEHOLDER, PLACEHOLDER]);
    });

    it('shows a placeholder only for the missing result', () => {
      standaloneServiceSpy.usableAirCapacity.and.returnValue(0);
      createComponent();
      expect(texts('.text-center.small > span')).toEqual(['133.68 ft3', PLACEHOLDER]);
    });
  });

  describe('destroy', () => {
    it('stores inputs on the service and stops reacting to form resets', () => {
      createComponent();
      const inputs = component.inputs;
      service.airCapacityInputs = makeInputs({ tankSize: 1 });
      standaloneServiceSpy.usableAirCapacity.calls.reset();
      fixture.destroy();
      expect(service.airCapacityInputs).toBe(inputs);
      service.setForm.next(true);
      expect(standaloneServiceSpy.usableAirCapacity).not.toHaveBeenCalled();
    });
  });
});
