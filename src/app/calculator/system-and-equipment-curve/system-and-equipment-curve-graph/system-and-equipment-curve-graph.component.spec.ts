import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { PlotlyService } from 'angular-plotly.js';
import { SystemAndEquipmentCurveGraphComponent } from './system-and-equipment-curve-graph.component';
import { SystemAndEquipmentCurveGraphService, SystemCurveDataPoint } from './system-and-equipment-curve-graph.service';
import { SystemAndEquipmentCurveService } from '../system-and-equipment-curve.service';
import { RegressionEquationsService } from '../regression-equations.service';
import { CurveDataService } from '../curve-data.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../shared/models/settings';

@Pipe({ name: 'settingsLabel', standalone: false })
class StubSettingsLabelPipe implements PipeTransform {
  transform(value: string): string {
    return `label-${value}`;
  }
}

const EMPTY = '— —';

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    unitsOfMeasure: 'Imperial',
    distanceMeasurement: 'ft',
    flowMeasurement: 'gpm',
    powerMeasurement: 'hp',
    fanPressureMeasurement: 'inH2o',
    fanFlowRate: 'ft3/min',
    fanPowerMeasurement: 'hp',
    ...overrides,
  } as Settings;
}

type CurveServiceMock = { [key: string]: any };

function makeCurveService(): CurveServiceMock {
  return {
    systemCurveCollapsed: new BehaviorSubject<string>('closed'),
    equipmentCurveCollapsed: new BehaviorSubject<string>('closed'),
    equipmentInputs: new BehaviorSubject<any>(undefined),
    pumpModificationCollapsed: new BehaviorSubject<string>('closed'),
    fanModificationCollapsed: new BehaviorSubject<string>('closed'),
    updateGraph: new BehaviorSubject<boolean>(false),
    pumpSystemCurveData: new BehaviorSubject<any>({ specificGravity: 1 }),
    fanSystemCurveData: new BehaviorSubject<any>({ compressibilityFactor: 0.99 }),
    modificationEquipment: new BehaviorSubject<any>(undefined),
    systemCurveRegressionData: undefined,
    baselineEquipmentCurveDataPairs: undefined,
    modifiedEquipmentCurveDataPairs: undefined,
    baselinePowerDataPairs: undefined,
    modificationPowerDataPairs: undefined,
  };
}

function makePoint(overrides: Partial<SystemCurveDataPoint> = {}): SystemCurveDataPoint {
  return {
    x: 150,
    y: 250,
    fluidPower: 120,
    efficiency: 75.25,
    power: 130,
    pointColor: '#111',
    pointOutlineColor: '#222',
    id: 'point',
    isUserPoint: true,
    ...overrides,
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('SystemAndEquipmentCurveGraphComponent', () => {
  let component: SystemAndEquipmentCurveGraphComponent;
  let fixture: ComponentFixture<SystemAndEquipmentCurveGraphComponent>;
  let curveService: CurveServiceMock;
  let curveDataService: { generateExample: BehaviorSubject<boolean>, resetForms: BehaviorSubject<boolean> };
  let regressionSpy: jasmine.SpyObj<RegressionEquationsService>;
  let plotlySpy: jasmine.SpyObj<PlotlyService>;
  let graphService: SystemAndEquipmentCurveGraphService;

  function createComponent(equipmentType: string = 'pump', settings: Settings = makeSettings()): void {
    fixture = TestBed.createComponent(SystemAndEquipmentCurveGraphComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('equipmentType', equipmentType);
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function plotCalls(): Array<{ elementId: string, data: Array<any>, layout: any }> {
    return plotlySpy.newPlot.calls.allArgs().map(args => ({
      elementId: (args[0] as HTMLElement).id,
      data: args[1] as Array<any>,
      layout: args[2],
    }));
  }

  function lastPlotFor(elementId: string): { elementId: string, data: Array<any>, layout: any } {
    return plotCalls().filter(call => call.elementId === elementId).pop();
  }

  function summaryRows(): Array<HTMLTableRowElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.data-summary tbody tr'))
      .filter((row: HTMLTableRowElement) => row.querySelector('td')) as Array<HTMLTableRowElement>;
  }

  function summaryHeaders(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.data-summary tr th'))
      .map((th: HTMLElement) => normalize(th.textContent));
  }

  function copyRows(): Array<HTMLTableRowElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.hidden-copy-table tbody tr'))
      .filter((row: HTMLTableRowElement) => row.querySelector('td')) as Array<HTMLTableRowElement>;
  }

  function copyHeaders(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.hidden-copy-table tr th'))
      .map((th: HTMLElement) => normalize(th.textContent));
  }

  function cellTexts(row: HTMLTableRowElement): Array<string> {
    return Array.from(row.querySelectorAll('td')).map(td => normalize(td.textContent));
  }

  function setRows(points: Array<SystemCurveDataPoint>, defaultPointCount: number = 0): void {
    component.selectedDataPoints = points;
    component.defaultPointCount = defaultPointCount;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    curveService = makeCurveService();
    curveDataService = {
      generateExample: new BehaviorSubject<boolean>(false),
      resetForms: new BehaviorSubject<boolean>(false),
    };
    regressionSpy = jasmine.createSpyObj('RegressionEquationsService', ['getPumpFluidPower', 'getFanFluidPower']);
    regressionSpy.getPumpFluidPower.and.returnValue(55);
    regressionSpy.getFanFluidPower.and.returnValue(66);
    plotlySpy = jasmine.createSpyObj('PlotlyService', ['newPlot']);
    plotlySpy.newPlot.and.callFake(() => Promise.resolve({ on: () => { } } as any));

    await TestBed.configureTestingModule({
      declarations: [SystemAndEquipmentCurveGraphComponent, StubSettingsLabelPipe],
      providers: [
        SystemAndEquipmentCurveGraphService,
        ConvertUnitsService,
        { provide: SystemAndEquipmentCurveService, useValue: curveService },
        { provide: RegressionEquationsService, useValue: regressionSpy },
        { provide: CurveDataService, useValue: curveDataService },
        { provide: PlotlyService, useValue: plotlySpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    graphService = TestBed.inject(SystemAndEquipmentCurveGraphService);
    spyOn(graphService, 'getDisplayUnit').and.callFake((unit: string) => `u-${unit}`);
  });

  describe('initialization', () => {
    it('sets head units for pump equipment', () => {
      createComponent('pump');
      expect(component.yName).toBe('Head');
      expect(component.yUnits).toBe('u-ft');
      expect(component.xUnits).toBe('u-gpm');
      expect(component.powerUnits).toBe('u-hp');
      expect(component.imperialFanPrecision).toBeUndefined();
    });

    it('sets pressure units and imperial precision for imperial fan equipment', () => {
      createComponent('fan');
      expect(component.yName).toBe('Pressure');
      expect(component.yUnits).toBe('u-inH2o');
      expect(component.xUnits).toBe('u-ft3/min');
      expect(component.imperialFanPrecision).toBe('.2f');
    });

    it('leaves imperial precision unset for metric fan equipment', () => {
      createComponent('fan', makeSettings({ unitsOfMeasure: 'Metric' }));
      expect(component.imperialFanPrecision).toBeUndefined();
    });

    it('plots the system chart and power chart into the panel divs', () => {
      createComponent();
      expect(plotCalls().map(call => call.elementId)).toEqual(['systemPanelChartDiv', 'powerChartPanelDiv']);
      expect(component.displayPowerChart).toBeTrue();
    });

    it('passes the axis titles for the equipment type', () => {
      createComponent('pump');
      const system = lastPlotFor('systemPanelChartDiv');
      const power = lastPlotFor('powerChartPanelDiv');
      expect(system.layout.yaxis.title.text).toBe('Head (u-ft)');
      expect(system.layout.xaxis.title.text).toBe('Flow (u-gpm)');
      expect(power.layout.yaxis.title.text).toBe('Power (u-hp)');
    });

    it('passes empty traces when no curves are shown', () => {
      createComponent();
      const system = lastPlotFor('systemPanelChartDiv');
      expect(system.data.length).toBe(5);
      expect(system.data[0].x).toEqual([]);
      expect(system.data[0].y).toEqual([]);
    });
  });

  describe('chart data', () => {
    it('passes system curve coordinates when the system curve is open', () => {
      curveService.systemCurveCollapsed.next('open');
      curveService.systemCurveRegressionData = [{ x: 10, y: 20, fluidPower: 1 }, { x: 150, y: 200, fluidPower: 3 }];
      createComponent('pump');
      const trace = lastPlotFor('systemPanelChartDiv').data[0];
      expect(trace.x).toEqual([10, 150]);
      expect(trace.y).toEqual([20, 200]);
      expect(trace.customdata).toEqual(['System Curve Head: 20 u-ft', 'System Curve Head: 200 u-ft']);
    });

    it('passes baseline and modification curves when equipment and modification are shown', () => {
      curveService.equipmentCurveCollapsed.next('open');
      curveService.equipmentInputs.next({});
      curveService.pumpModificationCollapsed.next('open');
      curveService.baselineEquipmentCurveDataPairs = [{ x: 10, y: 30 }];
      curveService.modifiedEquipmentCurveDataPairs = [{ x: 20, y: 40 }];
      createComponent('pump');
      const data = lastPlotFor('systemPanelChartDiv').data;
      expect(data[1].x).toEqual([10]);
      expect(data[1].y).toEqual([30]);
      expect(data[3].x).toEqual([20]);
      expect(data[3].y).toEqual([40]);
    });

    it('passes an empty modification curve when the modification is collapsed', () => {
      curveService.equipmentCurveCollapsed.next('open');
      curveService.equipmentInputs.next({});
      curveService.baselineEquipmentCurveDataPairs = [{ x: 10, y: 30 }];
      curveService.modifiedEquipmentCurveDataPairs = [{ x: 20, y: 40 }];
      createComponent('pump');
      const data = lastPlotFor('systemPanelChartDiv').data;
      expect(data[1].x).toEqual([10]);
      expect(data[3].x).toEqual([]);
    });

    it('passes rounded power lines to the power chart', () => {
      curveService.equipmentCurveCollapsed.next('open');
      curveService.equipmentInputs.next({});
      curveService.pumpModificationCollapsed.next('open');
      curveService.baselinePowerDataPairs = [{ x: 10.04, y: 5.54 }, { x: 150.4, y: 120.6 }];
      curveService.modificationPowerDataPairs = [{ x: 20, y: 7.25 }];
      createComponent('pump');
      const data = lastPlotFor('powerChartPanelDiv').data;
      expect(data[0].x).toEqual([10, 150]);
      expect(data[0].y).toEqual([5.5, 121]);
      expect(data[1].x).toEqual([20]);
      expect(data[1].hovertemplate).toBe('Modification Power %{y} u-hp');
    });

    it('passes an empty modification power line when the modification is collapsed', () => {
      curveService.baselinePowerDataPairs = [{ x: 10, y: 5 }];
      curveService.modificationPowerDataPairs = [{ x: 20, y: 7 }];
      createComponent('pump');
      expect(lastPlotFor('powerChartPanelDiv').data[1].x).toEqual([]);
    });

    it('adds baseline and modification intersection points as default data points', () => {
      curveService.systemCurveCollapsed.next('open');
      curveService.equipmentCurveCollapsed.next('open');
      curveService.equipmentInputs.next({});
      curveService.pumpModificationCollapsed.next('open');
      curveService.systemCurveRegressionData = [{ x: 10, y: 20 }];
      curveService.baselineEquipmentCurveDataPairs = [{ x: 10, y: 30 }];
      curveService.modifiedEquipmentCurveDataPairs = [{ x: 20, y: 40 }];
      spyOn(graphService, 'getBaselineIntersectionPoint').and.returnValue({ x: 50, y: 60, efficiency: 70, power: 80 });
      spyOn(graphService, 'calculateModificationIntersectionPoint').and.returnValue({ x: 55, y: 65, efficiency: 72, power: 82 });
      createComponent('pump');

      const data = lastPlotFor('systemPanelChartDiv').data;
      expect(data[2].x).toEqual([50]);
      expect(data[4].x).toEqual([55]);
      expect(component.defaultPointCount).toBe(2);
      expect(regressionSpy.getPumpFluidPower).toHaveBeenCalledWith(60, 50, 1, component.settings);
      expect(component.selectedDataPoints.map(point => point.x)).toEqual([50, 55]);
    });

    it('passes a trace for each user data point', () => {
      createComponent();
      component.selectedDataPoints = [makePoint({ x: 12, y: 34, pointColor: '#abc' })];
      plotlySpy.newPlot.calls.reset();
      component.newPlot();
      const data = lastPlotFor('systemPanelChartDiv').data;
      expect(data.length).toBe(6);
      expect(data[5].x).toEqual([12]);
      expect(data[5].y).toEqual([34]);
      expect(data[5].marker.color).toBe('#abc');
    });

    it('flips grid lines on both charts when grid is toggled', () => {
      createComponent();
      plotlySpy.newPlot.calls.reset();
      component.toggleGrid();
      expect(lastPlotFor('systemPanelChartDiv').layout.xaxis.showgrid).toBeFalse();
      expect(lastPlotFor('systemPanelChartDiv').layout.yaxis.showgrid).toBeFalse();
      expect(lastPlotFor('powerChartPanelDiv').layout.xaxis.showgrid).toBeFalse();
      expect(lastPlotFor('powerChartPanelDiv').layout.yaxis.showgrid).toBeFalse();
    });
  });

  describe('hover data', () => {
    it('builds hover data from the traces at the hovered index', () => {
      createComponent();
      component.curveEquipmentChart.data[component.traces.baseline].x = [10, 20];
      component.curveEquipmentChart.data[component.traces.baseline].y = [30, 40];
      component.curveEquipmentChart.data[component.traces.system].x = [11, 21];
      component.curveEquipmentChart.data[component.traces.system].y = [31, 41];
      component.powerChart.data[0].y = [5, 6];
      component.fluidPowerData = { baseline: [100, 200], modification: [300, 400] };

      component.buildHoverGroupData({ points: [{ pointIndex: 1, curveNumber: component.traces.baseline }] });

      expect(component.currentHoverData.baseline.x).toBe(20);
      expect(component.currentHoverData.baseline.y).toBe(40);
      expect(component.currentHoverData.baseline.fluidPower).toBe(200);
      expect(component.currentHoverData.modification.x).toBeUndefined();
      expect(component.currentHoverData.system.x).toBe(21);
      expect(component.currentHoverData.baselinePower).toBe(6);
      expect(component.currentHoverData.modificationPower).toBeUndefined();
    });

    it('resets hover data', () => {
      createComponent();
      component.currentHoverData.baseline.x = 99;
      component.resetHoverData();
      expect(component.currentHoverData.baseline.x).toBe(0);
    });
  });

  describe('user actions', () => {
    it('adds a user data point when the chart is clicked', () => {
      createComponent();
      component.fluidPowerData = { baseline: [77], modification: [] };
      spyOn(graphService, 'getSelectedDataPointEfficiency').and.callFake((point: SystemCurveDataPoint) => ({ ...point, efficiency: 50, power: 60 }));

      component.createDataPoint({ points: [{ pointIndex: 0, curveNumber: component.traces.baseline, x: 123.4, y: 45.67 }] });

      expect(graphService.getSelectedDataPointEfficiency).toHaveBeenCalledWith(jasmine.objectContaining({ x: 123, y: 45.7, fluidPower: 77 }), 'pump', component.settings, false);
      expect(component.selectedDataPoints.length).toBe(1);
      expect(lastPlotFor('systemPanelChartDiv').data[5].x).toEqual([123]);
      expect(graphService.selectedDataPoints.getValue().length).toBe(1);
    });

    it('marks clicks on the modification curve as modification points', () => {
      createComponent();
      component.fluidPowerData = { baseline: [], modification: [88] };
      spyOn(graphService, 'getSelectedDataPointEfficiency').and.callFake((point: SystemCurveDataPoint) => point);

      component.createDataPoint({ points: [{ pointIndex: 0, curveNumber: component.traces.modification, x: 10, y: 20 }] });

      expect(graphService.getSelectedDataPointEfficiency).toHaveBeenCalledWith(jasmine.objectContaining({ fluidPower: 88 }), 'pump', component.settings, true);
    });

    it('deletes a user data point', () => {
      createComponent();
      const first = makePoint({ id: 'a' });
      const second = makePoint({ id: 'b' });
      setRows([first, second]);
      plotlySpy.newPlot.calls.reset();

      component.deleteDataPoint(first);
      fixture.detectChanges();

      expect(component.selectedDataPoints).toEqual([second]);
      expect(summaryRows().length).toBe(1);
      expect(lastPlotFor('systemPanelChartDiv').data.length).toBe(6);
    });

    it('does not delete a point that is not a user point', () => {
      createComponent();
      const point = makePoint({ isUserPoint: false });
      setRows([point]);
      component.deleteDataPoint(point);
      expect(component.selectedDataPoints).toEqual([point]);
    });

    it('copies the hidden table text for export', () => {
      createComponent();
      setRows([makePoint()]);
      component.updateTableString();
      expect(component.dataSummaryTableString).toEqual(jasmine.any(String));
    });

    it('shows a tooltip after hovering a button', fakeAsync(() => {
      createComponent();
      component.initTooltip('btnGridLines');
      tick(200);
      expect(component.displayGridLinesTooltip).toBeTrue();
      component.hideTooltip('btnGridLines');
      expect(component.displayGridLinesTooltip).toBeFalse();
    }));
  });

  describe('expand and collapse', () => {
    it('shows only the expand controls when nothing is expanded', () => {
      createComponent();
      expect(query('.fa-compress')).toBeNull();
      expect(query('#expandedSystemChartDiv')).toBeNull();
      expect(query('#expandedPowerChartDiv')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('.fa-expand').length).toBe(2);
    });

    it('expands the system chart and plots into the expanded div', fakeAsync(() => {
      createComponent();
      component.expandChart();
      fixture.detectChanges();
      plotlySpy.newPlot.calls.reset();
      tick(100);

      expect(query('#expandedSystemChartDiv')).not.toBeNull();
      expect(query('#expandedPowerChartDiv')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('.fa-compress').length).toBe(1);
      expect(plotCalls().map(call => call.elementId)).toEqual(['expandedSystemChartDiv', 'powerChartPanelDiv']);
    }));

    it('hides the system expand buttons while the system chart is expanded', fakeAsync(() => {
      createComponent();
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      const expandButtons = Array.from(fixture.nativeElement.querySelectorAll('.fa-expand')) as Array<HTMLElement>;
      expect(expandButtons.length).toBe(1);
      expect(expandButtons[0].closest('.tab-panel-background').querySelector('#powerChartPanelDiv')).not.toBeNull();
    }));

    it('expands the power chart and plots into the expanded power div', fakeAsync(() => {
      createComponent();
      component.expandChart('power');
      fixture.detectChanges();
      plotlySpy.newPlot.calls.reset();
      tick(100);

      expect(query('#expandedPowerChartDiv')).not.toBeNull();
      expect(query('#expandedSystemChartDiv')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('.fa-compress').length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('.fa-expand').length).toBe(1);
      expect(plotCalls().map(call => call.elementId)).toEqual(['systemPanelChartDiv', 'expandedPowerChartDiv']);
    }));

    it('shows both collapse buttons when both charts are expanded', fakeAsync(() => {
      createComponent();
      component.expandChart();
      component.expandChart('power');
      fixture.detectChanges();
      tick(100);
      expect(fixture.nativeElement.querySelectorAll('.fa-compress').length).toBe(2);
      expect(fixture.nativeElement.querySelectorAll('.fa-expand').length).toBe(0);
    }));

    it('contracts the system chart back to the panel div', fakeAsync(() => {
      createComponent();
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      component.contractChart();
      fixture.detectChanges();
      plotlySpy.newPlot.calls.reset();
      tick(100);

      expect(query('#expandedSystemChartDiv')).toBeNull();
      expect(query('.fa-compress')).toBeNull();
      expect(plotCalls().map(call => call.elementId)).toEqual(['systemPanelChartDiv', 'powerChartPanelDiv']);
    }));

    it('contracts the power chart back to the panel div', fakeAsync(() => {
      createComponent();
      component.expandChart('power');
      fixture.detectChanges();
      tick(100);
      component.contractChart('power');
      fixture.detectChanges();
      tick(100);
      expect(query('#expandedPowerChartDiv')).toBeNull();
      expect(component.powerExpanded).toBeFalse();
    }));

    it('contracts the expanded system chart on Escape', fakeAsync(() => {
      createComponent();
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      fixture.detectChanges();
      tick(100);
      expect(component.expanded).toBeFalse();
      expect(query('#expandedSystemChartDiv')).toBeNull();
    }));

    it('hides the power chart controls when the power chart is not displayed', () => {
      createComponent();
      component.displayPowerChart = false;
      fixture.detectChanges();
      const powerSection = query('#powerChartPanelDiv').parentElement;
      expect(powerSection.querySelector('.fa-bar-chart')).toBeNull();
      expect(powerSection.querySelector('.fa-expand')).toBeNull();
    });

    it('shows the power chart controls when the power chart is displayed', () => {
      createComponent();
      const powerSection = query('#powerChartPanelDiv').parentElement;
      expect(powerSection.querySelector('.fa-bar-chart')).not.toBeNull();
      expect(powerSection.querySelector('.fa-expand')).not.toBeNull();
    });
  });

  describe('data summary table', () => {
    it('shows pump headers', () => {
      createComponent('pump');
      expect(summaryHeaders()).toEqual([
        'Key', 'Flow ( label-gpm )', 'Head ( label-ft )', 'Fluid Power ( label-hp )', 'Efficiency (%)', 'Power ( label-hp )', '',
      ]);
    });

    it('shows fan headers', () => {
      createComponent('fan');
      expect(summaryHeaders()).toEqual([
        'Key', 'Flow ( label-ft3/min )', 'Pressure ( label-inH2o )', 'Fluid Power ( label-hp )', 'Efficiency (%)', 'Power ( label-hp )', '',
      ]);
    });

    it('renders no rows without data points', () => {
      createComponent();
      setRows([]);
      expect(summaryRows().length).toBe(0);
    });

    it('renders one row per data point', () => {
      createComponent();
      setRows([makePoint({ id: 'a' }), makePoint({ id: 'b' }), makePoint({ id: 'c' })]);
      expect(summaryRows().length).toBe(3);
    });

    const cases: Array<{ name: string, point: Partial<SystemCurveDataPoint>, precision?: boolean, cell: number, expected: string }> = [
      { name: 'flow < 100', point: { x: 42.36 }, cell: 1, expected: '42.4' },
      { name: 'flow >= 100', point: { x: 1234.5 }, cell: 1, expected: '1,235' },
      { name: 'y with imperial fan precision', point: { y: 42.356 }, precision: true, cell: 2, expected: '42.36' },
      { name: 'y < 100', point: { y: 42.36 }, cell: 2, expected: '42.4' },
      { name: 'y >= 100', point: { y: 250.4 }, cell: 2, expected: '250' },
      { name: 'fluid power undefined', point: { fluidPower: undefined }, cell: 3, expected: EMPTY },
      { name: 'fluid power < 100', point: { fluidPower: 12.34 }, cell: 3, expected: '12.3' },
      { name: 'fluid power >= 100', point: { fluidPower: 120.6 }, cell: 3, expected: '121' },
      { name: 'efficiency undefined', point: { efficiency: undefined }, cell: 4, expected: EMPTY },
      { name: 'efficiency defined', point: { efficiency: 75.25 }, cell: 4, expected: '75.3' },
      { name: 'power undefined', point: { power: undefined }, cell: 5, expected: EMPTY },
      { name: 'power < 100', point: { power: 9.87 }, cell: 5, expected: '9.9' },
      { name: 'power >= 100', point: { power: 130.2 }, cell: 5, expected: '130' },
    ];

    cases.forEach(testCase => {
      it(`formats ${testCase.name}`, () => {
        createComponent(testCase.precision ? 'fan' : 'pump');
        setRows([makePoint(testCase.point)]);
        const cells = cellTexts(summaryRows()[0]);
        expect(cells.length).toBe(7);
        expect(cells[testCase.cell]).toBe(testCase.expected);
      });
    });

    it('shows delete links only for rows at or after the default point count', () => {
      createComponent();
      setRows([makePoint({ id: 'a' }), makePoint({ id: 'b' }), makePoint({ id: 'c' })], 2);
      const deleteLinks = summaryRows().map(row => row.querySelector('.delete-row a'));
      expect(deleteLinks.map(link => link !== null)).toEqual([false, false, true]);
      expect(normalize(deleteLinks[2].textContent)).toBe('Delete');
    });

    it('keeps the remaining rows after the first is deleted', () => {
      createComponent();
      setRows([makePoint({ id: 'a', x: 11 }), makePoint({ id: 'b', x: 22 })]);
      const secondRow = summaryRows()[1];
      component.deleteDataPoint(component.selectedDataPoints[0]);
      fixture.detectChanges();
      expect(summaryRows().length).toBe(1);
      expect(cellTexts(summaryRows()[0])[1]).toBe('22.0');
      expect(summaryRows()[0]).toBe(secondRow);
    });
  });

  describe('hidden copy table', () => {
    it('shows pump headers', () => {
      createComponent('pump');
      expect(copyHeaders()).toEqual(['Flow ( label-gpm )', 'Head ( label-ft )', 'Efficiency (%)', 'Power ( label-hp )']);
    });

    it('shows fan headers', () => {
      createComponent('fan');
      expect(copyHeaders()).toEqual(['Flow ( label-ft3/min )', 'Pressure ( label-inH2o )', 'Efficiency (%)', 'Power ( label-hp )']);
    });

    it('renders one row per data point', () => {
      createComponent();
      setRows([makePoint({ id: 'a' }), makePoint({ id: 'b' })]);
      expect(copyRows().length).toBe(2);
    });

    // Characterizes current output: the flow column renders efficiency, formatted by the flow value.
    const cases: Array<{ name: string, point: Partial<SystemCurveDataPoint>, precision?: boolean, expected: Array<string> }> = [
      { name: 'flow < 100', point: { x: 42, y: 250.4, efficiency: 75.25, power: 130.2 }, expected: ['75.3', '250', '75.3', '130'] },
      { name: 'flow >= 100', point: { x: 150, y: 42.36, efficiency: 75.25, power: 9.87 }, expected: ['75', '42.4', '75.3', '9.9'] },
      { name: 'imperial fan precision', point: { x: 150, y: 42.356, efficiency: 120.6, power: 130.2 }, precision: true, expected: ['121', '42.36', '121', '130'] },
    ];

    cases.forEach(testCase => {
      it(`renders cells for ${testCase.name}`, () => {
        createComponent(testCase.precision ? 'fan' : 'pump');
        setRows([makePoint(testCase.point)]);
        expect(cellTexts(copyRows()[0])).toEqual(testCase.expected);
      });
    });
  });

  describe('observers', () => {
    it('re-renders the chart after an update graph request', fakeAsync(() => {
      createComponent();
      plotlySpy.newPlot.calls.reset();
      curveService.updateGraph.next(true);
      expect(curveService.updateGraph.getValue()).toBeFalse();
      tick(100);
      expect(plotCalls().length).toBe(2);
    }));

    it('reinitializes chart data on a form reset', () => {
      createComponent();
      spyOn(graphService, 'initChartData').and.callThrough();
      plotlySpy.newPlot.calls.reset();
      curveDataService.resetForms.next(true);
      expect(graphService.initChartData).toHaveBeenCalled();
      expect(plotCalls().length).toBe(2);
    });

    it('ignores the reset that follows a generated example', () => {
      createComponent();
      spyOn(graphService, 'initChartData').and.callThrough();
      curveDataService.generateExample.next(true);
      curveDataService.resetForms.next(true);
      expect(graphService.initChartData).not.toHaveBeenCalled();
      expect(component.ignoreReset).toBeFalse();
    });
  });

  describe('destroy', () => {
    it('stops reacting to graph updates and resets after destroy', fakeAsync(() => {
      createComponent();
      spyOn(graphService, 'initChartData').and.callThrough();
      plotlySpy.newPlot.calls.reset();
      fixture.destroy();

      curveService.updateGraph.next(true);
      curveDataService.resetForms.next(true);
      tick(100);

      expect(plotlySpy.newPlot).not.toHaveBeenCalled();
      expect(graphService.initChartData).not.toHaveBeenCalled();
      expect(curveService.updateGraph.getValue()).toBeTrue();
    }));
  });
});
