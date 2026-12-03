import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { DataSetupFormComponent } from './data-setup-form.component';
import { WeatherBinsInput, WeatherBinsService } from '../../weather-bins.service';
import { WeatherDbService } from '../../weather-db.service';
import { CsvImportData, CsvToJsonService } from '../../../../../shared/helper-services/csv-to-json.service';
import { ConvertUnitsService } from '../../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const MOCK_CSV = { meta: { fields: ['Date'] }, data: [] } as unknown as CsvImportData;
const PREVIOUS_DATE = new Date(2024, 0, 15);

function makeInput(overrides: Partial<WeatherBinsInput> = {}): WeatherBinsInput {
  return {
    fileName: '',
    startDay: 1,
    startMonth: 0,
    endDay: 31,
    endMonth: 11,
    cases: [],
    graphType: undefined,
    binParameters: [{ name: 'Dry-bulb (C)', range: 10, startingValue: undefined, endValue: undefined }],
    totalDataPoints: 0,
    ...overrides,
  };
}

function makeFileEvent(name: string): any {
  return { target: { files: [new File(['a,b'], name)] } };
}

describe('DataSetupFormComponent', () => {
  let component: DataSetupFormComponent;
  let fixture: ComponentFixture<DataSetupFormComponent>;
  let weatherBinsService: WeatherBinsService;
  let weatherDbServiceSpy: jasmine.SpyObj<WeatherDbService>;
  let csvToJsonServiceSpy: jasmine.SpyObj<CsvToJsonService>;
  let previousDataAvailable: BehaviorSubject<Date>;

  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const queryAll = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector));
  const buttonWithText = (text: string) => queryAll('button').find(b => b.textContent.includes(text)) as HTMLButtonElement;

  async function createComponent(options: { input?: WeatherBinsInput, previous?: Date, dataSubmitted?: boolean, source?: 'lookup' | 'file' } = {}) {
    previousDataAvailable = new BehaviorSubject<Date>(options.previous);
    weatherDbServiceSpy = jasmine.createSpyObj('WeatherDbService', ['initWeatherData', 'setFromPreviousData', 'saveData'], { previousDataAvailable });
    csvToJsonServiceSpy = jasmine.createSpyObj('CsvToJsonService', ['parseCSV']);
    csvToJsonServiceSpy.parseCSV.and.returnValue(MOCK_CSV);

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [DataSetupFormComponent],
      providers: [
        WeatherBinsService,
        ConvertUnitsService,
        { provide: WeatherDbService, useValue: weatherDbServiceSpy },
        { provide: CsvToJsonService, useValue: csvToJsonServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    weatherBinsService = TestBed.inject(WeatherBinsService);
    weatherBinsService.inputData.next(options.input ?? makeInput());
    weatherBinsService.weatherDataSourceView.next(options.source ?? 'file');
    weatherBinsService.dataSubmitted.next(options.dataSubmitted ?? false);
    spyOn(weatherBinsService, 'save');
    fixture = TestBed.createComponent(DataSetupFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('initializes weather data from the database', async () => {
      await createComponent();
      expect(weatherDbServiceSpy.initWeatherData).toHaveBeenCalled();
    });

    it('assigns input data and day lists for the start and end months', async () => {
      const input = makeInput({ startMonth: 1, endMonth: 3 });
      await createComponent({ input });
      expect(component.inputData).toBe(input);
      expect(component.startMonthDays.length).toBe(28);
      expect(component.endMonthDays.length).toBe(30);
    });

    it('marks data as existing and the file valid when input has a file name', async () => {
      await createComponent({ input: makeInput({ fileName: 'weather.csv' }) });
      expect(component.dataExists).toBeTrue();
      expect(component.validFile).toBeTrue();
    });

    it('stores previous data date when no data exists and nothing was submitted', async () => {
      await createComponent({ previous: PREVIOUS_DATE });
      expect(component.previousDataAvailable).toBe(PREVIOUS_DATE);
    });

    it('ignores previous data date when data was already submitted', async () => {
      await createComponent({ previous: PREVIOUS_DATE, dataSubmitted: true });
      expect(component.previousDataAvailable).toBeUndefined();
    });

    it('ignores previous data date when data exists', async () => {
      await createComponent({ previous: PREVIOUS_DATE, input: makeInput({ fileName: 'weather.csv' }) });
      expect(component.previousDataAvailable).toBeUndefined();
    });
  });

  describe('observers', () => {
    it('updates the data source view when the service emits', async () => {
      await createComponent();
      weatherBinsService.weatherDataSourceView.next('lookup');
      expect(component.weatherDataSourceView).toBe('lookup');
    });

    it('clears dataExists when new input without a file name arrives', async () => {
      await createComponent({ input: makeInput({ fileName: 'weather.csv' }) });
      weatherBinsService.inputData.next(makeInput());
      expect(component.dataExists).toBeFalse();
    });
  });

  describe('user actions', () => {
    beforeEach(async () => await createComponent());

    it('setImportFile accepts a .csv file and starts importing', () => {
      spyOn(component, 'importFile');
      component.setImportFile(makeFileEvent('weather.csv'));
      expect(component.validFile).toBeTrue();
      expect(component.fileReference.name).toBe('weather.csv');
      expect(component.importFile).toHaveBeenCalled();
    });

    it('setImportFile accepts an upper-case .CSV file', () => {
      spyOn(component, 'importFile');
      component.setImportFile(makeFileEvent('WEATHER.CSV'));
      expect(component.validFile).toBeTrue();
    });

    it('setImportFile rejects a non-csv file', () => {
      spyOn(component, 'importFile');
      component.setImportFile(makeFileEvent('weather.txt'));
      expect(component.validFile).toBeFalse();
      expect(component.importFile).not.toHaveBeenCalled();
    });

    it('resetData clears submission state, reinitializes weather data and resets bin data', () => {
      spyOn(weatherBinsService, 'resetBinCaseData');
      weatherDbServiceSpy.initWeatherData.calls.reset();
      weatherBinsService.dataSubmitted.next(true);
      component.resetData();
      expect(component.dataExists).toBeFalse();
      expect(weatherBinsService.dataSubmitted.getValue()).toBeFalse();
      expect(weatherDbServiceSpy.initWeatherData).toHaveBeenCalled();
      expect(weatherBinsService.resetBinCaseData).toHaveBeenCalled();
    });

    it('usePreviousData loads previous data and resets existing imported data first', () => {
      spyOn(weatherBinsService, 'resetBinCaseData');
      weatherBinsService.importDataFromCsv.next(MOCK_CSV);
      component.usePreviousData();
      expect(weatherBinsService.resetBinCaseData).toHaveBeenCalled();
      expect(weatherDbServiceSpy.setFromPreviousData).toHaveBeenCalled();
    });

    it('usePreviousData marks data as existing when cases were loaded', () => {
      weatherDbServiceSpy.setFromPreviousData.and.callFake(() => {
        weatherBinsService.inputData.next(makeInput({ cases: [{ caseName: 'a', caseParameters: [], totalNumberOfDataPoints: 0 }] }));
      });
      component.usePreviousData();
      expect(component.dataExists).toBeTrue();
    });

    it('parseImportData parses the CSV, stores it and saves after the delay', fakeAsync(() => {
      component.fileReference = { name: 'weather.csv' };
      component.importData = 'a,b';
      component.parseImportData();
      expect(component.importingData).toBeTrue();
      tick(100);
      expect(csvToJsonServiceSpy.parseCSV).toHaveBeenCalledWith('a,b');
      expect(weatherBinsService.importDataFromCsv.getValue()).toBe(MOCK_CSV);
      expect(component.inputData.fileName).toBe('weather.csv');
      expect(component.importData).toBeUndefined();
      expect(component.importingData).toBeFalse();
      expect(weatherBinsService.dataSubmitted.getValue()).toBeTrue();
      expect(component.previousDataAvailable).toBeUndefined();
      expect(weatherDbServiceSpy.saveData).toHaveBeenCalled();
    }));

    it('setStartMonth updates start month days and saves', () => {
      component.inputData.startMonth = 1;
      component.setStartMonth();
      expect(component.startMonthDays.length).toBe(28);
      expect(weatherBinsService.save).toHaveBeenCalledWith(component.inputData, MOCK_SETTINGS);
    });

    it('setEndMonth updates end month days and saves', () => {
      component.inputData.endMonth = 3;
      component.setEndMonth();
      expect(component.endMonthDays.length).toBe(30);
      expect(weatherBinsService.save).toHaveBeenCalledWith(component.inputData, MOCK_SETTINGS);
    });

    it('focusField pushes the field name to the service', () => {
      component.focusField('startDay');
      expect(weatherBinsService.currentField.getValue()).toBe('startDay');
    });
  });

  describe('template visibility', () => {
    it('hides the upload section when the data source is lookup', async () => {
      await createComponent({ source: 'lookup' });
      expect(query('.form-section')).toBeNull();
    });

    it('shows the upload section when the data source is file', async () => {
      await createComponent();
      expect(query('.form-section')).not.toBeNull();
    });

    it('shows the file input and parse button but not reset or current file when no file is loaded', async () => {
      await createComponent();
      expect(query('input[type="file"]')).not.toBeNull();
      expect(buttonWithText('Parse CSV')).toBeDefined();
      expect(buttonWithText('Reset Data')).toBeUndefined();
      expect(fixture.nativeElement.textContent).not.toContain('Current File:');
      expect(fixture.nativeElement.textContent).not.toContain('Invalid File Type');
    });

    it('disables the parse button until import data is available', async () => {
      await createComponent();
      expect(buttonWithText('Parse CSV').disabled).toBeTrue();
      component.importData = 'a,b';
      fixture.detectChanges();
      expect(buttonWithText('Parse CSV').disabled).toBeFalse();
    });

    it('shows the invalid file message, file input and parse button when the file is invalid', async () => {
      await createComponent({ input: makeInput({ fileName: 'weather.txt' }) });
      component.validFile = false;
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Invalid File Type - Must');
      expect(query('input[type="file"]')).not.toBeNull();
      expect(buttonWithText('Parse CSV')).toBeDefined();
      expect(buttonWithText('Reset Data')).toBeUndefined();
      expect(fixture.nativeElement.textContent).not.toContain('Current File:');
    });

    it('shows current file and reset button but hides file input when a valid file is loaded', async () => {
      await createComponent({ input: makeInput({ fileName: 'weather.csv' }) });
      expect(fixture.nativeElement.textContent).toContain('Current File: weather.csv');
      expect(buttonWithText('Reset Data')).toBeDefined();
      expect(buttonWithText('Parse CSV')).toBeUndefined();
      expect(query('input[type="file"]')).toBeNull();
    });

    it('shows the load previous file link when previous data exists and no file is loaded', async () => {
      await createComponent({ previous: PREVIOUS_DATE });
      const link = query('a.click-link');
      expect(link).not.toBeNull();
      expect(link.textContent).toContain('Load File from Last Use');
    });

    it('hides the load previous file link when there is no previous data', async () => {
      await createComponent();
      expect(query('a.click-link')).toBeNull();
    });

    it('hides the load previous file link when a file is loaded', async () => {
      await createComponent({ previous: PREVIOUS_DATE });
      component.inputData.fileName = 'weather.csv';
      fixture.detectChanges();
      expect(query('a.click-link')).toBeNull();
    });

    it('shows the spinner only while importing', async () => {
      await createComponent();
      expect(query('.spinner')).toBeNull();
      component.importingData = true;
      fixture.detectChanges();
      expect(query('.spinner')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Importing Data, One Moment...');
    });

    it('hides the date range form when there is no import data', async () => {
      await createComponent();
      expect(query('#startMonth')).toBeNull();
      expect(query('#endDay')).toBeNull();
    });

    it('shows month and day options when import data is available', async () => {
      await createComponent();
      component.importData = 'a,b';
      fixture.detectChanges();
      expect(queryAll('#startMonth option').length).toBe(12);
      expect(queryAll('#endMonth option').length).toBe(12);
      expect(queryAll('#startDay option').length).toBe(31);
      expect(queryAll('#endDay option').length).toBe(31);
      expect(query('#startMonth option').textContent).toContain('January');
    });

    it('updates the start day options after the start month changes', async () => {
      await createComponent();
      component.importData = 'a,b';
      component.inputData.startMonth = 1;
      component.setStartMonth();
      fixture.detectChanges();
      expect(queryAll('#startDay option').length).toBe(28);
    });
  });

  describe('destroy', () => {
    it('stops tracking input data, data source and previous data after destroy', async () => {
      await createComponent();
      const input = component.inputData;
      fixture.destroy();
      weatherBinsService.inputData.next(makeInput({ fileName: 'other.csv' }));
      weatherBinsService.weatherDataSourceView.next('lookup');
      previousDataAvailable.next(PREVIOUS_DATE);
      expect(component.inputData).toBe(input);
      expect(component.weatherDataSourceView).toBe('file');
      expect(component.previousDataAvailable).toBeUndefined();
    });
  });
});
