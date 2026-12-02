import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AirHeatingHelpComponent } from './air-heating-help.component';
import { AirHeatingService } from '../air-heating.service';
import { Settings } from '../../../../shared/models/settings';

function makeSettings(unitsOfMeasure: string = 'Imperial'): Settings {
  return { unitsOfMeasure } as Settings;
}

const FIELD_CASES: Array<{ field: string, title: string }> = [
  { field: 'materialTypeId', title: 'Fuel' },
  { field: 'materialTypeIdModal', title: 'Fuel' },
  { field: 'moistureInAirCombustion', title: 'Moisture in Air' },
  { field: 'excessAir', title: 'Excess Air' },
  { field: 'flueGasO2', title: 'O2 in Flue Gas' },
  { field: 'combustionAirTemp', title: 'Combustion Air Temperature' },
  { field: 'fireRate', title: 'Average Firing Rate' },
  { field: 'airflow', title: 'Air Flow' },
  { field: 'inletTemperature', title: 'Inlet Air Temperature' },
  { field: 'outletTemperature', title: 'Outlet Air Temperature' },
  { field: 'heaterEfficiency', title: 'Current Heater Efficiency' },
  { field: 'hxEfficiency', title: 'Proposed Heat Exchanger Effectiveness' },
];

describe('AirHeatingHelpComponent', () => {
  let component: AirHeatingHelpComponent;
  let fixture: ComponentFixture<AirHeatingHelpComponent>;
  let serviceStub: Partial<AirHeatingService>;

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function helpBlocks(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2'))
      .filter((el: HTMLElement) => el.querySelector('h6')) as Array<HTMLElement>;
  }

  function createComponent(settings: Settings = makeSettings()): void {
    fixture = TestBed.createComponent(AirHeatingHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  function setField(field: string): void {
    serviceStub.currentField.next(field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = { currentField: new BehaviorSubject<string>(undefined) };
    await TestBed.configureTestingModule({
      declarations: [AirHeatingHelpComponent],
      providers: [{ provide: AirHeatingService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('tracks the current field from the service', () => {
      createComponent();
      setField('airflow');
      expect(component.currentField).toBe('airflow');
    });

    it('unsubscribes on destroy', () => {
      createComponent();
      fixture.destroy();
      serviceStub.currentField.next('airflow');
      expect(component.currentField).toBeUndefined();
    });
  });

  describe('template visibility: field help', () => {
    it('shows no field help and no divider when no field is focused', () => {
      createComponent();
      expect(helpBlocks().length).toBe(0);
      expect(fixture.nativeElement.querySelector('.help-info > hr')).toBeNull();
    });

    it('shows no field help for an unknown field but shows the divider', () => {
      createComponent();
      setField('operationHours');
      expect(helpBlocks().length).toBe(0);
      expect(fixture.nativeElement.querySelector('.help-info > hr')).not.toBeNull();
    });

    FIELD_CASES.forEach(({ field, title }) => {
      it(`shows only the ${field} help`, () => {
        createComponent();
        setField(field);
        const blocks = helpBlocks();
        expect(blocks.length).toBe(1);
        expect(normalize(blocks[0].querySelector('h6')).startsWith(title)).toBeTrue();
      });
    });

    it('shows the custom materials note only for the modal fuel field', () => {
      createComponent();
      setField('materialTypeIdModal');
      expect(normalize(helpBlocks()[0])).toContain('Custom Materials');
      setField('materialTypeId');
      expect(normalize(helpBlocks()[0])).not.toContain('Custom Materials');
    });

    it('shows the range tables for moisture and O2', () => {
      createComponent();
      setField('moistureInAirCombustion');
      expect(Array.from(helpBlocks()[0].querySelectorAll('td')).map(normalize)).toEqual(['0%', '100%']);
      setField('flueGasO2');
      expect(Array.from(helpBlocks()[0].querySelectorAll('td')).map(normalize)).toEqual(['0%', '21%']);
    });
  });

  describe('template visibility: flue temperature by unit system', () => {
    it('shows the imperial flue temperature help', () => {
      createComponent(makeSettings('Imperial'));
      setField('flueTemperature');
      const blocks = helpBlocks();
      expect(blocks.length).toBe(1);
      expect(normalize(blocks[0])).toContain('less than 212℉');
    });

    it('shows the metric flue temperature help', () => {
      createComponent(makeSettings('Metric'));
      setField('flueTemperature');
      const blocks = helpBlocks();
      expect(blocks.length).toBe(1);
      expect(normalize(blocks[0])).toContain('less than 100℃');
    });

    it('shows no flue temperature help for other unit systems', () => {
      createComponent(makeSettings('Other'));
      setField('flueTemperature');
      expect(helpBlocks().length).toBe(0);
    });
  });
});
