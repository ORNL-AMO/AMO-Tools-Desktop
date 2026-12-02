import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CombinedHeatPowerComponent } from './combined-heat-power.component';
import { CombinedHeatPowerService } from './combined-heat-power.service';
import { StandaloneService } from '../../standalone.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { CombinedHeatPower, CombinedHeatPowerOutput } from '../../../shared/models/standalone';
import { Settings } from '../../../shared/models/settings';

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { unitsOfMeasure: 'Imperial', ...overrides } as Settings;
}

function makeInputs(overrides: Partial<CombinedHeatPower> = {}): CombinedHeatPower {
  return {
    annualOperatingHours: 8760,
    annualElectricityConsumption: 1000,
    annualThermalDemand: 500,
    boilerThermalFuelCosts: 5,
    avgElectricityCosts: 0.1,
    option: 0,
    boilerThermalFuelCostsCHPcase: 5,
    CHPfuelCosts: 5,
    percentAvgkWhElectricCostAvoidedOrStandbyRate: 75,
    displacedThermalEfficiency: 80,
    chpAvailability: 95,
    thermalUtilization: 90,
    ...overrides,
  };
}

function makeResults(overrides: Partial<CombinedHeatPowerOutput> = {}): CombinedHeatPowerOutput {
  return {
    annualOperationSavings: 100,
    totalInstalledCostsPayback: 200,
    simplePayback: 2,
    fuelCosts: 50,
    thermalCredit: 10,
    incrementalOandM: 5,
    totalOperatingCosts: 45,
    ...overrides,
  };
}

describe('CombinedHeatPowerComponent', () => {
  let component: CombinedHeatPowerComponent;
  let fixture: ComponentFixture<CombinedHeatPowerComponent>;
  let chpServiceSpy: jasmine.SpyObj<CombinedHeatPowerService>;
  let standaloneSpy: jasmine.SpyObj<StandaloneService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbStub: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function createComponent(): void {
    fixture = TestBed.createComponent(CombinedHeatPowerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    chpServiceSpy = jasmine.createSpyObj('CombinedHeatPowerService', ['getResetData', 'generateExample']);
    chpServiceSpy.getResetData.and.returnValue(makeInputs({ annualElectricityConsumption: 0 }));
    chpServiceSpy.generateExample.and.returnValue(makeInputs({ annualElectricityConsumption: 12345 }));
    standaloneSpy = jasmine.createSpyObj('StandaloneService', ['CHPcalculator']);
    standaloneSpy.CHPcalculator.and.returnValue(makeResults());
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbStub = { globalSettings: makeSettings() };

    await TestBed.configureTestingModule({
      declarations: [CombinedHeatPowerComponent],
      providers: [
        { provide: CombinedHeatPowerService, useValue: chpServiceSpy },
        { provide: StandaloneService, useValue: standaloneSpy },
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
    it('sends the analytics event and uses global settings', () => {
      createComponent();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-combined-heat-power');
      expect(component.settings).toBe(settingsDbStub.globalSettings);
    });

    it('uses the default panel tab from global settings', () => {
      settingsDbStub.globalSettings = makeSettings({ defaultPanelTab: 'help' });
      createComponent();
      expect(component.tabSelect).toBe('help');
    });

    it('restores inputs saved on the service', () => {
      const saved = makeInputs();
      chpServiceSpy.inputData = saved;
      createComponent();
      expect(component.inputs).toBe(saved);
    });

    it('keeps the default inputs when nothing is saved', () => {
      createComponent();
      expect(component.inputs.annualOperatingHours).toBe(8760);
      expect(component.inputs.percentAvgkWhElectricCostAvoidedOrStandbyRate).toBe(75);
    });
  });

  describe('results/help tabs', () => {
    it('shows results and hides help when the results tab is selected', () => {
      createComponent();
      expect(query('app-combined-heat-power-results')).not.toBeNull();
      expect(query('app-combined-heat-power-help')).toBeNull();
    });

    it('shows help and hides results when the help tab is selected', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-combined-heat-power-help')).not.toBeNull();
      expect(query('app-combined-heat-power-results')).toBeNull();
    });

    it('switches tabs when the tab links are clicked', () => {
      createComponent();
      const links: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.panel-tab-item a'));
      links.find(l => l.textContent.trim() === 'Help').click();
      fixture.detectChanges();
      expect(query('app-combined-heat-power-help')).not.toBeNull();
      links.find(l => l.textContent.trim() === 'Results').click();
      fixture.detectChanges();
      expect(query('app-combined-heat-power-results')).not.toBeNull();
    });
  });

  describe('calculation', () => {
    it('calculate passes inputs and settings to the calculator and stores the results', () => {
      createComponent();
      component.calculate();
      expect(standaloneSpy.CHPcalculator).toHaveBeenCalledWith(component.inputs, component.settings);
      expect(component.results).toEqual(makeResults());
    });

    it('calculate stores updated results when inputs change', () => {
      createComponent();
      component.calculate();
      standaloneSpy.CHPcalculator.and.returnValue(makeResults({ simplePayback: 7 }));
      component.inputs.annualElectricityConsumption = 9;
      component.calculate();
      expect(component.results.simplePayback).toBe(7);
    });
  });

  describe('user actions', () => {
    it('btnResetData loads reset inputs, saves them, and calculates', () => {
      createComponent();
      component.btnResetData();
      expect(component.inputs.annualElectricityConsumption).toBe(0);
      expect(chpServiceSpy.inputData).toBe(component.inputs);
      expect(standaloneSpy.CHPcalculator).toHaveBeenCalledWith(component.inputs, component.settings);
    });

    it('btnGenerateExample loads example inputs, saves them, and calculates', () => {
      createComponent();
      component.btnGenerateExample();
      expect(chpServiceSpy.generateExample).toHaveBeenCalledWith(component.settings);
      expect(component.inputs.annualElectricityConsumption).toBe(12345);
      expect(chpServiceSpy.inputData).toBe(component.inputs);
      expect(standaloneSpy.CHPcalculator).toHaveBeenCalled();
    });

    it('setCurrentField updates the help field', () => {
      createComponent();
      component.setCurrentField('CHPfuelCosts');
      expect(component.currentField).toBe('CHPfuelCosts');
    });

    it('setSmallScreenTab updates the small screen tab', () => {
      createComponent();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('destroy', () => {
    it('saves the inputs back to the service', () => {
      createComponent();
      const inputs = component.inputs;
      fixture.destroy();
      expect(chpServiceSpy.inputData).toBe(inputs);
    });
  });
});
