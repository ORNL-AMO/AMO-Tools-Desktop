import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PlotlyService } from 'angular-plotly.js';
import { EnrichmentGraphComponent } from './enrichment-graph.component';
import { O2EnrichmentService } from '../o2-enrichment.service';
import { O2EnrichmentFormService } from '../o2-enrichment-form.service';
import { PhastService } from '../../../../phast/phast.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { EnrichmentInput, EnrichmentInputData, EnrichmentOutput, RawO2Output } from '../../../../shared/models/phast/o2Enrichment';

function makeInputData(name: string, isBaseline: boolean, overrides: Partial<EnrichmentInputData> = {}): EnrichmentInputData {
  return {
    name: name,
    isBaseline: isBaseline,
    operatingHours: 8640,
    o2CombAir: isBaseline ? 21 : 30,
    flueGasTemp: 1800,
    o2FlueGas: 5,
    combAirTemp: 100,
    fuelConsumption: 10,
    fuelCost: 3.99,
    ...overrides,
  };
}

function makeOutput(fuelSavings: number): EnrichmentOutput {
  return { outputData: { availableHeatInput: 45, annualFuelCost: 1000, fuelConsumption: 10, fuelSavings: fuelSavings } };
}

const RAW_OUTPUT: RawO2Output = { availableHeatInput: 45, availableHeatEnriched: 55, fuelConsumptionEnriched: 8, fuelSavingsEnriched: 20 };

describe('EnrichmentGraphComponent', () => {
  let component: EnrichmentGraphComponent;
  let fixture: ComponentFixture<EnrichmentGraphComponent>;
  let service: O2EnrichmentService;
  let phastSpy: jasmine.SpyObj<PhastService>;
  let plotlySpy: jasmine.SpyObj<PlotlyService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  // Data summary rows after the header row.
  function summaryRows(): Array<Array<string>> {
    return Array.from(fixture.nativeElement.querySelectorAll('.data-summary tr')).slice(1)
      .map((row: HTMLElement) => Array.from(row.querySelectorAll('td')).map((cell: HTMLElement) => cell.textContent.replace(/\s+/g, ' ').trim()));
  }

  function headerText(): string {
    return fixture.nativeElement.querySelector('.data-summary tr').textContent.replace(/\s+/g, '');
  }

  function axisOptionTexts(container: HTMLElement): Array<string> {
    return Array.from(container.querySelectorAll('option')).map((option: HTMLElement) => option.textContent.trim());
  }

  function lastPlottedTraceNames(): Array<string> {
    const calls = plotlySpy.newPlot.calls;
    return (calls.mostRecent().args[1] as Array<any>).map(trace => trace.name);
  }

  function lastUpdatedTraces(): Array<any> {
    return plotlySpy.update.calls.mostRecent().args[1] as Array<any>;
  }

  function createComponent(unitsOfMeasure: string = 'Imperial'): void {
    fixture = TestBed.createComponent(EnrichmentGraphComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: unitsOfMeasure } as Settings);
    fixture.detectChanges();
  }

  function setScenario(inputs: Array<EnrichmentInput>, outputs: Array<EnrichmentOutput>): void {
    service.enrichmentOutputs.next(outputs);
    service.enrichmentInputs.next(inputs);
  }

  beforeEach(async () => {
    phastSpy = jasmine.createSpyObj('PhastService', ['o2Enrichment']);
    phastSpy.o2Enrichment.and.returnValue(RAW_OUTPUT);
    plotlySpy = jasmine.createSpyObj('PlotlyService', ['newPlot', 'update']);
    plotlySpy.newPlot.and.returnValue(Promise.resolve({ on: jasmine.createSpy('on') }) as any);

    await TestBed.configureTestingModule({
      declarations: [EnrichmentGraphComponent],
      imports: [FormsModule],
      providers: [
        O2EnrichmentService,
        O2EnrichmentFormService,
        ConvertUnitsService,
        { provide: PhastService, useValue: phastSpy },
        { provide: PlotlyService, useValue: plotlySpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(O2EnrichmentService);
    service.enrichmentOutputs.next([makeOutput(0), makeOutput(15.25)]);
    service.enrichmentInputs.next([
      { inputData: makeInputData('Baseline', true) },
      { inputData: makeInputData('Enriched', false) },
    ]);
  });

  describe('initialization', () => {
    it('builds the axis options with the imperial temperature unit', () => {
      createComponent('Imperial');
      expect(component.selectedAxisOptions.map(option => option.value)).toEqual([0, 1, 2, 3]);
      expect(component.selectedAxisOptions[1].display).toBe('Combustion Air Preheat Temperature &#8457;');
    });

    it('builds the axis options with the metric temperature unit', () => {
      createComponent('Metric');
      expect(component.selectedAxisOptions[2].display).toBe('Flue Gas Temperature &#8451;');
    });

    it('plots a line and point trace per input into the panel chart', () => {
      createComponent();
      expect(plotlySpy.newPlot).toHaveBeenCalled();
      expect(plotlySpy.newPlot.calls.mostRecent().args[0] as HTMLElement).toBe(query('#tabPanelDiv'));
      expect(lastPlottedTraceNames()).toEqual(['Baseline', '', 'Enriched', '']);
    });

    it('plots the baseline line in black and the fuel savings for each point', () => {
      createComponent();
      const traces = plotlySpy.newPlot.calls.mostRecent().args[1] as Array<any>;
      expect(traces[0].line.color).toBe('#000');
      expect(traces[1].y).toEqual([0]);
      expect(traces[3].x).toEqual([30]);
      expect(traces[3].y).toEqual([15.25]);
    });

    it('computes the graph data for each input on the O2 in air axis', () => {
      createComponent();
      const traces = plotlySpy.newPlot.calls.mostRecent().args[1] as Array<any>;
      expect(traces[0].x[0]).toBe(21);
      expect(traces[0].y[0]).toBe(20);
      expect(traces[0].x[traces[0].x.length - 1]).toBe(100);
    });

    it('stores the chart and selected points in the service', () => {
      createComponent();
      expect(service.enrichmentChart.getValue()).toBe(component.enrichmentChart);
      expect(service.selectedDataPoints.getValue()).toBe(component.selectedDataPoints);
      expect(component.enrichmentChart.inputCount).toBe(2);
    });
  });

  describe('observers', () => {
    it('updates the chart when inputs change', () => {
      createComponent();
      plotlySpy.update.calls.reset();
      setScenario([
        { inputData: makeInputData('Baseline', true) },
        { inputData: makeInputData('Renamed', false, { o2CombAir: 40 }) },
      ], [makeOutput(0), makeOutput(18)]);
      expect(plotlySpy.update).toHaveBeenCalledTimes(1);
      expect(lastUpdatedTraces().map(trace => trace.name)).toEqual(['Baseline', '', 'Renamed', '']);
      expect(lastUpdatedTraces()[3].x).toEqual([40]);
      expect(component.selectedDataPoints[1].pointY).toBe(18);
    });

    it('adds traces and points when a modification is added to the baseline', () => {
      setScenario([{ inputData: makeInputData('Baseline', true) }], [makeOutput(0)]);
      createComponent();
      setScenario([
        { inputData: makeInputData('Baseline', true) },
        { inputData: makeInputData('Enriched', false) },
      ], [makeOutput(0), makeOutput(15)]);
      expect(lastUpdatedTraces().map(trace => trace.name)).toEqual(['Baseline', '', 'Enriched', '']);
      expect(component.selectedDataPoints.map(point => point.name)).toEqual(['Baseline', 'Enriched']);
    });

    it('re-renders the chart after a reset', () => {
      createComponent();
      plotlySpy.newPlot.calls.reset();
      service.resetData.next(true);
      setScenario([{ inputData: makeInputData('Baseline', true) }], [makeOutput(0)]);
      expect(plotlySpy.newPlot).toHaveBeenCalledTimes(1);
      expect(lastPlottedTraceNames()).toEqual(['Baseline', '']);
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('setAxisAndUpdate replots against the selected axis with autorange', () => {
      component.selectedAxis = 1;
      component.setAxisAndUpdate();
      const traces = lastUpdatedTraces();
      expect(traces[0].x[0]).toBe(50);
      expect(traces[3].x).toEqual([100]);
      const layout = plotlySpy.update.calls.mostRecent().args[2];
      expect(layout.xaxis.autorange).toBeTrue();
      expect(layout.xaxis.range).toEqual([]);
    });

    it('toggleGrid flips the grid lines and updates the chart', () => {
      component.toggleGrid();
      const layout = plotlySpy.update.calls.mostRecent().args[2];
      expect(layout.xaxis.showgrid).toBeFalse();
      expect(layout.yaxis.showgrid).toBeFalse();
    });

    it('expandChart renders into the expanded chart', fakeAsync(() => {
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      expect(plotlySpy.newPlot.calls.mostRecent().args[0] as HTMLElement).toBe(query('#expandedChartDiv'));
    }));

    it('escape collapses the expanded chart back into the panel', fakeAsync(() => {
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      fixture.detectChanges();
      tick(100);
      expect(component.expanded).toBeFalse();
      expect(plotlySpy.newPlot.calls.mostRecent().args[0] as HTMLElement).toBe(query('#tabPanelDiv'));
    }));
  });

  describe('template visibility', () => {
    it('shows the panel controls and hides the expanded view by default', () => {
      createComponent();
      expect(query('.fa-expand')).not.toBeNull();
      expect(query('.fa-compress')).toBeNull();
      expect(query('#expandedChartDiv')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('app-simple-tooltip').length).toBe(2);
    });

    it('shows the expanded view and hides the expand button when expanded', fakeAsync(() => {
      createComponent();
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      expect(query('.fa-expand')).toBeNull();
      expect(query('.fa-compress')).not.toBeNull();
      expect(query('#expandedChartDiv')).not.toBeNull();
      expect(fixture.nativeElement.querySelectorAll('app-simple-tooltip').length).toBe(2);
      expect(fixture.nativeElement.querySelectorAll('select').length).toBe(2);
    }));

    it('renders one axis option per axis', () => {
      createComponent();
      expect(axisOptionTexts(query('.tab-panel-background'))).toEqual([
        'O2 in Combustion Air (%)',
        'Combustion Air Preheat Temperature ℉',
        'Flue Gas Temperature ℉',
        'O2 in Flue Gases (%)',
      ]);
    });

    it('shows the imperial temperature units in the summary header', () => {
      createComponent('Imperial');
      expect(headerText()).toContain('CombustionTemp(℉)');
      expect(headerText()).toContain('FuelTemp(℉)');
      expect(headerText()).not.toContain('℃');
    });

    it('shows the metric temperature units in the summary header', () => {
      createComponent('Metric');
      expect(headerText()).toContain('CombustionTemp(℃)');
      expect(headerText()).toContain('FuelTemp(℃)');
      expect(headerText()).not.toContain('℉');
    });

    it('renders one summary row per point, with dashes for zero savings', () => {
      createComponent();
      expect(summaryRows()).toEqual([
        ['Baseline', '21', '— —', '100', '5', '1,800'],
        ['Enriched', '30', '15.3', '100', '5', '1,800'],
      ]);
    });

    it('renders a summary row for an added point', () => {
      setScenario([{ inputData: makeInputData('Baseline', true) }], [makeOutput(0)]);
      createComponent();
      expect(summaryRows().map(row => row[0])).toEqual(['Baseline']);
      setScenario([
        { inputData: makeInputData('Baseline', true) },
        { inputData: makeInputData('Enriched', false) },
      ], [makeOutput(0), makeOutput(15)]);
      fixture.detectChanges();
      expect(summaryRows().map(row => row[0])).toEqual(['Baseline', 'Enriched']);
    });
  });

  describe('destroy', () => {
    it('stops updating the chart after destroy', () => {
      createComponent();
      fixture.destroy();
      plotlySpy.update.calls.reset();
      plotlySpy.newPlot.calls.reset();
      setScenario([{ inputData: makeInputData('Baseline', true) }], [makeOutput(0)]);
      expect(plotlySpy.update).not.toHaveBeenCalled();
      expect(plotlySpy.newPlot).not.toHaveBeenCalled();
    });
  });
});
