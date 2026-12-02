import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { HeatCascadingComponent } from './heat-cascading.component';
import { HeatCascadingService } from './heat-cascading.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { HeatCascadingInput } from '../../../shared/models/phast/heatCascading';
import { HeatCascadingTreasureHunt, Treasure } from '../../../shared/models/treasure-hunt';

const GLOBAL_SETTINGS = { unitsOfMeasure: 'Imperial', defaultPanelTab: 'results' } as Settings;

function makeInput(overrides: Partial<HeatCascadingInput> = {}): HeatCascadingInput {
  return {
    utilityType: 'Natural Gas',
    priFiringRate: 10,
    priExhaustTemperature: 1600,
    priExhaustO2: 3,
    priCombAirTemperature: 80,
    priOpHours: 8000,
    fuelHV: 1032.44,
    fuelTempF: 65,
    ambientAirTempF: 60,
    combAirMoisturePerc: 0,
    secFiringRate: 5,
    secExhaustTemperature: 500,
    secExhaustO2: 3,
    secCombAirTemperature: 80,
    secOpHours: 8000,
    fuelCost: 5,
    materialTypeId: 1,
    gasFuelType: true,
    substance: 'Typical Natural Gas - US',
    ...overrides,
  };
}

describe('HeatCascadingComponent', () => {
  let component: HeatCascadingComponent;
  let fixture: ComponentFixture<HeatCascadingComponent>;
  let serviceSpy: jasmine.SpyObj<HeatCascadingService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(HeatCascadingComponent);
    component = fixture.componentInstance;
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.settings !== undefined) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('HeatCascadingService',
      ['initDefaultEmptyInputs', 'initDefaultEmptyOutputs', 'calculate', 'generateExampleData']);
    serviceSpy.heatCascadingInput = new BehaviorSubject<HeatCascadingInput>(undefined);
    serviceSpy.modalOpen = new BehaviorSubject<boolean>(false);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.generateExample = new BehaviorSubject<boolean>(undefined);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    const settingsDbStub: Partial<SettingsDbService> = { globalSettings: GLOBAL_SETTINGS };

    await TestBed.configureTestingModule({
      declarations: [HeatCascadingComponent],
      providers: [
        { provide: HeatCascadingService, useValue: serviceSpy },
        { provide: SettingsDbService, useValue: settingsDbStub },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event and selects the default panel tab', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-heat-cascading');
      expect(component.tabSelect).toBe('results');
    });

    it('falls back to the global settings when none are passed in', () => {
      createComponent();
      expect(component.settings).toBe(GLOBAL_SETTINGS);
    });

    it('keeps settings that are passed in', () => {
      const settings = { unitsOfMeasure: 'Metric' } as Settings;
      createComponent({ settings: settings });
      expect(component.settings).toBe(settings);
    });

    it('initializes empty inputs and outputs when the service has no inputs', () => {
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(serviceSpy.initDefaultEmptyOutputs).toHaveBeenCalled();
    });

    it('keeps existing inputs and calculates them', () => {
      serviceSpy.heatCascadingInput.next(makeInput());
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(serviceSpy.calculate).toHaveBeenCalledWith(GLOBAL_SETTINGS);
    });
  });

  describe('observers', () => {
    beforeEach(() => createComponent());

    it('calculates when new inputs are emitted', () => {
      serviceSpy.calculate.calls.reset();
      serviceSpy.heatCascadingInput.next(makeInput());
      expect(serviceSpy.calculate).toHaveBeenCalledTimes(1);
    });

    it('does not calculate when the inputs are cleared', () => {
      serviceSpy.calculate.calls.reset();
      serviceSpy.heatCascadingInput.next(undefined);
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
    });

    it('tracks the modal open state', () => {
      serviceSpy.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
      serviceSpy.modalOpen.next(false);
      expect(component.isModalOpen).toBeFalse();
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('btnResetData reinitializes the inputs and signals a reset', () => {
      serviceSpy.initDefaultEmptyInputs.calls.reset();
      component.btnResetData();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(serviceSpy.resetData.getValue()).toBeTrue();
    });

    it('btnGenerateExample generates example data and signals it', () => {
      component.btnGenerateExample();
      expect(serviceSpy.generateExampleData).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(serviceSpy.generateExample.getValue()).toBeTrue();
    });

    it('save emits the inputs as a heat cascading treasure', () => {
      const input = makeInput({ utilityType: 'Other Fuel' });
      serviceSpy.heatCascadingInput.next(input);
      const emitted: Array<HeatCascadingTreasureHunt> = [];
      component.emitSave.subscribe(value => emitted.push(value));
      component.save();
      expect(emitted).toEqual([{
        inputData: input,
        energySourceData: { energySourceType: 'Other Fuel', unit: 'MMBtu' },
        opportunityType: Treasure.heatCascading,
      }]);
    });

    it('cancel reinitializes the inputs and emits true', () => {
      const emitted: Array<boolean> = [];
      component.emitCancel.subscribe(value => emitted.push(value));
      serviceSpy.initDefaultEmptyInputs.calls.reset();
      component.cancel();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(emitted).toEqual([true]);
    });

    it('setTab and setSmallScreenTab update the panel state', () => {
      component.setTab('help');
      component.setSmallScreenTab('details');
      expect(component.tabSelect).toBe('help');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('template visibility', () => {
    it('hides the treasure hunt actions outside a treasure hunt', () => {
      createComponent({ inTreasureHunt: false });
      expect(query('.fa-save')).toBeNull();
      expect(query('.fa-times')).toBeNull();
      expect(query('.treasure-hunt-help')).toBeNull();
    });

    it('shows the treasure hunt actions in a treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });

    it('always renders the form', () => {
      createComponent();
      expect(query('app-heat-cascading-form')).not.toBeNull();
    });

    it('shows the results and hides the help on the results tab', () => {
      createComponent();
      component.setTab('results');
      fixture.detectChanges();
      expect(query('app-heat-cascading-results')).not.toBeNull();
      expect(query('app-heat-cascading-help')).toBeNull();
    });

    it('shows the help and hides the results on the help tab', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-heat-cascading-help')).not.toBeNull();
      expect(query('app-heat-cascading-results')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops calculating after destroy', () => {
      createComponent();
      serviceSpy.calculate.calls.reset();
      fixture.destroy();
      serviceSpy.heatCascadingInput.next(makeInput());
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
    });

    it('keeps the inputs outside a treasure hunt', () => {
      createComponent({ inTreasureHunt: false });
      const input = makeInput();
      serviceSpy.heatCascadingInput.next(input);
      fixture.destroy();
      expect(serviceSpy.heatCascadingInput.getValue()).toBe(input);
    });

    it('clears the inputs inside a treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      serviceSpy.heatCascadingInput.next(makeInput());
      fixture.destroy();
      expect(serviceSpy.heatCascadingInput.getValue()).toBeUndefined();
    });
  });
});
