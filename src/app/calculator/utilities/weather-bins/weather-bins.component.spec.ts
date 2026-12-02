import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { WeatherBinsComponent } from './weather-bins.component';
import { WeatherBinsInput, WeatherBinsService } from './weather-bins.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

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

describe('WeatherBinsComponent', () => {
  let component: WeatherBinsComponent;
  let fixture: ComponentFixture<WeatherBinsComponent>;
  let weatherBinsService: WeatherBinsService;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  const query = (selector: string) => fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [WeatherBinsComponent],
      providers: [
        WeatherBinsService,
        ConvertUnitsService,
        { provide: SettingsDbService, useValue: { globalSettings: MOCK_SETTINGS } as Partial<SettingsDbService> },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    weatherBinsService = TestBed.inject(WeatherBinsService);
    fixture = TestBed.createComponent(WeatherBinsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('sends the weather bins analytics event', () => {
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-weather-bins');
    });

    it('assigns global settings', () => {
      expect(component.settings).toBe(MOCK_SETTINGS);
    });

    it('assigns the current input data and data source view from the service', () => {
      expect(component.weatherBinsInput).toBe(weatherBinsService.inputData.getValue());
      expect(component.weatherDataSourceView).toBe('lookup');
    });
  });

  describe('inputData observer', () => {
    it('updates weatherBinsInput when the service emits new input data', () => {
      const input = makeInput({ totalDataPoints: 5 });
      weatherBinsService.inputData.next(input);
      expect(component.weatherBinsInput).toBe(input);
    });
  });

  describe('user actions', () => {
    it('setWeatherDataSource updates the view and pushes it to the service', () => {
      component.setWeatherDataSource('file');
      expect(component.weatherDataSourceView).toBe('file');
      expect(weatherBinsService.weatherDataSourceView.getValue()).toBe('file');
    });

    it('setTab changes the selected tab', () => {
      component.setTab('help');
      expect(component.tabSelect).toBe('help');
    });

    it('setSmallScreenTab changes the small screen tab', () => {
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('template visibility', () => {
    it('shows help and hides results content when the help tab is selected', () => {
      component.setTab('help');
      weatherBinsService.inputData.next(makeInput({ totalDataPoints: 0 }));
      fixture.detectChanges();
      expect(query('app-weather-bins-help')).not.toBeNull();
      expect(query('.alert-warning')).toBeNull();
    });

    it('hides help when the results tab is selected', () => {
      expect(query('app-weather-bins-help')).toBeNull();
    });

    it('shows the no-data warning and no charts when there are no data points', () => {
      expect(query('.alert-warning')).not.toBeNull();
      expect(query('.alert-warning').textContent).toContain('Add weather data from ZIP code lookup or file.');
      expect(query('app-weather-bins-bar-chart')).toBeNull();
      expect(query('app-weather-bins-table')).toBeNull();
      expect(query('app-weather-bins-heat-map')).toBeNull();
    });

    it('shows the bar chart and table when there are data points and graphType is bar', () => {
      weatherBinsService.inputData.next(makeInput({ totalDataPoints: 10, graphType: 'bar' }));
      fixture.detectChanges();
      expect(query('.alert-warning')).toBeNull();
      expect(query('app-weather-bins-bar-chart')).not.toBeNull();
      expect(query('app-weather-bins-table')).not.toBeNull();
      expect(query('app-weather-bins-heat-map')).toBeNull();
    });

    it('shows only the heat map when there are data points and graphType is heatmap', () => {
      weatherBinsService.inputData.next(makeInput({ totalDataPoints: 10, graphType: 'heatmap' }));
      fixture.detectChanges();
      expect(query('app-weather-bins-heat-map')).not.toBeNull();
      expect(query('app-weather-bins-bar-chart')).toBeNull();
      expect(query('app-weather-bins-table')).toBeNull();
    });

    it('shows no chart and no warning when there are data points but no graph type', () => {
      weatherBinsService.inputData.next(makeInput({ totalDataPoints: 10, graphType: undefined }));
      fixture.detectChanges();
      expect(query('.alert-warning')).toBeNull();
      expect(query('app-weather-bins-bar-chart')).toBeNull();
      expect(query('app-weather-bins-table')).toBeNull();
      expect(query('app-weather-bins-heat-map')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops updating weatherBinsInput after destroy', () => {
      const before = component.weatherBinsInput;
      fixture.destroy();
      weatherBinsService.inputData.next(makeInput({ totalDataPoints: 99 }));
      expect(component.weatherBinsInput).toBe(before);
    });
  });
});
