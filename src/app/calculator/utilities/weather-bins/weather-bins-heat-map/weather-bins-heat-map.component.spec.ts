import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import * as Plotly from 'plotly.js-dist';
import { WeatherBinsHeatMapComponent } from './weather-bins-heat-map.component';
import { WeatherBinCase, WeatherBinsInput, WeatherBinsService } from '../weather-bins.service';
import { WindowRefService } from '../../../../indexedDb/window-ref.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeCase(lowerBound: number, upperBound: number): WeatherBinCase {
  return {
    caseName: `Bin ${lowerBound}`,
    field: 'Dry-bulb (C)',
    lowerBound,
    upperBound,
    caseParameters: [
      { field: 'RHum (%)', lowerBound: 0, upperBound: 50 },
      { field: 'RHum (%)', lowerBound: 50, upperBound: 100 },
    ],
    totalNumberOfDataPoints: 0,
  };
}

function makeHeatmapInput(): WeatherBinsInput {
  return {
    fileName: 'file.csv',
    startDay: 1,
    startMonth: 0,
    endDay: 31,
    endMonth: 11,
    cases: [makeCase(0, 10), makeCase(10, 20)],
    graphType: 'heatmap',
    binParameters: [
      { name: 'Dry-bulb (C)', range: 10, startingValue: 0, endValue: 20 },
      { name: 'RHum (%)', range: 50, startingValue: 0, endValue: 100 },
    ],
    heatMapHoursMatrix: [[1, 2], [3, 4]],
    multiBinDetails: { min: 1, max: 4 },
    totalDataPoints: 10,
  };
}

function makeBarInput(): WeatherBinsInput {
  return { ...makeHeatmapInput(), binParameters: [makeHeatmapInput().binParameters[0]], graphType: 'bar' };
}

describe('WeatherBinsHeatMapComponent', () => {
  let component: WeatherBinsHeatMapComponent;
  let fixture: ComponentFixture<WeatherBinsHeatMapComponent>;
  let weatherBinsService: WeatherBinsService;
  let newPlotSpy: jasmine.Spy;
  let purgeSpy: jasmine.Spy;

  const query = (selector: string) => fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WeatherBinsHeatMapComponent],
      providers: [
        WeatherBinsService,
        ConvertUnitsService,
        { provide: WindowRefService, useValue: {} as Partial<WindowRefService> },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    newPlotSpy = spyOn(Plotly, 'newPlot');
    purgeSpy = spyOn(Plotly, 'purge');
    weatherBinsService = TestBed.inject(WeatherBinsService);
  });

  function createComponent(input: WeatherBinsInput) {
    weatherBinsService.inputData.next(input);
    fixture = TestBed.createComponent(WeatherBinsHeatMapComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('plots the heat map on init and again after the initial resize delay', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      expect(newPlotSpy).toHaveBeenCalledTimes(1);
      tick(20);
      expect(newPlotSpy).toHaveBeenCalledTimes(2);
    }));
  });

  describe('chart data', () => {
    it('passes the hours matrix and bin range labels to the heat map', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      const [element, data] = newPlotSpy.calls.mostRecent().args;
      expect(element).toBe(query('#weatherBinsHeatMap'));
      expect(data[0].type).toBe('heatmap');
      expect(data[0].z).toEqual([[1, 2], [3, 4]]);
      expect(data[0].y).toEqual(['0 - 10', '10 - 20']);
      expect(data[0].x).toEqual(['0 - 50', '50 - 100']);
      expect(component.heatMap).toEqual({ data: [[1, 2], [3, 4]], yLabels: ['0 - 10', '10 - 20'], xlabels: ['0 - 50', '50 - 100'] });
    }));

    it('builds a tab-separated CSV string of the heat map', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      const lines = component.heatmapCSVstring.split(/\r?\n/);
      expect(lines[0]).toBe('\tRelative Humidity (%) 0 - 50\tRelative Humidity (%) 50 - 100');
      expect(lines[1]).toBe('Dry-bulb Temperature (C) 10 - 20\t3\t4');
      expect(lines[2]).toBe('Dry-bulb Temperature (C) 0 - 10\t1\t2');
    }));

    it('replots with new data when the service emits new input', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      const next = makeHeatmapInput();
      next.heatMapHoursMatrix = [[5, 6], [7, 8]];
      weatherBinsService.inputData.next(next);
      expect(newPlotSpy.calls.mostRecent().args[1][0].z).toEqual([[5, 6], [7, 8]]);
    }));

    it('purges the chart instead of plotting when there is only one bin parameter', fakeAsync(() => {
      createComponent(makeBarInput());
      tick(20);
      expect(newPlotSpy).not.toHaveBeenCalled();
      expect(purgeSpy).toHaveBeenCalled();
      expect(component.heatMap).toBeUndefined();
    }));
  });

  describe('getFontColor', () => {
    beforeEach(fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
    }));

    it('returns white for low values, black for high values and red for missing values', () => {
      expect(component.getFontColor(1)).toBe('white');
      expect(component.getFontColor(4)).toBe('black');
      expect(component.getFontColor(undefined)).toBe('red');
    });
  });

  describe('copySuccess', () => {
    it('shows the notification and hides it after five seconds', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      component.copySuccess();
      expect(component.showNotification).toBeTrue();
      expect(component.activateCheckmark).toBeTrue();
      tick(5000);
      expect(component.showNotification).toBeFalse();
      expect(component.activateCheckmark).toBeFalse();
    }));
  });

  describe('template visibility', () => {
    it('shows the copy controls once the heat map is built', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      fixture.detectChanges();
      expect(query('.btn-copy-table')).not.toBeNull();
      expect(query('.clipboard-notification')).not.toBeNull();
    }));

    it('keeps the copy controls hidden when there is no heat map data', fakeAsync(() => {
      createComponent(makeBarInput());
      tick(20);
      fixture.detectChanges();
      expect(query('.btn-copy-table')).toBeNull();
      expect(query('.clipboard-notification')).toBeNull();
    }));

    it('hides the copy controls after input changes to a single parameter', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      fixture.detectChanges();
      weatherBinsService.inputData.next(makeBarInput());
      fixture.detectChanges();
      expect(query('.btn-copy-table')).toBeNull();
    }));
  });

  describe('destroy', () => {
    it('stops replotting after destroy', fakeAsync(() => {
      createComponent(makeHeatmapInput());
      tick(20);
      newPlotSpy.calls.reset();
      fixture.destroy();
      weatherBinsService.inputData.next(makeHeatmapInput());
      expect(newPlotSpy).not.toHaveBeenCalled();
      discardPeriodicTasks();
    }));
  });
});
