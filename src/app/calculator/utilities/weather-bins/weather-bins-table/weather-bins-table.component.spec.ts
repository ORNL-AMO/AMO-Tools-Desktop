import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { WeatherBinsTableComponent } from './weather-bins-table.component';
import { WeatherBinCase, WeatherBinsInput, WeatherBinsService } from '../weather-bins.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeCase(caseName: string, totalNumberOfDataPoints: number): WeatherBinCase {
  return { caseName, caseParameters: [], totalNumberOfDataPoints };
}

function makeInput(cases: WeatherBinCase[]): WeatherBinsInput {
  return {
    fileName: 'file.csv',
    startDay: 1,
    startMonth: 0,
    endDay: 31,
    endMonth: 11,
    cases,
    graphType: 'bar',
    binParameters: [{ name: 'Dry-bulb (C)', range: 10, startingValue: 0, endValue: 20 }],
    totalDataPoints: cases.reduce((total, c) => total + c.totalNumberOfDataPoints, 0),
  };
}

describe('WeatherBinsTableComponent', () => {
  let component: WeatherBinsTableComponent;
  let fixture: ComponentFixture<WeatherBinsTableComponent>;
  let weatherBinsService: WeatherBinsService;

  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const bodyRows = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WeatherBinsTableComponent],
      providers: [WeatherBinsService, ConvertUnitsService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    weatherBinsService = TestBed.inject(WeatherBinsService);
    fixture = TestBed.createComponent(WeatherBinsTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  });

  function emit(input: WeatherBinsInput) {
    weatherBinsService.inputData.next(input);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('assigns input data from the service', () => {
      expect(component.inputData).toBe(weatherBinsService.inputData.getValue());
    });
  });

  describe('inputData observer', () => {
    it('updates input data when the service emits', () => {
      const input = makeInput([makeCase('A', 1)]);
      weatherBinsService.inputData.next(input);
      expect(component.inputData).toBe(input);
    });
  });

  describe('template visibility', () => {
    it('hides the table when there are no data points', () => {
      expect(query('table')).toBeNull();
      expect(query('app-exportable-results-table')).toBeNull();
    });

    it('shows one row per case with name and hours when there are data points', () => {
      emit(makeInput([makeCase('Bin A', 12), makeCase('Bin B', 0)]));
      expect(query('table')).not.toBeNull();
      expect(query('app-exportable-results-table')).not.toBeNull();
      const rows = bodyRows();
      expect(rows.length).toBe(2);
      const cells = (row: HTMLElement) => Array.from(row.querySelectorAll('td')).map(td => td.textContent.trim());
      expect(cells(rows[0])).toEqual(['Bin A', '12']);
      expect(cells(rows[1])).toEqual(['Bin B', '0']);
    });

    it('re-renders rows when the cases change', () => {
      emit(makeInput([makeCase('Bin A', 12), makeCase('Bin B', 3)]));
      emit(makeInput([makeCase('Bin C', 7)]));
      const rows = bodyRows();
      expect(rows.length).toBe(1);
      expect(rows[0].querySelector('td').textContent.trim()).toBe('Bin C');
    });

    it('hides the table again when data points drop to zero', () => {
      emit(makeInput([makeCase('Bin A', 12)]));
      emit(makeInput([makeCase('Bin A', 0)]));
      expect(query('table')).toBeNull();
    });
  });

  describe('updateTableString', () => {
    it('sets tableString to the rendered table text', () => {
      emit(makeInput([makeCase('Bin A', 12)]));
      component.updateTableString();
      expect(component.tableString).toContain('Bin A');
      expect(component.tableString).toContain('12');
    });
  });
});
