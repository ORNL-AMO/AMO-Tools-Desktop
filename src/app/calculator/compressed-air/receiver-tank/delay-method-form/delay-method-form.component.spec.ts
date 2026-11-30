import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { DelayMethodFormComponent } from './delay-method-form.component';
import { ReceiverTankService } from '../receiver-tank.service';
import { StandaloneService } from '../../../standalone.service';
import { Settings } from '../../../../shared/models/settings';
import { ReceiverTankBridgingCompressor } from '../../../../shared/models/standalone';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInputs(overrides: Partial<ReceiverTankBridgingCompressor> = {}): ReceiverTankBridgingCompressor {
  return {
    method: 3,
    distanceToCompressorRoom: 1000,
    speedOfAir: 250,
    airDemand: 600,
    allowablePressureDrop: 2,
    atmosphericPressure: 14.7,
    ...overrides
  } as ReceiverTankBridgingCompressor;
}

function makeReceiverTankService(inputs: ReceiverTankBridgingCompressor): ReceiverTankService {
  return {
    setForm: new BehaviorSubject<boolean>(true),
    currentField: new BehaviorSubject<string>('default'),
    inputs: new BehaviorSubject<any>({}),
    inAssessmentCalculator: false,
    bridgeCompressorInputs: inputs
  } as Partial<ReceiverTankService> as ReceiverTankService;
}

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'distanceToCompressorRoom', imperial: 'ft', metric: 'm' },
  { field: 'speedOfAir', imperial: 'ft/s', metric: 'm/s' },
  { field: 'airDemand', imperial: 'scfm', metric: 'Nm3/min' },
  { field: 'allowablePressureDrop', imperial: 'psig', metric: 'kPag' },
  { field: 'atmosphericPressure', imperial: 'psia', metric: 'kPaa' },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('DelayMethodFormComponent', () => {
  let component: DelayMethodFormComponent;
  let fixture: ComponentFixture<DelayMethodFormComponent>;
  let receiverTankService: ReceiverTankService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;
  let inputs: ReceiverTankBridgingCompressor;

  function getUnitAddons(field: string): Array<string> {
    const input = fixture.nativeElement.querySelector(`input#${field}`) as HTMLElement;
    return Array.from(input.parentElement.querySelectorAll('.input-group-addon')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function getResultText(): string {
    const sections = fixture.nativeElement.querySelectorAll('.form-section');
    return normalize(sections[sections.length - 1].querySelector('.text-center').textContent);
  }

  function createComponent(settings: Settings): void {
    fixture = TestBed.createComponent(DelayMethodFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    inputs = makeInputs();
    receiverTankService = makeReceiverTankService(inputs);
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['receiverTankSizeBridgingCompressor']);
    standaloneServiceSpy.receiverTankSizeBridgingCompressor.and.returnValue(1234.567);

    await TestBed.configureTestingModule({
      declarations: [DelayMethodFormComponent],
      providers: [
        { provide: ReceiverTankService, useValue: receiverTankService },
        { provide: StandaloneService, useValue: standaloneServiceSpy }
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('takes the bridging compressor inputs from the service', () => {
      expect(component.inputs).toBe(inputs);
    });

    it('calculates the total receiver volume with the inputs and settings', () => {
      expect(standaloneServiceSpy.receiverTankSizeBridgingCompressor).toHaveBeenCalledOnceWith(inputs, IMPERIAL_SETTINGS);
      expect(component.totalReceiverVolume).toBe(1234.567);
    });
  });

  describe('setForm observer', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('reloads the inputs from the service and recalculates when setForm emits', () => {
      const newInputs = makeInputs({ airDemand: 900 });
      receiverTankService.bridgeCompressorInputs = newInputs;
      standaloneServiceSpy.receiverTankSizeBridgingCompressor.calls.reset();
      standaloneServiceSpy.receiverTankSizeBridgingCompressor.and.returnValue(55);

      receiverTankService.setForm.next(true);

      expect(component.inputs).toBe(newInputs);
      expect(standaloneServiceSpy.receiverTankSizeBridgingCompressor).toHaveBeenCalledOnceWith(newInputs, IMPERIAL_SETTINGS);
      expect(component.totalReceiverVolume).toBe(55);
    });
  });

  describe('calculation trigger', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('recalculates and renders the updated volume when an input changes', () => {
      standaloneServiceSpy.receiverTankSizeBridgingCompressor.calls.reset();
      standaloneServiceSpy.receiverTankSizeBridgingCompressor.and.returnValue(42.123);

      fixture.nativeElement.querySelector('input#airDemand').dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(standaloneServiceSpy.receiverTankSizeBridgingCompressor).toHaveBeenCalledOnceWith(inputs, IMPERIAL_SETTINGS);
      expect(getResultText()).toBe('42.12 gal');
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
      expect(nextSpy).toHaveBeenCalledOnceWith({ bridgeCompressorInputs: inputs });
    });
  });

  describe('changeField', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('sets the current help field on the service', () => {
      component.changeField('speedOfAir');
      expect(receiverTankService.currentField.getValue()).toBe('speedOfAir');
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

    it('shows the volume in gallons when not metric', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(getResultText()).toBe('1,234.57 gal');
    });

    it('shows the volume in cubic meters when metric', () => {
      createComponent(METRIC_SETTINGS);
      expect(getResultText()).toBe('1,234.57 m3');
    });

    [0, undefined, NaN].forEach(emptyVolume => {
      it(`shows dashes and no unit when the volume is ${emptyVolume}`, () => {
        standaloneServiceSpy.receiverTankSizeBridgingCompressor.and.returnValue(emptyVolume);
        createComponent(IMPERIAL_SETTINGS);
        expect(getResultText()).toBe('— —');
      });
    });
  });

  describe('destroy', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('stops recalculating on setForm after destroy', () => {
      fixture.destroy();
      standaloneServiceSpy.receiverTankSizeBridgingCompressor.calls.reset();
      receiverTankService.setForm.next(true);
      expect(standaloneServiceSpy.receiverTankSizeBridgingCompressor).not.toHaveBeenCalled();
    });

    it('writes the current inputs back to the service', () => {
      const editedInputs = makeInputs({ speedOfAir: 1 });
      component.inputs = editedInputs;
      fixture.destroy();
      expect(receiverTankService.bridgeCompressorInputs).toBe(editedInputs);
    });
  });
});
