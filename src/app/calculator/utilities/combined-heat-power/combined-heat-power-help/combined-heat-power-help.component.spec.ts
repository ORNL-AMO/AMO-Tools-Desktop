import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CombinedHeatPowerHelpComponent } from './combined-heat-power-help.component';
import { CombinedHeatPower } from '../../../../shared/models/standalone';

function makeInputs(option: number): CombinedHeatPower {
  return {
    annualOperatingHours: 8760,
    annualElectricityConsumption: 0,
    annualThermalDemand: 0,
    boilerThermalFuelCosts: 0,
    avgElectricityCosts: 0,
    option,
    boilerThermalFuelCostsCHPcase: 0,
    CHPfuelCosts: 0,
    percentAvgkWhElectricCostAvoidedOrStandbyRate: 75,
    displacedThermalEfficiency: 0,
    chpAvailability: 0,
    thermalUtilization: 0,
  };
}

const FIELD_HEADINGS: Array<{ field: string, heading: string, hasRangeTable: boolean }> = [
  { field: 'annualOperatingHours', heading: 'Annual Operating Hours', hasRangeTable: true },
  { field: 'annualElectricityConsumption', heading: 'Annual Electricity Consumption', hasRangeTable: false },
  { field: 'annualThermalDemand', heading: 'Annual Thermal Demand', hasRangeTable: false },
  { field: 'chpAvailability', heading: 'CHP Availability', hasRangeTable: true },
  { field: 'thermalUtilization', heading: 'Thermal Utilization', hasRangeTable: true },
  { field: 'displacedThermalEfficiency', heading: 'Displaced Thermal Efficiency', hasRangeTable: true },
  { field: 'boilerThermalFuelCosts', heading: 'Boiler/Thermal Fuel Cost', hasRangeTable: false },
  { field: 'avgElectricityCosts', heading: 'Average Electricity Cost', hasRangeTable: false },
  { field: 'CHPfuelCosts', heading: 'CHP Fuel Cost', hasRangeTable: false },
  { field: 'boilerThermalFuelCostsCHPcase', heading: 'CHP Boiler/Thermal Fuel Cost', hasRangeTable: false },
];

describe('CombinedHeatPowerHelpComponent', () => {
  let fixture: ComponentFixture<CombinedHeatPowerHelpComponent>;

  function sectionHeadings(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.my-2 h6'))
      .map((el: HTMLElement) => el.firstChild.textContent.trim());
  }

  function render(currentField: string, option: number = 0): void {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.componentRef.setInput('inputs', makeInputs(option));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CombinedHeatPowerHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(CombinedHeatPowerHelpComponent);
  });

  it('always shows the calculator overview', () => {
    render('none');
    expect(fixture.nativeElement.querySelector('h5').textContent).toContain('Combined Heat and Power Help');
  });

  it('shows no field section for an unknown field', () => {
    render('none');
    expect(sectionHeadings()).toEqual([]);
  });

  FIELD_HEADINGS.forEach(({ field, heading, hasRangeTable }) => {
    it(`shows only the ${heading} section when ${field} is focused`, () => {
      render(field);
      expect(sectionHeadings()).toEqual([heading]);
      expect(fixture.nativeElement.querySelector('.my-2 table') !== null).toBe(hasRangeTable);
    });
  });

  it('shows the percent-avoided help when the shared field is focused with Cost Avoided', () => {
    render('percentAvgkWhElectricCostAvoidedOrStandbyRate', 0);
    expect(sectionHeadings()).toEqual(['Percent Average per kWh Electric Cost Avoided']);
    expect(fixture.nativeElement.querySelector('.my-2 table')).not.toBeNull();
  });

  it('shows the standby-rate help when the shared field is focused with Standby Rate', () => {
    render('percentAvgkWhElectricCostAvoidedOrStandbyRate', 1);
    expect(sectionHeadings()).toEqual(['Standby Rate']);
    expect(fixture.nativeElement.querySelector('.my-2 table')).toBeNull();
  });

  it('hides both option-specific sections when another field is focused', () => {
    render('CHPfuelCosts', 1);
    expect(sectionHeadings()).not.toContain('Standby Rate');
    expect(sectionHeadings()).not.toContain('Percent Average per kWh Electric Cost Avoided');
  });
});
