import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { WeatherBinsHelpComponent } from './weather-bins-help.component';
import { WeatherBinsService } from '../weather-bins.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC = { unitsOfMeasure: 'Metric' } as Settings;

describe('WeatherBinsHelpComponent', () => {
  let component: WeatherBinsHelpComponent;
  let fixture: ComponentFixture<WeatherBinsHelpComponent>;
  let weatherBinsService: WeatherBinsService;

  const queryAll = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector));
  const helpHeadings = () => queryAll('div.my-2 h6').map(h => h.firstChild.textContent.trim());

  async function createComponent(settings: Settings) {
    await TestBed.configureTestingModule({
      declarations: [WeatherBinsHelpComponent],
      providers: [WeatherBinsService, ConvertUnitsService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    weatherBinsService = TestBed.inject(WeatherBinsService);
    fixture = TestBed.createComponent(WeatherBinsHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  function focus(field: string) {
    weatherBinsService.currentField.next(field);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('builds field help with imperial ranges', async () => {
      await createComponent(IMPERIAL);
      expect(component.fieldHelp.length).toBe(5);
      expect(component.fieldHelp[0].min).toBe(-200);
      expect(component.fieldHelp[0].max).toBe(200);
    });

    it('converts temperature ranges for metric settings', async () => {
      await createComponent(METRIC);
      expect(component.fieldHelp[0].min).toBeCloseTo(-128.89, 1);
      expect(component.fieldHelp[0].max).toBeCloseTo(93.33, 1);
    });
  });

  describe('currentField observer', () => {
    beforeEach(async () => await createComponent(IMPERIAL));

    it('sets currentField when the service emits a field', () => {
      weatherBinsService.currentField.next('range');
      expect(component.currentField).toBe('range');
    });

    it('keeps the previous field when the service emits an empty value', () => {
      weatherBinsService.currentField.next('range');
      weatherBinsService.currentField.next(undefined);
      expect(component.currentField).toBe('range');
    });
  });

  describe('template rendering', () => {
    beforeEach(async () => await createComponent(IMPERIAL));

    it('renders one row per field help entry plus the header row', () => {
      const rows = queryAll('tbody tr');
      expect(rows.length).toBe(6);
      expect(rows[1].querySelector('td').textContent).toContain('Dry-bulb Temperature');
    });

    it('renders min and max values when defined', () => {
      const cells = queryAll('tbody tr')[3].querySelectorAll('td');
      expect(cells[0].textContent).toContain('Relative Humidity (%)');
      expect(cells[1].textContent.trim()).toBe('0');
      expect(cells[2].textContent.trim()).toBe('100');
    });

    it('renders a dash when max is undefined', () => {
      const cells = queryAll('tbody tr')[4].querySelectorAll('td');
      expect(cells[0].textContent).toContain('Enthalpy');
      expect(cells[1].textContent.trim()).toBe('0');
      expect(cells[2].textContent.trim()).toBe('—');
    });

    it('renders a dash when min is undefined', () => {
      component.fieldHelp = [{ fieldName: 'Test', min: undefined, max: 5 }];
      fixture.detectChanges();
      const cells = queryAll('tbody tr')[1].querySelectorAll('td');
      expect(cells[1].textContent.trim()).toBe('—');
      expect(cells[2].textContent.trim()).toBe('5');
    });

    it('shows no field help section before a field is focused', () => {
      expect(helpHeadings()).toEqual([]);
    });

    const fieldCases: Array<{ field: string, heading: string }> = [
      { field: 'startMonth', heading: 'Start Day' },
      { field: 'startDay', heading: 'Start Day' },
      { field: 'endMonth', heading: 'End Day' },
      { field: 'endDay', heading: 'End Day' },
      { field: 'name', heading: 'Auto-bin Parameter' },
      { field: 'range', heading: 'Bin Size' },
      { field: 'weatherParameter', heading: 'Weather Parameter' },
      { field: 'upperBound', heading: 'Upper Bound' },
      { field: 'lowerBound', heading: 'Lower Bound' },
      { field: 'zipcode', heading: 'Zip Code' },
    ];
    fieldCases.forEach(({ field, heading }) => {
      it(`shows only the ${heading} help when ${field} is focused`, () => {
        focus(field);
        expect(helpHeadings()).toEqual([heading]);
      });
    });

    it('shows no field help section for an unrecognized field', () => {
      focus('other');
      expect(helpHeadings()).toEqual([]);
    });
  });
});
