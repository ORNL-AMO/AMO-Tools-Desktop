import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { MeteredStorageFormComponent } from './metered-storage-form.component';
import { ReceiverTankService } from '../receiver-tank.service';
import { StandaloneService } from '../../../standalone.service';
import { Settings } from '../../../../shared/models/settings';
import { ReceiverTankMeteredResults, ReceiverTankMeteredStorage } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInputs(overrides: Partial<ReceiverTankMeteredStorage> = {}): ReceiverTankMeteredStorage {
  return {
    method: 4,
    lengthOfDemand: 0.5,
    airFlowRequirement: 900,
    atmosphericPressure: 14.7,
    initialTankPressure: 110,
    finalTankPressure: 100,
    meteredControl: 45,
    ...overrides
  } as ReceiverTankMeteredStorage;
}

function makeResults(overrides: Partial<ReceiverTankMeteredResults> = {}): ReceiverTankMeteredResults {
  return { volume: 1234.567, refillTime: 98.76, ...overrides };
}

function makeReceiverTankService(inputs: ReceiverTankMeteredStorage): ReceiverTankService {
  return {
    setForm: new BehaviorSubject<boolean>(true),
    currentField: new BehaviorSubject<string>('default'),
    inputs: new BehaviorSubject<any>({}),
    inAssessmentCalculator: false,
    meteredStorageInputs: inputs
  } as Partial<ReceiverTankService> as ReceiverTankService;
}

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'lengthOfDemand', imperial: 'min', metric: 'min' },
  { field: 'airFlowRequirement', imperial: 'scfm', metric: 'Nm3/min' },
  { field: 'meteredControl', imperial: 'scfm', metric: 'Nm3/min' },
  { field: 'atmosphericPressure', imperial: 'psia', metric: 'kPaa' },
  { field: 'initialTankPressure', imperial: 'psig', metric: 'kPag' },
  { field: 'finalTankPressure', imperial: 'psig', metric: 'kPag' },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('MeteredStorageFormComponent', () => {
  let component: MeteredStorageFormComponent;
  let fixture: ComponentFixture<MeteredStorageFormComponent>;
  let receiverTankService: ReceiverTankService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;
  let inputs: ReceiverTankMeteredStorage;

  function getUnitAddons(field: string): Array<string> {
    const input = fixture.nativeElement.querySelector(`input#${field}`) as HTMLElement;
    return Array.from(input.parentElement.querySelectorAll('.input-group-addon')).map((el: HTMLElement) => normalize(el.textContent));
  }

  // Result section: [0] Refill Time, [1] Receiver Volume.
  function getResultTexts(): Array<string> {
    const sections = fixture.nativeElement.querySelectorAll('.form-section');
    return Array.from(sections[sections.length - 1].querySelectorAll('.text-center')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function createComponent(settings: Settings): void {
    fixture = TestBed.createComponent(MeteredStorageFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    inputs = makeInputs();
    receiverTankService = makeReceiverTankService(inputs);
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['receiverTankSizeMeteredStorage']);
    standaloneServiceSpy.receiverTankSizeMeteredStorage.and.returnValue(makeResults());

    await TestBed.configureTestingModule({
      declarations: [MeteredStorageFormComponent],
      providers: [
        { provide: ReceiverTankService, useValue: receiverTankService },
        { provide: StandaloneService, useValue: standaloneServiceSpy }
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('takes the metered storage inputs from the service', () => {
      expect(component.inputs).toBe(inputs);
    });

    it('calculates the results with the inputs and settings', () => {
      expect(standaloneServiceSpy.receiverTankSizeMeteredStorage).toHaveBeenCalledOnceWith(inputs, IMPERIAL_SETTINGS);
      expect(component.results).toEqual(makeResults());
    });
  });

  describe('setForm observer', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('reloads the inputs from the service and recalculates when setForm emits', () => {
      const newInputs = makeInputs({ meteredControl: 60 });
      receiverTankService.meteredStorageInputs = newInputs;
      standaloneServiceSpy.receiverTankSizeMeteredStorage.calls.reset();
      standaloneServiceSpy.receiverTankSizeMeteredStorage.and.returnValue(makeResults({ volume: 5 }));

      receiverTankService.setForm.next(true);

      expect(component.inputs).toBe(newInputs);
      expect(standaloneServiceSpy.receiverTankSizeMeteredStorage).toHaveBeenCalledOnceWith(newInputs, IMPERIAL_SETTINGS);
      expect(component.results.volume).toBe(5);
    });
  });

  describe('calculation trigger', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('recalculates and renders the updated results when an input changes', () => {
      standaloneServiceSpy.receiverTankSizeMeteredStorage.calls.reset();
      standaloneServiceSpy.receiverTankSizeMeteredStorage.and.returnValue(makeResults({ volume: 42.123, refillTime: 7.25 }));

      fixture.nativeElement.querySelector('input#meteredControl').dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(standaloneServiceSpy.receiverTankSizeMeteredStorage).toHaveBeenCalledOnceWith(inputs, IMPERIAL_SETTINGS);
      expect(getResultTexts()).toEqual(['7.3 seconds', '42.12 gal']);
    });

    it('does not push inputs to the assessment calculator when outside an assessment', () => {
      const nextSpy = spyOn(receiverTankService.inputs, 'next');
      component.getTotalReceiverVolume();
      expect(nextSpy).not.toHaveBeenCalled();
    });

    it('pushes inputs to the assessment calculator when inside an assessment', () => {
      receiverTankService.inAssessmentCalculator = true;
      const nextSpy = spyOn(receiverTankService.inputs, 'next');
      component.getTotalReceiverVolume();
      expect(nextSpy).toHaveBeenCalledOnceWith({ meteredStorageInputs: inputs });
    });
  });

  describe('changeField', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('sets the current help field on the service', () => {
      component.changeField('meteredControl');
      expect(receiverTankService.currentField.getValue()).toBe('meteredControl');
    });
  });

  describe('template visibility', () => {
    UNIT_CASES.forEach(unitCase => {
      it(`shows only the imperial unit for ${unitCase.field} when not metric`, () => {
        createComponent(IMPERIAL_SETTINGS);
        expect(getUnitAddons(unitCase.field)).toEqual([unitCase.imperial]);
      });

      it(`shows only the metric unit for ${unitCase.field} when metric`, () => {
        createComponent(METRIC_SETTINGS);
        expect(getUnitAddons(unitCase.field)).toEqual([unitCase.metric]);
      });
    });

    it('shows refill time in seconds and volume in gallons when not metric', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(getResultTexts()).toEqual(['98.8 seconds', '1,234.57 gal']);
    });

    it('shows refill time in seconds and volume in cubic meters when metric', () => {
      createComponent(METRIC_SETTINGS);
      expect(getResultTexts()).toEqual(['98.8 seconds', '1,234.57 m3']);
    });

    [0, undefined].forEach(empty => {
      it(`shows dashes for refill time only when it is ${empty}`, () => {
        standaloneServiceSpy.receiverTankSizeMeteredStorage.and.returnValue(makeResults({ refillTime: empty }));
        createComponent(IMPERIAL_SETTINGS);
        expect(getResultTexts()).toEqual(['— —', '1,234.57 gal']);
      });

      it(`shows dashes and no unit for volume only when it is ${empty}`, () => {
        standaloneServiceSpy.receiverTankSizeMeteredStorage.and.returnValue(makeResults({ volume: empty }));
        createComponent(METRIC_SETTINGS);
        expect(getResultTexts()).toEqual(['98.8 seconds', '— —']);
      });
    });
  });

  describe('destroy', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('stops recalculating on setForm after destroy', () => {
      fixture.destroy();
      standaloneServiceSpy.receiverTankSizeMeteredStorage.calls.reset();
      receiverTankService.setForm.next(true);
      expect(standaloneServiceSpy.receiverTankSizeMeteredStorage).not.toHaveBeenCalled();
    });

    it('writes the current inputs back to the service', () => {
      const editedInputs = makeInputs({ lengthOfDemand: 3 });
      component.inputs = editedInputs;
      fixture.destroy();
      expect(receiverTankService.meteredStorageInputs).toBe(editedInputs);
    });
  });
});
