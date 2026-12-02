import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CombinedHeatPowerFormComponent } from './combined-heat-power-form.component';
import { CombinedHeatPowerService } from '../combined-heat-power.service';
import { CombinedHeatPower } from '../../../../shared/models/standalone';
import { OperatingHours } from '../../../../shared/models/operations';
import { Settings } from '../../../../shared/models/settings';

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

const FUEL_FIELDS = ['annualThermalDemand', 'boilerThermalFuelCosts', 'CHPfuelCosts', 'boilerThermalFuelCostsCHPcase'];

describe('CombinedHeatPowerFormComponent', () => {
  let component: CombinedHeatPowerFormComponent;
  let fixture: ComponentFixture<CombinedHeatPowerFormComponent>;
  let chpServiceStub: Partial<CombinedHeatPowerService>;
  let calculateEmitSpy: jasmine.Spy;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function unitsFor(inputId: string): Array<string> {
    const group = query(`#${inputId}`).closest('.input-group');
    return Array.from(group.querySelectorAll('.input-group-addon.units'))
      .map((el: HTMLElement) => el.textContent.trim())
      .filter(text => text !== '');
  }

  function percentLabels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label[for="percentAvgkWhElectricCostAvoidedOrStandbyRate"]'))
      .map((el: HTMLElement) => el.textContent.replace(/\s+/g, ' ').trim());
  }

  function createComponent(inputs: CombinedHeatPower = makeInputs(), settings: Settings = makeSettings()): void {
    fixture = TestBed.createComponent(CombinedHeatPowerFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('inputs', inputs);
    fixture.componentRef.setInput('settings', settings);
    calculateEmitSpy = spyOn(component.emitCalculate, 'emit');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    chpServiceStub = { operatingHours: undefined };
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [CombinedHeatPowerFormComponent],
      providers: [{ provide: CombinedHeatPowerService, useValue: chpServiceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('fuel unit labels', () => {
    it('shows MMBtu-based units for Imperial settings', () => {
      createComponent(makeInputs(), makeSettings({ unitsOfMeasure: 'Imperial' }));
      expect(unitsFor('annualThermalDemand')).toEqual(['MMBtu']);
      FUEL_FIELDS.slice(1).forEach(id => expect(unitsFor(id)).toEqual(['$/MMBtu']));
    });

    it('shows GJ-based units for Metric settings', () => {
      createComponent(makeInputs(), makeSettings({ unitsOfMeasure: 'Metric' }));
      expect(unitsFor('annualThermalDemand')).toEqual(['GJ']);
      FUEL_FIELDS.slice(1).forEach(id => expect(unitsFor(id)).toEqual(['$/GJ']));
    });
  });

  describe('calculation method', () => {
    it('renders one option per calculation method', () => {
      createComponent();
      const options = Array.from(query('#calculationOption').querySelectorAll('option')).map(o => o.textContent.trim());
      expect(options).toEqual(['Cost Avoided', 'Standby Rate']);
    });

    it('shows the percent-avoided label and % unit for Cost Avoided', () => {
      createComponent(makeInputs({ option: 0 }));
      expect(percentLabels()).toEqual(['Percent Average kWh Electric Cost Avoided']);
      expect(unitsFor('percentAvgkWhElectricCostAvoidedOrStandbyRate')).toEqual(['%']);
    });

    it('shows the standby-rate label and $/kW unit for Standby Rate', () => {
      createComponent(makeInputs({ option: 1 }));
      expect(percentLabels()).toEqual(['Stand By Rate']);
      expect(unitsFor('percentAvgkWhElectricCostAvoidedOrStandbyRate')).toEqual(['$/kW']);
    });

    it('setCalculationOption sets 75 for Cost Avoided and recalculates', () => {
      createComponent(makeInputs({ option: 0, percentAvgkWhElectricCostAvoidedOrStandbyRate: 10 }));
      calculateEmitSpy.calls.reset();
      component.setCalculationOption();
      expect(component.inputs.percentAvgkWhElectricCostAvoidedOrStandbyRate).toBe(75);
      expect(calculateEmitSpy).toHaveBeenCalledWith(true);
    });

    it('setCalculationOption sets 0 for Standby Rate and switches the label', () => {
      createComponent(makeInputs({ option: 0 }));
      component.inputs.option = 1;
      component.setCalculationOption();
      fixture.detectChanges();
      expect(component.inputs.percentAvgkWhElectricCostAvoidedOrStandbyRate).toBe(0);
      expect(percentLabels()).toEqual(['Stand By Rate']);
    });
  });

  describe('operating hours modal', () => {
    it('is hidden by default', () => {
      createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('opens when the calculator icon is clicked', () => {
      createComponent();
      (query('.op-hour-addon a') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
    });

    it('closes when closeOperatingHoursModal is called', () => {
      createComponent();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('updateOperatingHours stores the hours, sets annual hours, recalculates, and closes', () => {
      createComponent();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      const hours = { hoursPerYear: 4000 } as OperatingHours;
      component.updateOperatingHours(hours);
      fixture.detectChanges();
      expect(chpServiceStub.operatingHours).toBe(hours);
      expect(component.inputs.annualOperatingHours).toBe(4000);
      expect(calculateEmitSpy).toHaveBeenCalledWith(true);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('outputs', () => {
    it('focusField emits the field name', () => {
      createComponent();
      const changeFieldSpy = spyOn(component.changeField, 'emit');
      component.focusField('chpAvailability');
      expect(changeFieldSpy).toHaveBeenCalledWith('chpAvailability');
    });

    it('calculate emits true', () => {
      createComponent();
      component.calculate();
      expect(calculateEmitSpy).toHaveBeenCalledWith(true);
    });
  });
});
