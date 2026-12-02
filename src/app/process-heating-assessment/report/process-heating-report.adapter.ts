import { inject, Injectable } from '@angular/core';
import { defer, Observable, of } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { PhastChartsService } from '../../phast/phast-report/phast-charts.service';
import { ReportChartRenderService } from '../../shared/report-builder/services/report-chart-render.service';
import { ReportDataAdapter } from '../../shared/report-builder/adapters/report-data-adapter';
import { appendSubGroup, buildFacilityInfoSections, decodeHtmlEntities, formatCell, formatNumber, labelWithUnits, renderPlotlyChart } from '../../shared/report-builder/adapters/report-adapter.utils';
import { ReportDocument, ReportMeta, ReportSectionGroup } from '../../shared/report-builder/models/report-document.model';
import { AlertSection, ChartSection, KeyValueSection, SummaryTableSection, TextSection } from '../../shared/report-builder/models/report-section.model';
import { ModificationNameCell, ReportColumnCell, ReportTableRow } from '../../shared/report-builder/models/report-ui-models';
import { EM_DASH } from '../constants/display-text';
import { ROUTE_TOKENS } from '../constants/process-heating-routes';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingValidityService } from '../services/process-heating-validity.service';
import { EnergySummaryResultsService, EnergySummaryUI } from './energy-summary/energy-summary-results.service';
import { ExecutiveSummaryResultsService, ExecutiveSummaryUI } from './executive-summary/executive-summary-results.service';
import { AUXILIARY_EQUIPMENT_TABLE_TITLE, ResultsDataResultsService, ResultsDataUI } from './results-data/results-data-results.service';
import { ReportGraphsResultsService, ReportGraphsUI } from './report-graphs/report-graphs-results.service';
import { ReportSankeyResultsService, ReportSankeyUI } from './report-sankey/report-sankey-results.service';
import { InputSummaryResultsService, InputSummaryUI } from './input-summary/input-summary-results.service';
import { toPdfText } from './pdf-text.util';
import { EnergySourceMarker, EnergySourceMarkedRow } from '../models/energy-source';

interface NumberedMarkers {
  /** ' [n]' for each marked row, '' for the others */
  suffixes: string[];
  /** One line per distinct marker; empty when no row is marked */
  legend: string[];
}

/** The PDF font can't draw the marker icons, so each marked row gets a numbered note, listed under its table. */
function numberEnergySourceMarkers(markers: (EnergySourceMarker | undefined)[]): NumberedMarkers {
  const numbers = new Map<string, number>();
  const suffixes = markers.map(marker => {
    if (!marker) {
      return '';
    }
    if (!numbers.has(marker.label)) {
      numbers.set(marker.label, numbers.size + 1);
    }
    return ` [${numbers.get(marker.label)}]`;
  });
  return { suffixes, legend: [...numbers.entries()].map(([label, number]) => `[${number}] ${label}`) };
}

export const PROCESS_HEATING_SECTION_GROUPS: ReportSectionGroup[] = [
  { key: ROUTE_TOKENS.facilityInfo, label: 'Facility Info', description: 'Facility and contact information' },
  { key: ROUTE_TOKENS.executiveSummary, label: 'Executive Summary', description: 'Baseline and modification results comparison' },
  { key: ROUTE_TOKENS.energySummary, label: 'Energy Summary', description: 'Summary of energy sources used and PHA calculation comparisons' },
  { key: ROUTE_TOKENS.resultsData, label: 'Result Data', description: 'Hourly energy loss and use breakdown' },
  { key: ROUTE_TOKENS.reportGraphs, label: 'Report Graphs', description: 'Energy loss distribution pie and bar charts' },
  { key: ROUTE_TOKENS.reportSankey, label: 'Sankey', description: 'Furnace energy flow diagram' },
  { key: ROUTE_TOKENS.inputSummary, label: 'Input Summary', description: 'Summary of user input data' },
];

@Injectable()
export class ProcessHeatingReportAdapter implements ReportDataAdapter {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly validityService = inject(ProcessHeatingValidityService);
  private readonly executiveSummaryService = inject(ExecutiveSummaryResultsService);
  private readonly energySummaryService = inject(EnergySummaryResultsService);
  private readonly resultsDataService = inject(ResultsDataResultsService);
  private readonly reportSankeyService = inject(ReportSankeyResultsService);
  private readonly reportGraphsService = inject(ReportGraphsResultsService);
  private readonly phastChartsService = inject(PhastChartsService);
  private readonly chartRenderService = inject(ReportChartRenderService);
  private readonly inputSummaryService = inject(InputSummaryResultsService);

  private static readonly ACCENT_COLOR: [number, number, number] = [192, 57, 43]; // #C0392B

  buildDocument(assessment: Assessment): Observable<ReportDocument> {
    return defer(() => {
      const meta: ReportMeta = {
        title: assessment?.name ?? 'Process Heating Report',
        date: new Date().toISOString(),
        moduleColor: ProcessHeatingReportAdapter.ACCENT_COLOR,
      };
      const executiveSummary = this.executiveSummaryService.executiveSummaryUI();
      const energySummary = this.energySummaryService.energySummaryUI();
      const resultsData = this.resultsDataService.resultsDataUI();
      const reportGraphs = this.reportGraphsService.reportGraphsUI();
      const reportSankey = this.reportSankeyService.reportSankeyUI();
      const inputSummary = this.inputSummaryService.inputSummaryUI();

      return of<ReportDocument>({
        meta,
        sections: [
          ...buildFacilityInfoSections(this.assessmentService.settingsSignal()?.facilityInfo, ROUTE_TOKENS.facilityInfo),
          ...this.buildEquipmentSections(),
          ...(executiveSummary ? this.buildExecutiveSummarySections(executiveSummary) : []),
          ...(energySummary ? this.buildEnergySummarySections(energySummary) : []),
          ...(resultsData ? this.buildResultsDataSections(resultsData) : []),
          ...(reportGraphs ? this.buildReportGraphsSections(reportGraphs) : []),
          ...(reportSankey ? this.buildSankeySections(reportSankey) : []),
          ...(inputSummary ? this.buildInputSummarySections(inputSummary) : []),
        ],
      });
    });
  }

  /** Equipment notes and operating conditions appear on the Facility Info tab, so the Facility Info export carries them too. */
  private buildEquipmentSections(): KeyValueSection[] {
    const phast = this.assessmentService.processHeatingSignal();
    const rows: KeyValueSection['rows'] = [];
    if (phast?.equipmentNotes) {
      rows.push({ label: 'Equipment Notes', value: phast.equipmentNotes });
    }
    if (phast?.operatingHours?.operatingConditions) {
      rows.push({ label: 'Operating Conditions', value: phast.operatingHours.operatingConditions });
    }
    return rows.length ? [{ type: 'key-value-list', title: 'Equipment', rows, group: ROUTE_TOKENS.facilityInfo }] : [];
  }

  private buildExecutiveSummarySections(ui: ExecutiveSummaryUI): Array<SummaryTableSection | KeyValueSection | AlertSection | TextSection> {
    const isValidColumn = this.isValidModificationColumn(ui.modificationNames);
    const headers = this.buildHeaders(ui.modificationNames.filter(isValidColumn));
    const toSections = (title: string, rows: EnergySourceMarkedRow[]): Array<SummaryTableSection | TextSection> => {
      const { suffixes, legend } = numberEnergySourceMarkers(rows.map(row => row.marker));
      return [
        {
          type: 'summary-table',
          title,
          headers,
          rows: rows.map((row, index) => this.rowToStrings({ ...row, modifications: row.modifications.filter(isValidColumn) }, suffixes[index])),
          emphasisRowsIndices: rows.flatMap((row, index) => (row.className === 'emphasis' ? [index] : [])),
          group: ROUTE_TOKENS.executiveSummary,
        },
        ...this.buildMarkerLegendSections(legend, ROUTE_TOKENS.executiveSummary),
      ];
    };

    const sections: Array<SummaryTableSection | KeyValueSection | AlertSection | TextSection> = [
      ...this.buildInvalidModificationSections(ROUTE_TOKENS.executiveSummary),
      ...toSections('Executive Summary', ui.summaryRows),
    ];
    const optionalTables: Array<[string, EnergySourceMarkedRow[]]> = [
      ['Annual Electrical and Chemical Energy Used', ui.eafEnergyRows],
      ['Annual Emissions', ui.co2Rows],
      ['Annual Costs', ui.costRows],
    ];
    optionalTables.filter(([, rows]) => rows.length).forEach(([title, rows]) => sections.push(...toSections(title, rows)));

    const notes = ui.notes.filter(note => this.isScenarioValid(note.modificationId));
    if (notes.length) {
      sections.push({
        type: 'key-value-list',
        title: 'Modification Notes',
        rows: notes.map(note => ({ label: `${note.modificationName} ${EM_DASH} ${note.lossName}`, value: note.note })),
        group: ROUTE_TOKENS.executiveSummary,
      });
    }
    return sections;
  }

  private buildEnergySummarySections(ui: EnergySummaryUI): Array<SummaryTableSection | KeyValueSection> {
    const withUnit = (value: number | undefined, unit: string | undefined, decimals = 2): string =>
      value ? `${formatNumber(value, decimals)} ${unit ?? ''}`.trim() : EM_DASH;

    const sourcesTable: SummaryTableSection = {
      type: 'summary-table',
      title: 'Summary of Energy Sources Used',
      headers: ['Energy Name', 'Energy Used', 'Heating Value (HHV)', 'Cost per Unit'],
      rows: ui.sources.map(source => [
        source.name,
        withUnit(source.energyUsed, source.energyUsedUnit),
        withUnit(source.heatingValue, source.heatingValueUnit),
        `${formatNumber(source.costPerUnit ?? 0, 2, 2)} ${source.costUnit ?? ''}`.trim(),
      ]),
      group: ROUTE_TOKENS.energySummary,
    };

    const comparisonTable: SummaryTableSection = {
      type: 'summary-table',
      title: 'Compare PHA Calculations',
      headers: ['', 'Calculated By PHA', 'Metered Comparison', 'Design Comparison'],
      rows: ui.comparison.map(row => [
        row.label,
        withUnit(row.calculated, row.unit),
        withUnit(row.metered, row.unit),
        withUnit(row.designed, row.unit),
      ]),
      group: ROUTE_TOKENS.energySummary,
    };

    const notes: KeyValueSection['rows'] = [];
    if (ui.equipmentNotes) {
      notes.push({ label: 'Equipment Notes', value: ui.equipmentNotes });
    }
    if (ui.operatingConditions) {
      notes.push({ label: 'Operating Conditions', value: ui.operatingConditions });
    }
    const notesSection: KeyValueSection[] = notes.length
      ? [{ type: 'key-value-list', rows: notes, group: ROUTE_TOKENS.energySummary }]
      : [];
    return [sourcesTable, ...notesSection, comparisonTable];
  }

  private buildResultsDataSections(ui: ResultsDataUI): Array<SummaryTableSection | AlertSection | TextSection> {
    const invalidModifications = this.buildInvalidModificationSections(ROUTE_TOKENS.resultsData, true);
    const isValidColumn = this.isValidModificationColumn(ui.modificationNames);
    const { suffixes, legend } = numberEnergySourceMarkers(ui.rows.map(row => row.marker));
    return [
      ...invalidModifications,
      {
        type: 'summary-table',
        title: 'Result Data',
        headers: [ui.title, ...this.buildHeaders(ui.modificationNames.filter(isValidColumn)).slice(1)],
        rows: ui.rows.map((row, index) => this.rowToStrings({ ...row, modifications: row.modifications.filter(isValidColumn) }, suffixes[index])),
        emphasisRowsIndices: ui.rows.flatMap((row, index) => (row.className === 'emphasis' ? [index] : [])),
        group: ROUTE_TOKENS.resultsData,
        pageBreakBefore: !invalidModifications.length,
      },
      ...this.buildMarkerLegendSections(legend, ROUTE_TOKENS.resultsData),
      ...(ui.auxiliaryEquipmentRows.length ? [{
        type: 'summary-table' as const,
        title: 'Auxiliary Equipment',
        headers: [AUXILIARY_EQUIPMENT_TABLE_TITLE, ...this.buildHeaders(ui.modificationNames.filter(isValidColumn)).slice(1)],
        rows: ui.auxiliaryEquipmentRows.map(row => this.rowToStrings({ ...row, modifications: row.modifications.filter(isValidColumn) })),
        emphasisRowsIndices: [ui.auxiliaryEquipmentRows.length - 1],
        group: ROUTE_TOKENS.resultsData,
      }] : []),
    ];
  }

  /** An invalid modification has no trustworthy results, so the export leaves it out and this warning explains why it is missing. */
  private buildInvalidModificationSections(group: string, pageBreakBefore = false): AlertSection[] {
    const invalidModifications = this.validityService.invalidModifications();
    return invalidModifications.length ? [{
      type: 'alert',
      title: 'Invalid Modifications (Omitted)',
      lines: invalidModifications.map(modification => `${modification.name}: ${modification.errors.join(', ')}`),
      group,
      pageBreakBefore,
    }] : [];
  }

  private isScenarioValid(id: string): boolean {
    return this.validityService.scenarioValidity(id).isValid;
  }

  /**
   * @param modificationNames the table's modification columns, in order
   * @returns an array filter callback that keeps the cells of valid modification columns
   */
  private isValidModificationColumn(modificationNames: ModificationNameCell[]): (cell: unknown, index: number) => boolean {
    return (_, index) => this.isScenarioValid(modificationNames[index].id);
  }

  /** One chart set per modification so the pies and comparison bar paginate together; only the first chart forces a page break. */
  private buildReportGraphsSections(ui: ReportGraphsUI): Array<ChartSection | AlertSection> {
    const [baseline, ...allModifications] = ui.scenarios;
    const modifications = allModifications.filter(modification => this.isScenarioValid(modification.id));
    const group = ROUTE_TOKENS.reportGraphs;
    const invalidModifications = this.buildInvalidModificationSections(group, true);
    const render = (chart: { traces: unknown[]; layout: object }) => () => renderPlotlyChart(this.chartRenderService, chart);

    if (!modifications.length) {
      const cells = [{ valuesAndLabels: baseline.lossValuesAndLabels, unit: ui.lossUnit, label: 'Loss Distribution' }];
      if (baseline.deliverValuesAndLabels.length) {
        cells.push({ valuesAndLabels: baseline.deliverValuesAndLabels, unit: ui.deliverUnit, label: 'Heat Delivered' });
      }
      return [...invalidModifications, {
        type: 'chart', title: `${baseline.name} Energy Distribution`, group, pageBreakBefore: !invalidModifications.length,
        imageDataProvider: render(this.phastChartsService.buildPieChart(cells)),
      }];
    }

    return [...invalidModifications, ...modifications.flatMap((modification, index) => {
      const sections: ChartSection[] = [{
        type: 'chart', title: `Loss Distribution ${EM_DASH} Baseline vs. ${modification.name}`, group, pageBreakBefore: !invalidModifications.length && index === 0,
        imageDataProvider: render(this.phastChartsService.buildPieChart([
          { valuesAndLabels: baseline.lossValuesAndLabels, unit: ui.lossUnit, label: 'Baseline' },
          { valuesAndLabels: modification.lossValuesAndLabels, unit: ui.lossUnit, label: modification.name },
        ])),
      }];
      if (baseline.deliverValuesAndLabels.length || modification.deliverValuesAndLabels.length) {
        sections.push({
          type: 'chart', title: `Heat Delivered ${EM_DASH} Baseline vs. ${modification.name}`, group,
          imageDataProvider: render(this.phastChartsService.buildPieChart([
            { valuesAndLabels: baseline.deliverValuesAndLabels, unit: ui.deliverUnit, label: 'Baseline' },
            { valuesAndLabels: modification.deliverValuesAndLabels, unit: ui.deliverUnit, label: modification.name },
          ])),
        });
      }
      sections.push({
        type: 'chart', title: `Baseline vs. ${modification.name} Loss Comparison`, group,
        imageDataProvider: render(this.phastChartsService.buildLossBarChart([baseline, modification].map(scenario => ({
          name: scenario.name,
          labels: scenario.lossValuesAndLabels.map(item => item.label),
          values: scenario.lossValuesAndLabels.map(item => item.value),
        })), ui.lossUnit)),
      });
      return sections;
    })];
  }

  private buildSankeySections(ui: ReportSankeyUI): Array<ChartSection | AlertSection> {
    const invalidModifications = this.buildInvalidModificationSections(ROUTE_TOKENS.reportSankey, true);
    return [...invalidModifications, ...ui.scenarios.filter(scenario => this.isScenarioValid(scenario.id)).map((scenario, index): ChartSection => ({
      type: 'chart',
      title: `${scenario.name} Sankey`,
      group: ROUTE_TOKENS.reportSankey,
      pageBreakBefore: !invalidModifications.length && index === 0,
      aspectRatio: 1400 / 500,
      imageDataProvider: () => this.phastChartsService.renderSankeyAsImage(scenario.phast, scenario.settings),
    }))];
  }

  private buildInputSummarySections(ui: InputSummaryUI): Array<SummaryTableSection | TextSection> {
    const headers = this.buildHeaders(ui.modificationNames);
    const rows: string[][] = [];
    const subGroupHeaderIndices: number[] = [];
    const { suffixes, legend } = numberEnergySourceMarkers(ui.categories.map(category => category.marker));
    ui.categories.forEach((category, index) => category.sections.forEach(section => {
      const label = toPdfText(decodeHtmlEntities(section.label)) + suffixes[index];
      appendSubGroup(rows, subGroupHeaderIndices, headers.length, label, section.rows.map(row => this.rowToStrings(row)));
    }));
    return [
      {
        type: 'summary-table',
        title: 'Input Summary',
        headers,
        rows,
        subGroupHeaderIndices,
        group: ROUTE_TOKENS.inputSummary,
        pageBreakBefore: true,
      },
      ...this.buildMarkerLegendSections(legend, ROUTE_TOKENS.inputSummary),
    ];
  }

  private buildMarkerLegendSections(legend: string[], group: string): TextSection[] {
    return legend.length
      ? [{ type: 'text', title: 'Results specific to Energy Source Type', content: toPdfText(legend.join('\n')), group }]
      : [];
  }

  private buildHeaders(modificationNames: ModificationNameCell[]): string[] {
    return ['', 'Baseline', ...modificationNames.map(modification => toPdfText(decodeHtmlEntities(modification.name)))];
  }

  /** @param labelSuffix appended to the label, e.g. an energy source marker's note number */
  private rowToStrings(row: ReportTableRow, labelSuffix = ''): string[] {
    const toText = (cell: ReportColumnCell): string =>
      row.display === 'list' && cell.value ? toPdfText(decodeHtmlEntities(String(cell.value))).split('\n').join(', ') : toPdfText(decodeHtmlEntities(formatCell(cell)));
    return [
      toPdfText(labelWithUnits(row.label, row.units ? `(${row.units})` : undefined)) + labelSuffix,
      toText(row.baseline),
      ...row.modifications.map(toText),
    ];
  }
}
