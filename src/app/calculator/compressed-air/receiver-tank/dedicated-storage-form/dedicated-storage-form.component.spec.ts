import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { DedicatedStorageFormComponent } from './dedicated-storage-form.component';
import { ReceiverTankService } from '../receiver-tank.service';
import { StandaloneService } from '../../../standalone.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { ReceiverTankDedicatedStorage } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const PLACEHOLDER = '— —';

function makeInputs(overrides: Partial<ReceiverTankDedicatedStorage> = {}): ReceiverTankDedicatedStorage {
  return {
    method: 1, atmosphericPressure: 14.7, lengthOfDemand: 0.5, airFlowRequirement: 100,
    initialTankPressure: 110, finalTankPressure: 100,
    ...overrides
  } as ReceiverTankDedicatedStorage;
}

describe('DedicatedStorageFormComponent', () => {
  let component: DedicatedStorageFormComponent;
  let fixture: ComponentFixture<DedicatedStorageFormComponent>;
  let service: ReceiverTankService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;

  function texts(selector: string): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>)
      .map(el => el.textContent.trim().replace(/\s+/g, ' '));
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS): void {
    fixture = TestBed.createComponent(DedicatedStorageFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['receiverTankSizeDedicatedStorage']);
    standaloneServiceSpy.receiverTankSizeDedicatedStorage.and.returnValue(1234.567);

    await TestBed.configureTestingModule({
      declarations: [DedicatedStorageFormComponent],
      providers: [
        ReceiverTankService,
        ConvertUnitsService,
        { provide: StandaloneService, useValue: standaloneServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(ReceiverTankService);
    service.dedicatedStorageInputs = makeInputs();
  });

  describe('initialization', () => {
    it('reads the service inputs and calculates receiver volume', () => {
      createComponent();
      expect(component.inputs).toBe(service.dedicatedStorageInputs);
      expect(standaloneServiceSpy.receiverTankSizeDedicatedStorage).toHaveBeenCalledWith(service.dedicatedStorageInputs, IMPERIAL_SETTINGS);
      expect(component.receiverVolume).toBe(1234.567);
    });
  });

  describe('setForm observer', () => {
    it('reloads inputs and recalculates when the form is reset', () => {
      createComponent();
      const next = makeInputs({ lengthOfDemand: 3 });
      service.dedicatedStorageInputs = next;
      standaloneServiceSpy.receiverTankSizeDedicatedStorage.and.returnValue(5);
      service.setForm.next(true);
      expect(component.inputs).toBe(next);
      expect(component.receiverVolume).toBe(5);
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
      expect(service.inputs.getValue()).toEqual({ dedicatedStorageInputs: component.inputs });
    });
  });

  describe('user actions', () => {
    it('publishes the focused field', () => {
      createComponent();
      component.changeField('lengthOfDemand');
      expect(service.currentField.getValue()).toBe('lengthOfDemand');
    });
  });

  describe('template visibility', () => {
    it('shows imperial units', () => {
      createComponent();
      expect(texts('.input-group-addon.units')).toEqual(['min', 'scfm', 'psia', 'psig', 'psig']);
      expect(texts('.text-center.small > span')).toEqual(['1,234.57 gal']);
    });

    it('shows metric units', () => {
      createComponent(METRIC_SETTINGS);
      expect(texts('.input-group-addon.units')).toEqual(['min', 'Nm3/min', 'kPaa', 'kPag', 'kPag']);
      expect(texts('.text-center.small > span')).toEqual(['1,234.57 m3']);
    });

    it('shows a placeholder without a receiver volume', () => {
      standaloneServiceSpy.receiverTankSizeDedicatedStorage.and.returnValue(0);
      createComponent();
      expect(texts('.text-center.small > span')).toEqual([PLACEHOLDER]);
    });
  });

  describe('destroy', () => {
    it('stores inputs on the service and stops reacting to form resets', () => {
      createComponent();
      const inputs = component.inputs;
      service.dedicatedStorageInputs = makeInputs({ lengthOfDemand: 9 });
      standaloneServiceSpy.receiverTankSizeDedicatedStorage.calls.reset();
      fixture.destroy();
      expect(service.dedicatedStorageInputs).toBe(inputs);
      service.setForm.next(true);
      expect(standaloneServiceSpy.receiverTankSizeDedicatedStorage).not.toHaveBeenCalled();
    });
  });
});
