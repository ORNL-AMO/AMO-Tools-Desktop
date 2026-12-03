import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ChartHoverDataComponent } from './chart-hover-data.component';
import { HoverGroupData } from '../system-and-equipment-curve-graph/system-and-equipment-curve-graph.service';
import { DataPoint } from '../../../shared/models/plotting';
import { Settings } from '../../../shared/models/settings';

@Pipe({ name: 'settingsLabel', standalone: false })
class StubSettingsLabelPipe implements PipeTransform {
  transform(value: string): string {
    return `label-${value}`;
  }
}

const EMPTY = '— —';

const MOCK_SETTINGS = {
  unitsOfMeasure: 'Imperial',
  fanFlowRate: 'ft3/min',
  flowMeasurement: 'gpm',
  fanPressureMeasurement: 'inH2o',
  distanceMeasurement: 'ft',
  powerMeasurement: 'hp',
} as Settings;

function makePoint(overrides: Partial<DataPoint> = {}): DataPoint {
  return { x: 150, y: 250, fluidPower: 120, pointColor: '#000', ...overrides };
}

function makeHoverData(overrides: Partial<HoverGroupData> = {}): HoverGroupData {
  return {
    baseline: makePoint(),
    baselinePower: 130,
    ...overrides,
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('ChartHoverDataComponent', () => {
  let fixture: ComponentFixture<ChartHoverDataComponent>;

  function render(inputs: { currentHoverData?: HoverGroupData, equipmentType?: string, imperialFanPrecision?: string }): void {
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.componentRef.setInput('equipmentType', inputs.equipmentType ?? 'pump');
    fixture.componentRef.setInput('currentHoverData', inputs.currentHoverData);
    fixture.componentRef.setInput('imperialFanPrecision', inputs.imperialFanPrecision);
    fixture.detectChanges();
  }

  function headerCells(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('tr th'));
  }

  function dataRow(label: string): HTMLTableRowElement {
    const rows: Array<HTMLTableRowElement> = Array.from(fixture.nativeElement.querySelectorAll('tr'));
    return rows.find(row => {
      const first = row.querySelector('td.text-left');
      return first && normalize(first.textContent) === label;
    });
  }

  function cellText(label: string, cellIndex: number): string {
    return normalize(dataRow(label).querySelectorAll('td')[cellIndex].textContent);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ChartHoverDataComponent, StubSettingsLabelPipe],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ChartHoverDataComponent);
  });

  describe('initialization', () => {
    it('creates the component', () => {
      render({});
      expect(fixture.componentInstance).toBeTruthy();
    });
  });

  describe('header units', () => {
    it('shows pump flow, head label and distance units for pump equipment', () => {
      render({ equipmentType: 'pump' });
      const [, flow, head] = headerCells();
      expect(normalize(flow.textContent)).toBe('Flow ( label-gpm )');
      expect(normalize(head.textContent)).toBe('Head ( label-ft )');
    });

    it('shows fan flow, pressure label and fan pressure units for fan equipment', () => {
      render({ equipmentType: 'fan' });
      const [, flow, pressure] = headerCells();
      expect(normalize(flow.textContent)).toBe('Flow ( label-ft3/min )');
      expect(normalize(pressure.textContent)).toBe('Pressure ( label-inH2o )');
    });

    it('shows power units in the fluid power and power headers', () => {
      render({});
      const cells = headerCells();
      expect(normalize(cells[3].textContent)).toBe('Fluid Power ( label-hp )');
      expect(normalize(cells[4].textContent)).toBe('Power ( label-hp )');
    });
  });

  describe('row visibility', () => {
    it('renders only the header row when there is no hover data', () => {
      render({ currentHoverData: undefined });
      expect(fixture.nativeElement.querySelectorAll('tr').length).toBe(1);
      expect(dataRow('Baseline')).toBeUndefined();
      expect(dataRow('Modification')).toBeUndefined();
      expect(dataRow('System Curve')).toBeUndefined();
    });

    it('renders only the baseline row when modification and system data are missing', () => {
      render({ currentHoverData: makeHoverData() });
      expect(dataRow('Baseline')).toBeDefined();
      expect(dataRow('Modification')).toBeUndefined();
      expect(dataRow('System Curve')).toBeUndefined();
    });

    it('renders modification and system rows when their data exists', () => {
      render({ currentHoverData: makeHoverData({ modification: makePoint(), system: makePoint() }) });
      expect(dataRow('Baseline')).toBeDefined();
      expect(dataRow('Modification')).toBeDefined();
      expect(dataRow('System Curve')).toBeDefined();
    });
  });

  describe('baseline row values', () => {
    const cases: Array<{ name: string, baseline: Partial<DataPoint>, baselinePower?: number, precision?: string, cell: number, expected: string }> = [
      { name: 'flow undefined', baseline: { x: undefined }, cell: 1, expected: EMPTY },
      { name: 'flow >= 100', baseline: { x: 1234.5 }, cell: 1, expected: '1,235' },
      { name: 'flow < 100', baseline: { x: 42.36 }, cell: 1, expected: '42.4' },
      { name: 'y undefined', baseline: { y: undefined }, cell: 2, expected: EMPTY },
      { name: 'y with imperial fan precision', baseline: { y: 42.356 }, precision: '.2f', cell: 2, expected: '42.36' },
      { name: 'y >= 100', baseline: { y: 250.4 }, cell: 2, expected: '250' },
      { name: 'y < 100', baseline: { y: 42.36 }, cell: 2, expected: '42.4' },
      { name: 'fluid power undefined', baseline: { fluidPower: undefined }, cell: 3, expected: EMPTY },
      { name: 'fluid power >= 100', baseline: { fluidPower: 120.6 }, cell: 3, expected: '121' },
      { name: 'fluid power < 100', baseline: { fluidPower: 12.34 }, cell: 3, expected: '12.3' },
      { name: 'power undefined', baseline: {}, baselinePower: undefined, cell: 4, expected: EMPTY },
      { name: 'power >= 100', baseline: {}, baselinePower: 130.2, cell: 4, expected: '130' },
      { name: 'power < 100', baseline: {}, baselinePower: 9.87, cell: 4, expected: '9.9' },
    ];

    cases.forEach(testCase => {
      it(`formats ${testCase.name}`, () => {
        const hoverData = makeHoverData({ baseline: makePoint(testCase.baseline) });
        hoverData.baselinePower = 'baselinePower' in testCase ? testCase.baselinePower : 130;
        render({ currentHoverData: hoverData, imperialFanPrecision: testCase.precision });
        expect(cellText('Baseline', testCase.cell)).toBe(testCase.expected);
      });
    });
  });

  describe('modification row values', () => {
    const cases: Array<{ name: string, modification: Partial<DataPoint>, modificationPower?: number, precision?: string, cell: number, expected: string }> = [
      { name: 'flow undefined', modification: { x: undefined }, cell: 1, expected: EMPTY },
      { name: 'flow >= 100', modification: { x: 1234.5 }, cell: 1, expected: '1,235' },
      { name: 'flow < 100', modification: { x: 42.36 }, cell: 1, expected: '42.4' },
      { name: 'y undefined', modification: { y: undefined }, cell: 2, expected: EMPTY },
      { name: 'y with imperial fan precision', modification: { y: 42.356 }, precision: '.2f', cell: 2, expected: '42.36' },
      { name: 'y >= 100', modification: { y: 250.4 }, cell: 2, expected: '250' },
      { name: 'y < 100', modification: { y: 42.36 }, cell: 2, expected: '42.4' },
      { name: 'fluid power when flow is undefined', modification: { x: undefined, fluidPower: 50 }, cell: 3, expected: EMPTY },
      { name: 'fluid power undefined', modification: { fluidPower: undefined }, cell: 3, expected: EMPTY },
      { name: 'fluid power >= 100 with flow defined', modification: { fluidPower: 120.6 }, cell: 3, expected: '121' },
      { name: 'fluid power < 100 with flow defined', modification: { fluidPower: 12.34 }, cell: 3, expected: '12.3' },
      { name: 'power undefined', modification: {}, modificationPower: undefined, cell: 4, expected: EMPTY },
      { name: 'power >= 100', modification: {}, modificationPower: 130.2, cell: 4, expected: '130' },
      { name: 'power < 100', modification: {}, modificationPower: 9.87, cell: 4, expected: '9.9' },
    ];

    cases.forEach(testCase => {
      it(`formats ${testCase.name}`, () => {
        const hoverData = makeHoverData({ modification: makePoint(testCase.modification) });
        hoverData.modificationPower = 'modificationPower' in testCase ? testCase.modificationPower : 130;
        render({ currentHoverData: hoverData, imperialFanPrecision: testCase.precision });
        expect(cellText('Modification', testCase.cell)).toBe(testCase.expected);
      });
    });
  });

  describe('system curve row values', () => {
    const cases: Array<{ name: string, system: Partial<DataPoint>, precision?: string, cell: number, expected: string }> = [
      { name: 'flow undefined', system: { x: undefined }, cell: 1, expected: EMPTY },
      { name: 'flow >= 100', system: { x: 1234.5 }, cell: 1, expected: '1,235' },
      { name: 'flow < 100', system: { x: 42.36 }, cell: 1, expected: '42.4' },
      { name: 'y undefined', system: { y: undefined }, cell: 2, expected: EMPTY },
      { name: 'y with imperial fan precision', system: { y: 42.356 }, precision: '.2f', cell: 2, expected: '42.36' },
      { name: 'y >= 100', system: { y: 250.4 }, cell: 2, expected: '250' },
      { name: 'y < 100', system: { y: 42.36 }, cell: 2, expected: '42.4' },
    ];

    cases.forEach(testCase => {
      it(`formats ${testCase.name}`, () => {
        render({ currentHoverData: makeHoverData({ system: makePoint(testCase.system) }), imperialFanPrecision: testCase.precision });
        expect(cellText('System Curve', testCase.cell)).toBe(testCase.expected);
      });
    });

    it('always shows empty fluid power and power cells', () => {
      render({ currentHoverData: makeHoverData({ system: makePoint() }) });
      expect(cellText('System Curve', 3)).toBe(EMPTY);
      expect(cellText('System Curve', 4)).toBe(EMPTY);
    });
  });
});
