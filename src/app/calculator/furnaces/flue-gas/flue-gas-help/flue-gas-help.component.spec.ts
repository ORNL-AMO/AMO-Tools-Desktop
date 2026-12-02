import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FlueGasHelpComponent } from './flue-gas-help.component';
import { FlueGasService } from '../flue-gas.service';
import { Settings } from '../../../../shared/models/settings';

const FAHRENHEIT = '℉';
const CELSIUS = '℃';

// currentField value -> heading text, for fields whose help does not depend on units
const HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['operationHours', 'Annual Operating Hours'],
  ['fuelCost', 'Fuel Cost'],
  ['utilityType', 'Utility Type'],
  ['energySourceType', 'Energy Source'],
  ['measurementType', 'Type of Fuel'],
  ['gasTypeId', 'Fuel'],
  ['gasTypeIdModal', 'Fuel'],
  ['oxygenCalculationMethod', 'Dropdown'],
  ['excessAirPercentage', 'Excess Air'],
  ['o2InFlueGas', 'in Flue Gas'],
  ['combustionAirTemperature', 'Combustion Air Temperature'],
  ['moistureInAirCombustion', 'Moisture in Air'],
  ['unburnedCarbonInAsh', 'Unburned Carbon in Ash'],
  ['heatInput', 'Fuel Consumption'],
];

// fields with separate Imperial and Metric help blocks
const UNIT_HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['flueGasTemperature', 'Flue Gas Temperature'],
  ['ambientAirTemp', 'Ambient Air Temperature'],
  ['fuelTemperature', 'Fuel Temperature'],
  ['ashDischargeTemperature', 'Ash Discharge Temperature'],
];

const MEASUREMENT_LOCATION_FIELDS: Array<string> = ['fuelTemperature', 'o2InFlueGas', 'flueGasTemperature', 'combustionAirTemperature'];

describe('FlueGasHelpComponent', () => {
  let component: FlueGasHelpComponent;
  let fixture: ComponentFixture<FlueGasHelpComponent>;
  let currentField: BehaviorSubject<string>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  // field help blocks only: excludes the suggestions block and the always-visible docs links
  function getFieldHelpBlocks(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'))
      .filter((block: HTMLElement) => block.querySelector('h6') !== null && block.querySelector('ul') === null) as Array<HTMLElement>;
  }

  function getMeasurementLocationBlock(): HTMLElement | null {
    return query('.help-info > .justify-content-center');
  }

  function showField(field: string): void {
    currentField.next(field);
    fixture.detectChanges();
  }

  function createComponent(unitsOfMeasure: string = 'Imperial'): void {
    fixture = TestBed.createComponent(FlueGasHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure } as Settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    currentField = new BehaviorSubject<string>('default');
    const flueGasServiceMock = { currentField } as Partial<FlueGasService>;

    await TestBed.configureTestingModule({
      declarations: [FlueGasHelpComponent],
      providers: [{ provide: FlueGasService, useValue: flueGasServiceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('reads the current field from the service', () => {
      currentField.next('fuelCost');
      createComponent();
      expect(component.currentField).toBe('fuelCost');
    });

    it('always shows both docs links', () => {
      createComponent();
      expect(fixture.nativeElement.querySelectorAll('.help-info a[target="_blank"]').length).toBe(2);
    });
  });

  describe('savings suggestions', () => {
    beforeEach(() => createComponent());

    it('hides suggestions and shows the collapsed chevron by default', () => {
      expect(query('.help-info > .my-2 ul')).toBeNull();
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
    });

    it('shows suggestions and the expanded chevron when toggled on', () => {
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(query('.help-info > .my-2 ul')).not.toBeNull();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();
    });

    it('hides suggestions again when toggled off', () => {
      component.toggleSuggestions();
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(query('.help-info > .my-2 ul')).toBeNull();
    });
  });

  describe('field help visibility', () => {
    beforeEach(() => createComponent());

    it('shows no field help for the default field', () => {
      expect(getFieldHelpBlocks().length).toBe(0);
      expect(getMeasurementLocationBlock()).toBeNull();
    });

    HELP_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the ${field} help block when ${field} is focused`, () => {
        showField(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(blocks[0].querySelector('h6').textContent).toContain(heading);
      });
    });

    it('shows the modal-only note only for the modal fuel field', () => {
      showField('gasTypeId');
      expect(getFieldHelpBlocks()[0].textContent).not.toContain('Custom Materials');
      showField('gasTypeIdModal');
      expect(getFieldHelpBlocks()[0].textContent).toContain('Custom Materials');
    });
  });

  describe('unit-specific help', () => {
    UNIT_HELP_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the imperial ${field} help in Imperial`, () => {
        createComponent('Imperial');
        showField(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(blocks[0].textContent).toContain(heading);
        expect(blocks[0].textContent).toContain(FAHRENHEIT);
        expect(blocks[0].textContent).not.toContain(CELSIUS);
      });

      it(`shows only the metric ${field} help in Metric`, () => {
        createComponent('Metric');
        showField(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(blocks[0].textContent).toContain(heading);
        expect(blocks[0].textContent).toContain(CELSIUS);
        expect(blocks[0].textContent).not.toContain(FAHRENHEIT);
      });

      it(`shows no ${field} help for another unit system`, () => {
        createComponent('Other');
        showField(field);
        expect(getFieldHelpBlocks().length).toBe(0);
      });
    });
  });

  describe('measurement location images', () => {
    beforeEach(() => createComponent());

    MEASUREMENT_LOCATION_FIELDS.forEach((field: string) => {
      it(`shows the measurement location images for ${field}`, () => {
        showField(field);
        expect(getMeasurementLocationBlock()).not.toBeNull();
        expect(getMeasurementLocationBlock().querySelectorAll('img').length).toBe(2);
      });
    });

    it('hides the measurement location images for other fields', () => {
      showField('ambientAirTemp');
      expect(getMeasurementLocationBlock()).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops following the current field after destroy', () => {
      createComponent();
      showField('fuelCost');
      fixture.destroy();
      currentField.next('heatInput');
      expect(component.currentField).toBe('fuelCost');
    });
  });
});
