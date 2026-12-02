import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AirHeatingComponent } from './air-heating.component';
import { AirHeatingService } from './air-heating.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { AirHeatingInput, AirHeatingOutput } from '../../../shared/models/phast/airHeating';
import { Settings } from '../../../shared/models/settings';
import { Treasure } from '../../../shared/models/treasure-hunt';

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { unitsOfMeasure: 'Imperial', fuelCost: 7, ...overrides } as Settings;
}

function makeInput(overrides: Partial<AirHeatingInput> = {}): AirHeatingInput {
  return {
    operatingHours: 8760, gasFuelType: true, utilityType: 'Natural Gas', fuelCost: 3, materialTypeId: 1,
    flueTemperature: 0, flueGasO2: 0, oxygenCalculationMethod: 'Excess Air', excessAir: 0, fireRate: 0,
    airflow: 0, inletTemperature: 0, heaterEfficiency: 0, hxEfficiency: 0, substance: 'Gas',
    ...overrides,
  };
}

describe('AirHeatingComponent', () => {
  let component: AirHeatingComponent;
  let fixture: ComponentFixture<AirHeatingComponent>;
  let serviceSpy: jasmine.SpyObj<AirHeatingService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbStub: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function tabLink(label: string): HTMLElement {
    const tabs: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.panel-tab-item a'));
    return tabs.find(tab => tab.textContent.trim() === label);
  }

  function createComponent(inputs: { settings?: Settings, inTreasureHunt?: boolean } = {}): void {
    fixture = TestBed.createComponent(AirHeatingComponent);
    component = fixture.componentInstance;
    if (inputs.settings) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('AirHeatingService', ['initDefaultEmptyInputs', 'initDefaultEmptyOutputs', 'calculate', 'generateExampleData']);
    serviceSpy.airHeatingInput = new BehaviorSubject<AirHeatingInput>(undefined);
    serviceSpy.airHeatingOutput = new BehaviorSubject<AirHeatingOutput>(undefined);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.generateExample = new BehaviorSubject<boolean>(undefined);
    serviceSpy.modalOpen = new BehaviorSubject<boolean>(false);
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbStub = { globalSettings: makeSettings({ unitsOfMeasure: 'Metric' }) };

    await TestBed.configureTestingModule({
      declarations: [AirHeatingComponent],
      providers: [
        { provide: AirHeatingService, useValue: serviceSpy },
        { provide: SettingsDbService, useValue: settingsDbStub },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      createComponent();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-air-heating');
    });

    it('falls back to global settings', () => {
      createComponent();
      expect(component.settings).toBe(settingsDbStub.globalSettings);
    });

    it('keeps provided settings', () => {
      const settings = makeSettings();
      createComponent({ settings });
      expect(component.settings).toBe(settings);
    });

    it('initializes empty inputs and outputs when none exist', () => {
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith();
      expect(serviceSpy.initDefaultEmptyOutputs).toHaveBeenCalled();
    });

    it('initializes inputs with the treasure hunt fuel cost', () => {
      createComponent({ settings: makeSettings({ fuelCost: 9 }), inTreasureHunt: true });
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(9);
    });

    it('keeps existing inputs', () => {
      serviceSpy.airHeatingInput.next(makeInput());
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(serviceSpy.initDefaultEmptyOutputs).not.toHaveBeenCalled();
    });

    it('uses the default panel tab from global settings', () => {
      settingsDbStub.globalSettings.defaultPanelTab = 'results';
      createComponent();
      expect(component.tabSelect).toBe('results');
    });
  });

  describe('observers and calculation triggers', () => {
    it('calculates whenever a new input is published', () => {
      const settings = makeSettings();
      createComponent({ settings });
      serviceSpy.calculate.calls.reset();
      serviceSpy.airHeatingInput.next(makeInput());
      expect(serviceSpy.calculate).toHaveBeenCalledWith(settings);
    });

    it('does not calculate for an empty input', () => {
      createComponent();
      serviceSpy.calculate.calls.reset();
      serviceSpy.airHeatingInput.next(undefined);
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
    });

    it('tracks the modal open state', () => {
      createComponent();
      serviceSpy.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });

    it('unsubscribes on destroy', () => {
      createComponent();
      fixture.destroy();
      serviceSpy.calculate.calls.reset();
      serviceSpy.airHeatingInput.next(makeInput());
      serviceSpy.modalOpen.next(true);
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
      expect(component.isModalOpen).toBeFalse();
    });
  });

  describe('template visibility: treasure hunt actions', () => {
    it('hides the save and cancel actions outside treasure hunt', () => {
      createComponent();
      expect(query('.fa-save')).toBeNull();
      expect(query('.fa-times')).toBeNull();
      expect(query('.treasure-hunt-help')).toBeNull();
    });

    it('shows the save and cancel actions in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });
  });

  describe('template visibility: help panel tabs', () => {
    it('shows help by default', () => {
      createComponent();
      expect(query('app-air-heating-help')).not.toBeNull();
      expect(query('app-air-heating-results')).toBeNull();
    });

    it('switches to results and back when tabs are clicked', () => {
      createComponent();
      tabLink('Results').click();
      fixture.detectChanges();
      expect(query('app-air-heating-results')).not.toBeNull();
      expect(query('app-air-heating-help')).toBeNull();

      tabLink('Help').click();
      fixture.detectChanges();
      expect(query('app-air-heating-help')).not.toBeNull();
      expect(query('app-air-heating-results')).toBeNull();
    });

    it('shows neither panel for an unknown tab', () => {
      createComponent();
      component.setTab('other');
      fixture.detectChanges();
      expect(query('app-air-heating-help')).toBeNull();
      expect(query('app-air-heating-results')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('resets data', () => {
      createComponent();
      serviceSpy.initDefaultEmptyInputs.calls.reset();
      query('.btn-secondary').click();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(serviceSpy.resetData.getValue()).toBeTrue();
    });

    it('generates example data', () => {
      const settings = makeSettings();
      createComponent({ settings });
      query('.btn-form').click();
      expect(serviceSpy.generateExampleData).toHaveBeenCalledWith(settings);
      expect(serviceSpy.generateExample.getValue()).toBeTrue();
    });

    it('emits the gas fuel input on save', () => {
      createComponent({ inTreasureHunt: true });
      const input = makeInput({ utilityType: 'Natural Gas' });
      serviceSpy.airHeatingInput.next(input);
      spyOn(component.emitSave, 'emit');
      query('.fa-save').parentElement.click();
      expect(component.emitSave.emit).toHaveBeenCalledWith({
        inputData: input,
        energySourceData: { energySourceType: 'Natural Gas', unit: 'MMBtu' },
        opportunityType: Treasure.airHeating,
      });
    });

    it('emits other fuel on save for solid fuels', () => {
      createComponent({ inTreasureHunt: true });
      serviceSpy.airHeatingInput.next(makeInput({ gasFuelType: false }));
      spyOn(component.emitSave, 'emit');
      component.save();
      expect((component.emitSave.emit as jasmine.Spy).calls.mostRecent().args[0].energySourceData.energySourceType).toBe('Other Fuel');
    });

    it('resets inputs and emits on cancel', () => {
      createComponent({ inTreasureHunt: true });
      serviceSpy.initDefaultEmptyInputs.calls.reset();
      spyOn(component.emitCancel, 'emit');
      query('.fa-times').parentElement.click();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(component.emitCancel.emit).toHaveBeenCalledWith(true);
    });

    it('sets the small screen tab', () => {
      createComponent();
      const navItems: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.small-tab-select .nav-item'));
      navItems[1].click();
      expect(component.smallScreenTab).toBe('details');
    });
  });
});
