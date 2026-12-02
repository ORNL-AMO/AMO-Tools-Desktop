import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { ReportDocument } from '../../shared/report-builder/models/report-document.model';
import { AlertSection, KeyValueSection, SummaryTableSection, TextSection } from '../../shared/report-builder/models/report-section.model';
import { EnergySourceMarker } from '../models/energy-source';
import { ReportTableRow } from '../../shared/report-builder/models/report-ui-models';
import { PHAST } from '../models/phast';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { InvalidModification, ProcessHeatingValidityService } from '../services/process-heating-validity.service';
import { EnergySummaryResultsService, EnergySummaryUI } from './energy-summary/energy-summary-results.service';
import { ExecutiveSummaryResultsService, ExecutiveSummaryUI } from './executive-summary/executive-summary-results.service';
import { ResultsDataResultsService, ResultsDataUI } from './results-data/results-data-results.service';
import { ReportGraphsResultsService, ReportGraphsUI } from './report-graphs/report-graphs-results.service';
import { PhastChartsService } from '../../phast/phast-report/phast-charts.service';
import { ReportChartRenderService } from '../../shared/report-builder/services/report-chart-render.service';
import { ChartSection } from '../../shared/report-builder/models/report-section.model';
import { ReportSankeyResultsService, ReportSankeyUI } from './report-sankey/report-sankey-results.service';
import { InputSummaryResultsService, InputSummaryUI } from './input-summary/input-summary-results.service';
import { PROCESS_HEATING_SECTION_GROUPS, ProcessHeatingReportAdapter } from './process-heating-report.adapter';
import { EM_DASH, UNIT_SYMBOL } from '../constants/display-text';

const MODIFICATION_NAMES = [{ id: 'mod1', name: 'Scenario 1' }];

function buildExecutiveSummary(overrides: Partial<ExecutiveSummaryUI> = {}): ExecutiveSummaryUI {
  return {
    modificationNames: MODIFICATION_NAMES,
    summaryRows: [
      { label: 'Percent Savings', units: '%', display: 'percent-graph', baseline: { value: null }, modifications: [{ value: 20, decimalPipe: '1.0-0' }] },
      { label: 'Energy Used', units: 'MMBtu/yr', className: 'default', baseline: { value: 10000, decimalPipe: '1.0-0' }, modifications: [{ value: 8000, decimalPipe: '1.0-0' }] },
      { label: 'Cost Savings', units: '$', className: 'emphasis', baseline: { value: null }, modifications: [{ value: 10000, decimalPipe: '1.0-0' }] },
      { label: 'Selected Energy Projects', display: 'list', baseline: { value: null }, modifications: [{ value: 'Flue Gas\nO<sub>2</sub> Trim' }] },
      { label: 'Modifications', display: 'list', baseline: { value: null }, modifications: [{ value: 'Wall' }] },
    ],
    eafEnergyRows: [],
    co2Rows: [],
    costRows: [],
    notes: [],
    ...overrides,
  };
}

const ENERGY_SUMMARY: EnergySummaryUI = {
  sources: [{ name: 'Natural Gas', energyUsed: 12.5, energyUsedUnit: 'MMBtu/hr', costPerUnit: 5, costUnit: '/MMBtu' }],
  comparison: [{ label: 'Energy Used', unit: 'MMBtu/hr', calculated: 12.5 }],
  equipmentNotes: 'Batch furnace',
  energyPerTimeUnit: 'MMBtu/kWh',
};

const RESULTS_DATA: ResultsDataUI = {
  modificationNames: MODIFICATION_NAMES,
  title: 'Hourly Energy Loss/Use (MMBtu/hr)',
  rows: [
    { label: 'Wall Losses', className: 'default', baseline: { value: 1.5, decimalPipe: '1.2-2' }, modifications: [{ value: null }] },
    { label: 'Available Heat', units: '%', className: 'default', baseline: { value: 55.5, decimalPipe: '1.1-1' }, modifications: [{ value: 60, decimalPipe: '1.1-1' }] },
    { label: 'Gross Heat Input', className: 'emphasis', baseline: { value: 10, decimalPipe: '1.2-2' }, modifications: [{ value: 8, decimalPipe: '1.2-2' }] },
  ],
  auxiliaryEquipmentRows: [],
};

function buildReportGraphs(modificationCount = 1, deliver = false): ReportGraphsUI {
  const scenario = (id: string, name: string) => ({
    id, name, lossValuesAndLabels: [{ label: 'Wall', value: 1 }],
    deliverValuesAndLabels: deliver ? [{ label: 'Electrical Energy Input', value: 5 }] : [],
  });
  return {
    scenarios: [scenario('baseline', 'Baseline'), ...Array.from({ length: modificationCount }, (_, i) => scenario(`mod${i + 1}`, `Scenario ${i + 1}`))],
    lossUnit: 'MMBtu/hr',
    deliverUnit: 'kW',
    barChartYAxisLabel: 'Heat Loss (MMBtu/hr)',
  };
}

function buildReportSankey(modificationCount = 1): ReportSankeyUI {
  return {
    settings: { energyResultUnit: 'MMBtu' } as ReportSankeyUI['settings'],
    scenarios: Array.from({ length: modificationCount + 1 }, (_, i) => ({
      id: i === 0 ? 'baseline' : `mod${i}`,
      name: i === 0 ? 'Baseline' : `Scenario ${i}`,
      phast: { name: `phast${i}` } as ReportSankeyUI['scenarios'][number]['phast'],
      settings: { energyResultUnit: 'MMBtu' } as ReportSankeyUI['settings'],
      costSavings: 0,
      energySavings: 0,
    })),
    energySavingsUnit: 'MMBtu/yr',
  };
}

const INPUT_SUMMARY: InputSummaryUI = {
  modificationNames: MODIFICATION_NAMES,
  categories: [{
    label: 'Wall Loss',
    count: 1,
    sections: [{
      label: 'Wall Loss 1',
      rows: [{ label: 'Ambient Temperature', units: UNIT_SYMBOL.fahrenheit, baseline: { value: 80 }, modifications: [{ value: 90 }] }],
    }],
  }],
};

describe('ProcessHeatingReportAdapter', () => {
  let adapter: ProcessHeatingReportAdapter;
  let executiveSummary: ExecutiveSummaryUI | undefined;
  let energySummary: EnergySummaryUI | undefined;
  let resultsData: ResultsDataUI | undefined;
  let reportGraphs: ReportGraphsUI | undefined;
  let reportSankey: ReportSankeyUI | undefined;
  let chartsService: jasmine.SpyObj<PhastChartsService>;
  let renderService: jasmine.SpyObj<ReportChartRenderService>;
  let inputSummary: InputSummaryUI | undefined;
  let processHeating: PHAST;
  let invalidModifications: InvalidModification[];

  const assessment = { name: 'Furnace 1' } as Assessment;

  async function build(): Promise<ReportDocument> {
    return firstValueFrom(adapter.buildDocument(assessment));
  }

  function section<T>(document: ReportDocument, title: string): T {
    return document.sections.find(candidate => candidate.title === title) as T;
  }

  beforeEach(() => {
    executiveSummary = buildExecutiveSummary();
    energySummary = ENERGY_SUMMARY;
    resultsData = RESULTS_DATA;
    reportGraphs = buildReportGraphs();
    reportSankey = buildReportSankey();
    chartsService = jasmine.createSpyObj<PhastChartsService>('PhastChartsService', ['buildPieChart', 'buildLossBarChart', 'renderSankeyAsImage']);
    chartsService.buildPieChart.and.returnValue({ traces: [], layout: {} });
    chartsService.buildLossBarChart.and.returnValue({ traces: [], layout: {} });
    chartsService.renderSankeyAsImage.and.resolveTo('data:image/jpeg;base64,sankey');
    renderService = jasmine.createSpyObj<ReportChartRenderService>('ReportChartRenderService', ['renderChartToImage']);
    renderService.renderChartToImage.and.resolveTo('data:image/jpeg;base64,abc');
    inputSummary = INPUT_SUMMARY;
    invalidModifications = [];
    processHeating = { equipmentNotes: 'Batch furnace', operatingHours: { operatingConditions: 'Two shifts' } } as PHAST;
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingReportAdapter,
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ facilityInfo: { companyName: 'Acme' } }),
            processHeatingSignal: () => processHeating,
          },
        },
        { provide: ExecutiveSummaryResultsService, useValue: { executiveSummaryUI: () => executiveSummary } },
        { provide: EnergySummaryResultsService, useValue: { energySummaryUI: () => energySummary } },
        { provide: ReportGraphsResultsService, useValue: { reportGraphsUI: () => reportGraphs } },
        { provide: PhastChartsService, useValue: chartsService },
        { provide: ReportChartRenderService, useValue: renderService },
        { provide: ReportSankeyResultsService, useValue: { reportSankeyUI: () => reportSankey } },
        { provide: ResultsDataResultsService, useValue: { resultsDataUI: () => resultsData } },
        { provide: InputSummaryResultsService, useValue: { inputSummaryUI: () => inputSummary } },
        { provide: ProcessHeatingValidityService, useValue: {
          invalidModifications: () => invalidModifications,
          scenarioValidity: (scenario: string) => ({ isValid: !invalidModifications.some(modification => modification.id === scenario) }),
        },
        },
      ],
    });
    adapter = TestBed.inject(ProcessHeatingReportAdapter);
  });

  it('lists every legacy report section as an export option', () => {
    expect(PROCESS_HEATING_SECTION_GROUPS.map(group => group.label)).toEqual([
      'Facility Info', 'Executive Summary', 'Energy Summary', 'Result Data', 'Report Graphs', 'Sankey', 'Input Summary',
    ]);
  });

  it('titles the document with the assessment name', async () => {
    expect((await build()).meta.title).toBe('Furnace 1');
  });

  it('includes facility info, executive summary, energy summary, result data, and input summary', async () => {
    const document = await build();
    const groups = new Set(document.sections.map(candidate => candidate.group));
    expect(groups).toEqual(new Set(['facility-info', 'executive-summary', 'energy-summary', 'results-data', 'report-graphs', 'report-sankey', 'input-summary']));
  });

  it('builds executive summary rows with percent savings, projects, and modifications', async () => {
    const table = section<SummaryTableSection>(await build(), 'Executive Summary');
    expect(table.headers).toEqual(['', 'Baseline', 'Scenario 1']);
    expect(table.rows.map(row => row[0])).toEqual(['Percent Savings (%)', 'Energy Used (MMBtu/yr)', 'Cost Savings ($)', 'Selected Energy Projects', 'Modifications']);
    expect(table.rows[0]).toEqual(['Percent Savings (%)', EM_DASH, '20']);
    expect(table.rows[3][2]).toBe('Flue Gas, O2 Trim');
    expect(table.rows[4][2]).toBe('Wall');
    expect(table.emphasisRowsIndices).toEqual([2]);
  });

  it('adds optional executive summary tables and notes only when present', async () => {
    const row = buildExecutiveSummary().summaryRows[0];
    executiveSummary = buildExecutiveSummary({
      costRows: [row],
      notes: [{ modificationId: 'mod1', modificationName: 'Scenario 1', lossName: 'Wall Losses', note: 'Added insulation' }],
    });
    const document = await build();
    expect(section<SummaryTableSection>(document, 'Annual Costs')).toBeDefined();
    expect(section<SummaryTableSection>(document, 'Annual Emissions')).toBeUndefined();
    expect(section<KeyValueSection>(document, 'Modification Notes').rows[0]).toEqual({ label: `Scenario 1 ${EM_DASH} Wall Losses`, value: 'Added insulation' });
  });

  it('builds energy sources and comparison tables with placeholders for missing values', async () => {
    const document = await build();
    expect(section<SummaryTableSection>(document, 'Summary of Energy Sources Used').rows[0][1]).toBe('12.5 MMBtu/hr');
    const comparison = section<SummaryTableSection>(document, 'Compare PHA Calculations');
    expect(comparison.rows[0]).toEqual(['Energy Used', '12.5 MMBtu/hr', EM_DASH, EM_DASH]);
  });

  it('includes equipment notes in the energy summary group', async () => {
    const notes = (await build()).sections.find(candidate => candidate.type === 'key-value-list' && candidate.group === 'energy-summary') as KeyValueSection;
    expect(notes.rows).toEqual([{ label: 'Equipment Notes', value: 'Batch furnace' }]);
  });

  it('includes equipment notes and operating conditions in the facility info group', async () => {
    const equipment = section<KeyValueSection>(await build(), 'Equipment');
    expect(equipment.group).toBe('facility-info');
    expect(equipment.rows).toEqual([
      { label: 'Equipment Notes', value: 'Batch furnace' },
      { label: 'Operating Conditions', value: 'Two shifts' },
    ]);
  });

  it('omits the equipment section when neither field is set', async () => {
    processHeating = {} as PHAST;
    expect(section<KeyValueSection>(await build(), 'Equipment')).toBeUndefined();
  });

  it('builds the result data table with units in the header and an emphasized gross heat input row', async () => {
    const table = section<SummaryTableSection>(await build(), 'Result Data');
    expect(table.group).toBe('results-data');
    expect(table.headers).toEqual(['Hourly Energy Loss/Use (MMBtu/hr)', 'Baseline', 'Scenario 1']);
    expect(table.rows[0]).toEqual(['Wall Losses', '1.50', EM_DASH]);
    expect(table.rows[1]).toEqual(['Available Heat (%)', '55.5', '60.0']);
    expect(table.emphasisRowsIndices).toEqual([2]);
  });

  it('builds loss pie and comparison bar charts per modification, with a page break only on the first', async () => {
    reportGraphs = buildReportGraphs(2);
    const charts = (await build()).sections.filter(candidate => candidate.group === 'report-graphs') as ChartSection[];
    expect(charts.map(chart => chart.title)).toEqual([
      `Loss Distribution ${EM_DASH} Baseline vs. Scenario 1`, 'Baseline vs. Scenario 1 Loss Comparison',
      `Loss Distribution ${EM_DASH} Baseline vs. Scenario 2`, 'Baseline vs. Scenario 2 Loss Comparison',
    ]);
    expect(charts.map(chart => !!chart.pageBreakBefore)).toEqual([true, false, false, false]);
  });

  it('adds a heat delivered chart when any scenario delivers heat', async () => {
    reportGraphs = buildReportGraphs(1, true);
    const titles = (await build()).sections.filter(candidate => candidate.group === 'report-graphs').map(chart => chart.title);
    expect(titles).toContain(`Heat Delivered ${EM_DASH} Baseline vs. Scenario 1`);
  });

  it('builds a single distribution chart when there are no modifications', async () => {
    reportGraphs = buildReportGraphs(0, true);
    const charts = (await build()).sections.filter(candidate => candidate.group === 'report-graphs') as ChartSection[];
    expect(charts.map(chart => chart.title)).toEqual(['Baseline Energy Distribution']);
    await charts[0].imageDataProvider();
    const cells = chartsService.buildPieChart.calls.mostRecent().args[0];
    expect(cells.map(cell => cell.label)).toEqual(['Loss Distribution', 'Heat Delivered']);
  });

  it('renders chart images lazily through the chart render service', async () => {
    const charts = (await build()).sections.filter(candidate => candidate.group === 'report-graphs') as ChartSection[];
    expect(renderService.renderChartToImage).not.toHaveBeenCalled();
    expect(await charts[0].imageDataProvider()).toBe('data:image/jpeg;base64,abc');
  });

  it('builds a sankey chart per scenario with a page break only on the first', async () => {
    reportSankey = buildReportSankey(2);
    const charts = (await build()).sections.filter(candidate => candidate.group === 'report-sankey') as ChartSection[];
    expect(charts.map(chart => chart.title)).toEqual(['Baseline Sankey', 'Scenario 1 Sankey', 'Scenario 2 Sankey']);
    expect(charts.map(chart => !!chart.pageBreakBefore)).toEqual([true, false, false]);
    expect(charts[0].aspectRatio).toBe(1400 / 500);
  });

  it('renders each sankey image from its own scenario', async () => {
    const charts = (await build()).sections.filter(candidate => candidate.group === 'report-sankey') as ChartSection[];
    expect(await charts[1].imageDataProvider()).toBe('data:image/jpeg;base64,sankey');
    expect(chartsService.renderSankeyAsImage).toHaveBeenCalledWith(reportSankey.scenarios[1].phast, reportSankey.settings);
  });

  describe('energy source markers', () => {
    const fuelOnly: EnergySourceMarker = { icon: 'fa-fire', energySource: 'Fuel-fired', scenarioNames: 'Baseline', label: 'Only used by Baseline (Fuel-fired)' };
    const steamOnly: EnergySourceMarker = { icon: 'fa-cloud', energySource: 'Steam-based', scenarioNames: 'Scenario 1', label: 'Only used by Scenario 1 (Steam-based)' };

    it('numbers each marked result data row and lists the notes under the table', async () => {
      resultsData = {
        ...RESULTS_DATA,
        rows: [
          { ...RESULTS_DATA.rows[0], marker: fuelOnly },
          { ...RESULTS_DATA.rows[1], marker: steamOnly },
          { ...RESULTS_DATA.rows[2], marker: fuelOnly },
        ],
      };

      const document = await build();
      const sections = document.sections;
      const table = section<SummaryTableSection>(document, 'Result Data');
      expect(table.rows.map(row => row[0])).toEqual(['Wall Losses [1]', 'Available Heat (%) [2]', 'Gross Heat Input [1]']);
      const legend = sections[sections.indexOf(table) + 1] as TextSection;
      expect(legend.type).toBe('text');
      expect(legend.content).toBe('[1] Only used by Baseline (Fuel-fired)\n[2] Only used by Scenario 1 (Steam-based)');
    });

    it('adds no notes when no row is marked', async () => {
      const document = await build();
      const sections = document.sections;
      const table = section<SummaryTableSection>(document, 'Result Data');
      expect(sections[sections.indexOf(table) + 1]?.type).not.toBe('text');
    });

    it('numbers each input summary section of a marked loss type', async () => {
      inputSummary = { ...INPUT_SUMMARY, categories: INPUT_SUMMARY.categories.map(category => ({ ...category, marker: steamOnly })) };

      const document = await build();
      const sections = document.sections;
      const table = section<SummaryTableSection>(document, 'Input Summary');
      expect(table.rows[0][0]).toBe('Wall Loss 1 [1]');
      expect((sections[sections.indexOf(table) + 1] as TextSection).content).toBe('[1] Only used by Scenario 1 (Steam-based)');
    });
  });

  it('builds input summary as one table with sub-group headers', async () => {
    const table = section<SummaryTableSection>(await build(), 'Input Summary');
    expect(table.subGroupHeaderIndices).toEqual([0]);
    expect(table.rows[0][0]).toBe('Wall Loss 1');
    expect(table.rows[1]).toEqual(['Ambient Temperature (\u00B0F)', '80', '90']);
  });

  it('normalizes scalar text cells in the input summary for the PDF font', async () => {
    inputSummary = {
      ...INPUT_SUMMARY,
      categories: [{
        label: 'Charge Material',
        count: 1,
        sections: [{ label: 'Charge Material 1', rows: [{ label: 'Material', baseline: { value: 'H&#8322;' }, modifications: [{ value: 'H\u2082' }] }] }],
      }],
    };
    const table = section<SummaryTableSection>(await build(), 'Input Summary');
    expect(table.rows[1]).toEqual(['Material', 'H2', 'H2']);
  });

  describe('invalid modifications', () => {
    const TWO_MODIFICATION_NAMES = [{ id: 'mod1', name: 'Scenario 1' }, { id: 'mod2', name: 'Scenario 2' }];
    const withTwoModifications = (row: ReportTableRow): ReportTableRow => ({ ...row, modifications: [{ value: 'mod1 value' }, { value: 'mod2 value' }] });
    const groupSections = async (group: string) => (await build()).sections.filter(candidate => candidate.group === group);

    beforeEach(() => {
      invalidModifications = [{ id: 'mod1', name: 'Scenario 1', errors: ['Errors found in Wall', 'Errors found in Cooling'] }];
    });

    it('warns about them in an alert ahead of the executive summary table', async () => {
      const alert = (await groupSections('executive-summary'))[0] as AlertSection;

      expect(alert.type).toBe('alert');
      expect(alert.title).toBe('Invalid Modifications (Omitted)');
      expect(alert.lines).toEqual(['Scenario 1: Errors found in Wall, Errors found in Cooling']);
    });

    it('leaves them out of the executive summary tables and notes', async () => {
      executiveSummary = buildExecutiveSummary({
        modificationNames: TWO_MODIFICATION_NAMES,
        summaryRows: buildExecutiveSummary().summaryRows.slice(1, 2).map(withTwoModifications),
        notes: [
          { modificationId: 'mod1', modificationName: 'Scenario 1', lossName: 'Wall Losses', note: 'Added insulation' },
          { modificationId: 'mod2', modificationName: 'Scenario 2', lossName: 'Wall Losses', note: 'Thicker walls' },
        ],
      });
      const document = await build();
      const table = section<SummaryTableSection>(document, 'Executive Summary');

      expect(table.headers).toEqual(['', 'Baseline', 'Scenario 2']);
      expect(table.rows[0]).toEqual(['Energy Used (MMBtu/yr)', '10,000', 'mod2 value']);
      expect(section<KeyValueSection>(document, 'Modification Notes').rows).toEqual([{ label: `Scenario 2 ${EM_DASH} Wall Losses`, value: 'Thicker walls' }]);
    });

    it('leaves them out of the result data table, warning ahead of it with the page break', async () => {
      resultsData = { ...RESULTS_DATA, modificationNames: TWO_MODIFICATION_NAMES, rows: RESULTS_DATA.rows.map(withTwoModifications) };
      const sections = await groupSections('results-data');
      const table = sections[1] as SummaryTableSection;

      expect(sections.map(candidate => candidate.type)).toEqual(['alert', 'summary-table']);
      expect(sections.map(candidate => !!candidate.pageBreakBefore)).toEqual([true, false]);
      expect(table.headers).toEqual(['Hourly Energy Loss/Use (MMBtu/hr)', 'Baseline', 'Scenario 2']);
      expect(table.rows[0]).toEqual(['Wall Losses', '1.50', 'mod2 value']);
    });

    it('leaves them out of the report graphs, warning ahead of them with the page break', async () => {
      reportGraphs = buildReportGraphs(2);
      const sections = await groupSections('report-graphs');

      expect(sections.map(candidate => candidate.title)).toEqual([
        'Invalid Modifications (Omitted)', `Loss Distribution ${EM_DASH} Baseline vs. Scenario 2`, 'Baseline vs. Scenario 2 Loss Comparison',
      ]);
      expect(sections.map(candidate => !!candidate.pageBreakBefore)).toEqual([true, false, false]);
    });

    it('falls back to the baseline distribution chart when every modification is invalid', async () => {
      const sections = await groupSections('report-graphs');

      expect(sections.map(candidate => candidate.title)).toEqual(['Invalid Modifications (Omitted)', 'Baseline Energy Distribution']);
      expect(sections.map(candidate => !!candidate.pageBreakBefore)).toEqual([true, false]);
    });

    it('leaves them out of the sankey charts, warning ahead of them with the page break', async () => {
      reportSankey = buildReportSankey(2);
      const sections = await groupSections('report-sankey');

      expect(sections.map(candidate => candidate.title)).toEqual(['Invalid Modifications (Omitted)', 'Baseline Sankey', 'Scenario 2 Sankey']);
      expect(sections.map(candidate => !!candidate.pageBreakBefore)).toEqual([true, false, false]);
    });

    it('adds no warning when every modification is valid', async () => {
      invalidModifications = [];
      const document = await build();

      expect(document.sections.some(candidate => candidate.type === 'alert')).toBeFalse();
      expect(section<SummaryTableSection>(document, 'Result Data').pageBreakBefore).toBeTrue();
    });
  });

  it('skips sections whose summaries are unavailable', async () => {
    executiveSummary = undefined;
    energySummary = undefined;
    resultsData = undefined;
    reportGraphs = undefined;
    reportSankey = undefined;
    inputSummary = undefined;
    const groups = (await build()).sections.map(candidate => candidate.group);
    expect(groups.every(group => group === 'facility-info')).toBeTrue();
  });
});
