import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PowerFactorCorrectionComponent } from './power-factor-correction.component';
import { PowerFactorCorrectionService } from './power-factor-correction.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Treasure } from '../../../shared/models/treasure-hunt';

describe('PowerFactorCorrectionComponent', () => {
  let component: PowerFactorCorrectionComponent;
  let fixture: ComponentFixture<PowerFactorCorrectionComponent>;
  let service: PowerFactorCorrectionService;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;

  const query = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);

  function create(inTreasureHunt: boolean) {
    fixture = TestBed.createComponent(PowerFactorCorrectionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('inTreasureHunt', inTreasureHunt);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [PowerFactorCorrectionComponent],
      providers: [
        PowerFactorCorrectionService,
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(PowerFactorCorrectionService);
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      create(false);
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-power-factor-correction');
    });

    it('seeds default empty inputs and outputs when the service has none', () => {
      create(false);
      expect(component.powerFactorInputs).toEqual(service.getDefaultEmptyInputs());
      expect(service.powerFactorOutputs.getValue()).toEqual(service.getEmptyPowerFactorCorrectionOutputs());
    });

    it('keeps existing service inputs', () => {
      const existing = service.getExampleData();
      service.powerFactorInputs.next(existing);
      create(false);
      expect(component.powerFactorInputs).toBe(existing);
    });

    it('tracks input changes from the service', () => {
      create(false);
      const updated = service.getExampleData();
      service.powerFactorInputs.next(updated);
      expect(component.powerFactorInputs).toBe(updated);
    });
  });

  describe('template visibility: treasure hunt actions', () => {
    it('hides the save and cancel actions outside treasure hunt', () => {
      create(false);
      expect(query('.treasure-hunt-help')).toBeNull();
      expect(query('.fa-save')).toBeNull();
      expect(query('.fa-times')).toBeNull();
    });

    it('shows the save and cancel actions in treasure hunt', () => {
      create(true);
      expect(query('.treasure-hunt-help')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
    });
  });

  describe('template visibility: results/help tabs', () => {
    it('shows results and hides help by default', () => {
      create(false);
      expect(query('app-power-factor-correction-results')).not.toBeNull();
      expect(query('app-power-factor-correction-help')).toBeNull();
    });

    it('shows help and hides results when the help tab is selected', () => {
      create(false);
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-power-factor-correction-help')).not.toBeNull();
      expect(query('app-power-factor-correction-results')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('save emits the inputs as a power factor correction treasure', () => {
      create(true);
      const emitted = jasmine.createSpy('emitSave');
      component.emitSave.subscribe(emitted);
      component.save();
      expect(emitted).toHaveBeenCalledWith({ inputData: component.powerFactorInputs, opportunityType: Treasure.powerFactorCorrection });
    });

    it('cancel emits true', () => {
      create(true);
      const emitted = jasmine.createSpy('emitCancel');
      component.emitCancel.subscribe(emitted);
      component.cancel();
      expect(emitted).toHaveBeenCalledWith(true);
    });

    it('setSmallScreenTab updates the small screen tab', () => {
      create(false);
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('destroy', () => {
    it('keeps the inputs on the service outside treasure hunt', () => {
      create(false);
      const inputs = component.powerFactorInputs;
      fixture.destroy();
      expect(service.powerFactorInputs.getValue()).toBe(inputs);
    });

    it('clears the service inputs in treasure hunt', () => {
      create(true);
      fixture.destroy();
      expect(service.powerFactorInputs.getValue()).toBeUndefined();
    });

    it('stops tracking service inputs after destroy', () => {
      create(false);
      const inputs = component.powerFactorInputs;
      fixture.destroy();
      service.powerFactorInputs.next(service.getExampleData());
      expect(component.powerFactorInputs).toBe(inputs);
    });
  });
});
