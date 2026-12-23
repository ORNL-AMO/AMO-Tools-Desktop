import { migratePumpEfficiencies, physicalPumpStyle } from '../shared/pump-efficiency';
import { PSAT } from '../shared/models/psat';
import { canonical, imperial, initializeMotorDrivenServices, MotorDrivenServices, pumpInputs } from './motor-driven-regression-tests/scenarios';
import { UntypedFormBuilder } from '@angular/forms';
import { AchievableEfficiencyService } from '../calculator/pumps/achievable-efficiency/achievable-efficiency.service';
import { AchievableEfficiencyGraphComponent } from '../calculator/pumps/achievable-efficiency/achievable-efficiency-graph/achievable-efficiency-graph.component';
import { SpecificSpeedGraphComponent } from '../calculator/pumps/specific-speed/specific-speed-graph/specific-speed-graph.component';
import { SpecificSpeedService } from '../calculator/pumps/specific-speed/specific-speed.service';
import { PsatService } from '../psat/psat.service';
import { CompareService } from '../psat/compare.service';
import { PsatWarningService } from '../psat/psat-warning.service';
import { PumpFluidService } from '../psat/pump-fluid/pump-fluid.service';
import { MotorService } from '../psat/motor/motor.service';
import { FieldDataService } from '../psat/field-data/field-data.service';
import { AssessmentCo2SavingsService } from '../shared/assessment-co2-savings/assessment-co2-savings.service';
import { ChangeDetectorRef, SimpleChange } from '@angular/core';
import { PsatReportComponent } from '../psat/psat-report/psat-report.component';
import { PsatReportRollupService } from '../report-rollup/psat-report-rollup.service';
import { ExportToJustifiPsatService } from '../shared/export-to-justifi-modal/export-to-justifi-services/export-to-justifi-psat.service';
import { SettingsDbService } from '../indexedDb/settings-db.service';
import { Assessment } from '../shared/models/assessment';
import { PsatSummaryCardComponent } from '../dashboard/directory-dashboard/directory-items/assessment-item/psat-summary-card/psat-summary-card.component';
import { PsatDiagramComponent } from '../psat/psat-diagram/psat-diagram.component';
import { PsatSankeyComponent } from '../shared/psat-sankey/psat-sankey.component';
import { PsatChartsService } from '../psat/services/psat-charts.service';
import { PlotlyService } from 'angular-plotly.js';
import { TestBed } from '@angular/core/testing';
import * as ExcelJS from 'exceljs';

describe('HI 2020 pump-efficiency production WASM integration', () => {
  let services: MotorDrivenServices;
  beforeAll(async () => {
    services = await initializeMotorDrivenServices();
    const forms = new UntypedFormBuilder();
    services.psat = new PsatService(services.pumps, services.convert,
      new AssessmentCo2SavingsService(services.convert, forms), new PumpFluidService(forms),
      new MotorService(forms), new FieldDataService(forms));
  });

  it('preserves measured/modified energy, costs, efficiencies and report rounding after legacy migration', () => {
    for (const style of Array.from({length: 11}, (_, i) => i)) {
      for (const settings of [imperial, {...imperial, unitsOfMeasure: 'Metric', powerMeasurement: 'kW', flowMeasurement: 'm3/h', distanceMeasurement: 'm'}]) {
        // Out-of-reference-range saved estimates remain usable supplied efficiencies.
        const input = pumpInputs({pump_style: style, pump_specified: 86.95734532125274, flow_rate: style === 4 ? 2000 : 1840});
        if (settings.flowMeasurement !== 'gpm') {
          input.flow_rate = services.convert.value(input.flow_rate).from('gpm').to(settings.flowMeasurement);
          input.head = services.convert.value(input.head).from('ft').to(settings.distanceMeasurement);
          input.motor_rated_power = services.convert.value(input.motor_rated_power).from('hp').to(settings.powerMeasurement);
        }
        const normalized = services.psat.convertInputs(input, settings);
        const psat: PSAT = {inputs: structuredClone(input), modifications: [{id: 'saved', psat: {inputs: structuredClone(input)}}]};
        const before = canonical({existing: services.pumps.resultsExisting(normalized), modified: services.pumps.resultsModified(normalized)});
        migratePumpEfficiencies(psat);
        const after = canonical({existing: services.pumps.resultsExisting(services.psat.convertInputs(psat.inputs, settings)),
          modified: services.pumps.resultsModified(services.psat.convertInputs(psat.modifications[0].psat.inputs, settings))});
        expect(after).withContext(`${style} ${settings.unitsOfMeasure}`).toEqual(before);
        expect(psat.inputs.pump_specified).toBe(input.pump_specified);
        const report = services.psat.roundResults({...services.pumps.resultsModified(services.psat.convertInputs(psat.modifications[0].psat.inputs, settings)), co2EmissionsOutput: 0});
        expect(report).toEqual(services.psat.roundResults({...services.pumps.resultsModified(normalized), co2EmissionsOutput: 0}));
      }
    }
  });

  it('uses updated reference values, plain limits and existing percentage conventions', () => {
    const estimate = services.pumps.pumpEfficiency(6, 2000, 2000, 1.107, 1, 137, 100);
    expect(estimate.average).toBeCloseTo(0.839835675595905, 12);
    expect(estimate.max).toBeCloseTo(0.8673271191483607, 12);
    expect(services.pumps.achievableEfficiency(6, 990)).toBeCloseTo(6.59497374983, 10);
    expect(services.pumps.pumpEfficiencyLimits(4).maximumFlowRate).toBe(1300);
    expect(services.psat.pumpEfficiency(6, 2000, 2000, 1.107, 1, 137, 100, imperial)).toEqual({average: 0.8398, max: 0.8673});
    const metricSettings = {...imperial, flowMeasurement: 'm3/h', distanceMeasurement: 'm'};
    const flow = services.convert.value(2000).from('gpm').to('m3/h');
    const head = services.convert.value(137).from('ft').to('m');
    expect(services.psat.pumpEfficiency(6, flow, 2000, 1.107, 1, head, 100, metricSettings))
      .toEqual({average: 0.8398, max: 0.8673});
  });

  it('refuses unavailable duties without passing a supplied efficiency through an HI estimate', () => {
    for (const style of [4, 11, 12]) {
      const result = services.pumps.pumpEfficiency(style, 2000, 2000, 1.107, 1, 137, 80);
      expect(Number.isNaN(result.average)).toBeTrue();
      expect(Number.isNaN(result.max)).toBeTrue();
    }
    expect(Number.isNaN(services.pumps.achievableEfficiency(9, 500))).toBeTrue();
  });

  it('accepts exact metric flow endpoints without admitting out-of-range estimates', () => {
    const style = 4;
    const metricSettings = {...imperial, flowMeasurement: 'm3/h', distanceMeasurement: 'm'};
    const limits = services.psat.pumpEfficiencyLimits(style, metricSettings);
    const head = services.convert.value(137).from('ft').to('m');
    const estimate = (flow: number) => services.psat.pumpEfficiency(style, flow, 2000, 1.107, 1, head, 100, metricSettings);
    const minimum = estimate(limits.minimumFlowRate);
    const maximum = estimate(limits.maximumFlowRate);
    expect(minimum.max).toBeGreaterThan(0);
    expect(maximum.max).toBeGreaterThan(0);
    expect(minimum).toEqual(services.psat.pumpEfficiency(style, 300, 2000, 1.107, 1, 137, 100, imperial));
    expect(maximum).toEqual(services.psat.pumpEfficiency(style, 1300, 2000, 1.107, 1, 137, 100, imperial));
    expect(Number.isNaN(estimate(limits.minimumFlowRate - 0.001).max)).toBeTrue();
    expect(Number.isNaN(estimate(limits.maximumFlowRate + 0.001).max)).toBeTrue();
  });

  it('plots complete inclusive speed ranges and rejects out-of-range calculated points', () => {
    const forms = new UntypedFormBuilder();
    const speed = new SpecificSpeedService(forms, services.convert);
    const graph = new SpecificSpeedGraphComponent(services.psat, speed, null, null);
    graph.speedForm = speed.initForm(imperial);
    for (const style of [6, 9]) {
      graph.speedForm.controls.pumpType.setValue(style);
      const limits = services.psat.pumpEfficiencyLimits(style);
      const data = graph.getLineTraceData();
      expect(data.x[0]).toBe(limits.minimumSpecificSpeed);
      expect(data.x[data.x.length - 1]).toBe(limits.maximumSpecificSpeed);
      expect(data.y.every(Number.isFinite)).toBeTrue();
    }
    graph.speedForm.controls.pumpType.setValue(9);
    graph.speedForm.controls.pumpRPM.setValue(1);
    graph.specificSpeedChart = speed.specificSpeedChart.getValue();
    graph.selectedDataPoints = [];
    graph.setCalculatedTrace();
    expect(graph.validCurrentSpeed).toBeFalse();
    expect(graph.specificSpeedChart.data[1]?.x ?? []).toEqual([]);
  });

  it('uses the selected flow range in either unit system and never saves an unavailable clicked point', () => {
    const forms = new UntypedFormBuilder();
    const service = new AchievableEfficiencyService(forms, services.convert);
    const graph = new AchievableEfficiencyGraphComponent(services.psat, service, null, null);
    graph.settings = imperial;
    graph.efficiencyForm = service.getFormFromObj({pumpType: 4, flowRate: 400, rpm: 2000,
      kinematicViscosity: 1.107, stageCount: 1, head: 137, pumpEfficiency: 100});
    graph.efficiencyChart = service.efficiencyChart.getValue();
    graph.selectedDataPoints = [];
    expect(graph.setXRange().range).toEqual({min: 300, max: 1300});
    expect(graph.getCurrentPoints(true, 2000)).toEqual([]);
    expect(() => graph.createDataPoints({points: [{x: 2000}]})).not.toThrow();
    expect(graph.selectedDataPoints).toEqual([]);
    graph.selectedDataPoints = [{id: 'legacy', x: 2000, y: 83, calculationMethod: 'legacy'}];
    expect(graph.setXRange().range.max).toBe(1300);
    expect(graph.efficiencyChart.layout.xaxis.range[1]).toBe(2000);
    expect(graph.getMaxData().x).not.toContain(2000);
    graph.selectedDataPoints = [];
    const usMaximum = graph.getMaxData();
    for (const flowMeasurement of ['m3/h', 'm3/min']) {
      graph.settings = {...imperial, flowMeasurement};
      const range = graph.setXRange().range;
      expect(range.max).toBeCloseTo(services.convert.value(1300).from('gpm').to(flowMeasurement), 10);
      for (const curve of [graph.getAvgData(), graph.getMaxData()]) {
        expect(curve.x[0]).toBe(range.min);
        expect(curve.x[curve.x.length - 1]).toBe(range.max);
        expect(curve.x.length).toBe(usMaximum.x.length);
      }
      const midpoint = Math.floor(usMaximum.x.length / 2);
      expect(Number(graph.getMaxData().y[midpoint])).toBeCloseTo(Number(usMaximum.y[midpoint]), 2);
    }
  });

  it('plots a curve when the specific-speed limit leaves less than one normal flow interval', () => {
    const service = new AchievableEfficiencyService(new UntypedFormBuilder(), services.convert);
    const graph = new AchievableEfficiencyGraphComponent(services.psat, service, null, null);
    graph.settings = imperial;
    graph.efficiencyForm = service.getFormFromObj({pumpType: 6, flowRate: 101, rpm: 1800,
      kinematicViscosity: 1, stageCount: 1, head: 4.108116225711614, pumpEfficiency: 100});
    graph.efficiencyChart = service.efficiencyChart.getValue();

    for (const curve of [graph.getAvgData(), graph.getMaxData()]) {
      expect(curve.x.length).toBeGreaterThanOrEqual(2);
      expect(curve.x[0]).toBe(100);
      expect(Number(curve.x.at(-1))).toBeCloseTo(102, 8);
    }
  });

  it('preserves real measured modifications with no saved optimum through migration and comparison', () => {
    const baseline = pumpInputs({whatIfScenario: false});
    const measured = pumpInputs({whatIfScenario: false, pump_specified: null, motor_field_power: 70});
    const before = services.psat.resultsExisting(structuredClone(measured), imperial);
    const assessment: PSAT = {inputs: baseline, modifications: [{id: 'measured', psat: {inputs: measured}}]};
    migratePumpEfficiencies(assessment);
    expect(measured.pumpEfficiencyModel.source).toBe('needs-review');
    expect(services.psat.isPsatValid(measured, false, imperial).isValid).toBeTrue();
    const comparison = services.psat.getPsatResults(baseline, imperial, measured);
    expect(comparison.modificationResults).toEqual(before);
    expect(comparison.modificationResults.annual_cost).toBeGreaterThan(0);
    expect(comparison.percentSavings).toBeLessThan(100);
  });

  it('rejects unsupported HI duties consistently and never reports their empty output as savings', () => {
    const baseline = pumpInputs({whatIfScenario: false});
    const unavailable = pumpInputs({whatIfScenario: true, pump_style: 4, flow_rate: 2000,
      pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}});
    expect(services.psat.isPsatValid(unavailable, false, undefined).isValid).toBeFalse();
    expect(services.psat.isPsatValid(unavailable, false, imperial).isValid).toBeFalse();
    const comparison = services.psat.getPsatResults(baseline, imperial, unavailable);
    expect(comparison.baselineResults.annual_cost).toBeGreaterThan(0);
    expect(comparison.annualSavings).toBe(0);
    expect(comparison.percentSavings).toBe(0);
    expect(comparison.co2EmissionsSavings).toBe(0);
    const report = new PsatReportComponent(null, null, null, services.psat, null);
    const baselineScenario: PSAT = {inputs: baseline};
    const invalidScenario: PSAT = {inputs: unavailable};
    baselineScenario.outputs = report.getResults(baselineScenario, imperial, true);
    invalidScenario.outputs = report.getResults(invalidScenario, imperial, false);
    expect(invalidScenario.valid.isValid).toBeFalse();
    expect(report.getSavingsPercentage(baselineScenario, invalidScenario)).toBe(0);
    expect(report.getPaybackPeriod(baselineScenario, invalidScenario)).toBe(0);
  });

  it('retains saved achievable points across unavailable-to-valid refreshes without duplicate current rows', () => {
    const forms = new UntypedFormBuilder();
    const service = new AchievableEfficiencyService(forms, services.convert);
    const cd = jasmine.createSpyObj<ChangeDetectorRef>('cd', ['detectChanges']);
    const graph = new AchievableEfficiencyGraphComponent(services.psat, service, cd, null);
    graph.settings = imperial;
    graph.efficiencyForm = service.getFormFromObj({pumpType: 6, flowRate: 7000, rpm: 2000,
      kinematicViscosity: 1.107, stageCount: 1, head: 137, pumpEfficiency: 100});
    graph.efficiencyChart = service.efficiencyChart.getValue();
    graph.pointColors = ['red', 'blue'];
    const saved = {id: 'saved', x: 400, y: 70, calculationMethod: 'legacy' as const};
    graph.selectedDataPoints = [{id: undefined, x: 100, y: 60}, saved];
    graph.setMaxAndAvgPoints();
    expect(graph.selectedDataPoints).toEqual([saved]);
    graph.efficiencyForm.controls.flowRate.setValue(2000);
    graph.setMaxAndAvgPoints();
    graph.setMaxAndAvgPoints();
    expect(graph.selectedDataPoints.length).toBe(2);
    expect(graph.selectedDataPoints[0].id).toBeUndefined();
    expect(graph.selectedDataPoints[1]).toBe(saved);
  });

  it('renders all historical speed points and recomputes clicked values before attributing HI provenance', () => {
    const forms = new UntypedFormBuilder();
    const service = new SpecificSpeedService(forms, services.convert);
    const cd = jasmine.createSpyObj<ChangeDetectorRef>('cd', ['detectChanges']);
    const graph = new SpecificSpeedGraphComponent(services.psat, service, cd, null);
    graph.speedForm = service.initForm(imperial);
    graph.speedForm.controls.pumpType.setValue(6);
    graph.speedForm.controls.pumpRPM.setValue(1);
    service.selectedDataPoints.next([{pointColor: 'red', x: 7000, y: 99, calculationMethod: 'legacy'},
      {pointColor: 'blue', x: 990, y: 88, calculationMethod: 'legacy'}]);
    graph.pointColors = ['red', 'blue'];
    graph.renderChart();
    expect(graph.dataPointTraces.length).toBe(2);
    const count = graph.selectedDataPoints.length;
    graph.createDataPoint({points: [{x: 7000, y: 99}]});
    expect(graph.selectedDataPoints.length).toBe(count);
    graph.createDataPoint({points: [{x: 990, y: 88}]});
    expect(graph.selectedDataPoints[count].y).toBe(6.59);
    expect(graph.selectedDataPoints[count].calculationMethod).toBe('hi-2020-pchip');
    expect(graph.selectedDataPoints[1].y).toBe(88);
  });

  it('omits unavailable rollup comparisons, retains original modification indexes and falls back to baseline', () => {
    const invalid = {id: 'invalid', psat: {name: 'Unavailable HI', inputs: pumpInputs({whatIfScenario: true,
      pump_style: 4, flow_rate: 2000, pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}})}};
    const measured = {id: 'measured', psat: {name: 'Measured', inputs: pumpInputs({whatIfScenario: false,
      pump_specified: null, motor_field_power: 70})}};
    const assessment: Assessment = {id: 1, name: 'Synthetic pump', type: 'PSAT',
      psat: {name: 'Baseline', setupDone: true, inputs: pumpInputs({whatIfScenario: false}), modifications: [invalid, measured]}};
    migratePumpEfficiencies(assessment.psat);
    const item = {assessment, settings: {...imperial, pumpsRollupUnit: 'MWh'}};
    const rollup = new PsatReportRollupService(services.psat, services.convert);
    rollup.psatAssessments.next([item]);
    rollup.setAllPsatResults([item]);
    expect(rollup.allPsatResults[0].modificationIndexes).toEqual([1]);
    rollup.initPsatCompare();
    expect(rollup.selectedPsats.value[0].selectedIndex).toBe(1);
    rollup.setResultsFromSelected(rollup.selectedPsats.value);
    rollup.setTotals(item.settings);
    expect(rollup.totals.savingPotential).toBeGreaterThan(0);
    expect(rollup.totals.savingPotential).toBeLessThan(rollup.selectedPsatResults[0].baselineResults.annual_cost);
    assessment.psat.modifications = [invalid];
    rollup.setAllPsatResults([item]);
    rollup.initPsatCompare();
    expect(rollup.selectedPsats.value[0].selectedIndex).toBe(-1);
    rollup.setResultsFromSelected(rollup.selectedPsats.value);
    rollup.setTotals(item.settings);
    expect(rollup.totals.savingPotential).toBe(0);
    rollup.setResultsFromSelected([{...rollup.selectedPsats.value[0], modification: invalid.psat, selectedIndex: 0}]);
    expect(rollup.selectedPsatResults).toEqual([]);
  });

  it('does not export an unavailable HI duty as full baseline energy savings', () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Assessments');
    workbook.addWorksheet('Energy_Efficiency_Measures');
    const settings = jasmine.createSpyObj<SettingsDbService>('settings', ['getByAssessmentId']);
    settings.getByAssessmentId.and.returnValue(imperial);
    const exporter = new ExportToJustifiPsatService(services.psat, settings);
    const assessment: Assessment = {id: 1, name: 'Synthetic pump', type: 'PSAT',
      psat: {setupDone: true, inputs: pumpInputs({whatIfScenario: false}), modifications: [{id: 'unavailable',
        psat: {inputs: pumpInputs({whatIfScenario: true, pump_style: 4, flow_rate: 2000,
          pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}})}}]}};
    expect(exporter.fillPSATWorksheet(workbook, assessment, 2, 2)).toBe(2);
    expect(worksheet.getCell('E2').value).toBeGreaterThan(0);
    expect(worksheet.getCell('G2').value).toBeNull();
  });

  it('keeps dashboard, Sankey and diagram measured results available while validating HI duties with settings', () => {
    const measured: PSAT = {inputs: pumpInputs({whatIfScenario: false, pump_specified: null})};
    migratePumpEfficiencies(measured);
    const expected = services.psat.resultsExisting(structuredClone(measured.inputs), imperial);
    const summary = new PsatSummaryCardComponent(services.psat, null, null);
    summary.psatResults = expected;
    expect(summary.getResults(measured, imperial, false)).toEqual(expected);
    const diagram = new PsatDiagramComponent(services.psat, services.convert);
    expect(diagram.getResults(measured, imperial, true)).toEqual(expected);
    TestBed.configureTestingModule({providers: [{provide: PsatService, useValue: services.psat},
      {provide: PlotlyService, useValue: {}}, {provide: PsatChartsService, useValue: {}}]});
    const sankey = TestBed.runInInjectionContext(() => new PsatSankeyComponent());
    sankey.psat = measured;
    sankey.settings = imperial;
    sankey.isBaseline = false;
    sankey.getChartData();
    expect(sankey.validPsat.isValid).toBeTrue();
    expect(sankey.selectedResults).toEqual(expected);
    const validHI: PSAT = {inputs: pumpInputs({whatIfScenario: true, pump_style: 6,
      pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}})};
    expect(summary.getResults(validHI, imperial, false).annual_cost).toBeGreaterThan(0);
    expect(validHI.valid.isValid).toBeTrue();
  });
  it('gates incomplete HI form duties and unrecognized pump types before calling WASM', () => {
    const inputs = pumpInputs({pump_style: 6, whatIfScenario: true,
      pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}});
    for (const field of ['flow_rate', 'head', 'pump_rated_speed', 'kinematic_viscosity', 'stages'] as const) {
      for (const value of [null, undefined]) {
        const incomplete = {...inputs, [field]: value};
        expect(services.psat.getEfficiencyForDuty(incomplete, imperial)).withContext(field).toBeNaN();
        expect(services.psat.isPsatValid(incomplete, false, imperial).isValid).withContext(field).toBeFalse();
      }
    }
    expect(services.pumps.pumpEfficiency(99, 2000, 2000, 1.107, 1, 137, 80).max).toBeNaN();
  });

  it('uses HI bounds for what-if flow warnings and keeps measured baselines valid without a supplied optimum', () => {
    const compare = new CompareService(services.psat, services.convert);
    const warnings = new PsatWarningService(services.psat, compare, services.convert);
    const duty = pumpInputs({pump_style: 4, flow_rate: 300, head: 137, pump_rated_speed: 2000, stages: 1,
      whatIfScenario: true, pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}});
    expect(warnings.checkFieldData({inputs: duty}, imperial, false).flowError).toBeNull();
    expect(warnings.checkFieldData({inputs: {...duty, flow_rate: 2000}}, imperial, false).flowError).toContain(`300 to ${(1300).toLocaleString()}`);

    const measured = pumpInputs({pump_style: 11, pump_specified: null, whatIfScenario: false,
      pumpEfficiencyModel: {version: 1, source: 'needs-review', originalPumpStyle: 6}});
    expect(services.psat.isPsatValid(measured, true, imperial).isValid).toBeTrue();
    expect(services.psat.resultsExisting(measured, imperial).annual_energy).toBeGreaterThan(0);
  });

  it('keeps HI flow limits valid through settings conversion and prints limits that can be entered', () => {
    const inputs = pumpInputs({pump_style: 6, flow_rate: 100, head: 50, pump_rated_speed: 2000,
      pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}});
    const psat: PSAT = {inputs};
    const metricSettings = {...imperial, flowMeasurement: 'm3/h', distanceMeasurement: 'm'};
    const expected = services.psat.getEfficiencyForDuty(inputs, imperial);
    expect(expected).toBeGreaterThan(0);
    services.psat.convertExistingData(psat, imperial, metricSettings);
    expect(inputs.flow_rate).toBe(services.psat.pumpEfficiencyLimits(6, metricSettings).minimumFlowRate);
    expect(services.psat.getEfficiencyForDuty(inputs, metricSettings)).toBe(expected);
    const message = services.psat.pumpEfficiencyRangeMessage(6, metricSettings);
    expect(message).toContain((22.713).toLocaleString());
    expect(services.psat.getEfficiencyForDuty({...inputs, flow_rate: 22.713}, metricSettings)).toBeGreaterThan(0);
    services.psat.convertExistingData(psat, metricSettings, imperial);
    expect(inputs.flow_rate).toBe(100);
    expect(services.psat.getEfficiencyForDuty(inputs, imperial)).toBe(expected);
  });

  it('uses the current duty for opted-in HI calculations and leaves saved and supplied values intact', () => {
    const inputs = pumpInputs({whatIfScenario: true, pump_style: 6, flow_rate: 2000, head: 137, pump_rated_speed: 2000,
      stages: 1, kinematic_viscosity: 1.107, pump_specified: 70.83, pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}});
    const current = services.psat.getEfficiencyForDuty(inputs, imperial);
    expect(current).toBeCloseTo(86.73, 2);
    const supplied = {...inputs, pump_style: 11, pumpEfficiencyModel: {version: 1 as const, source: 'specified' as const}};
    const expected = services.psat.resultsModified({...supplied, pump_specified: current}, imperial);
    expect(services.psat.resultsModified(inputs, imperial)).toEqual(expected);
    expect(services.psat.resultsModified(supplied, imperial).pump_efficiency).toBeCloseTo(70.83, 2);
    expect(inputs.pump_specified).toBe(70.83);
  });

  it('compares physical types even when both saved scenarios use a supplied efficiency', () => {
    const baseline: PSAT = {inputs: pumpInputs({pump_style: 6})};
    const modification: PSAT = {inputs: pumpInputs({pump_style: 4})};
    migratePumpEfficiencies(baseline);
    migratePumpEfficiencies(modification);
    expect(baseline.inputs.pump_style).toBe(11);
    expect(modification.inputs.pump_style).toBe(11);
    const comparison = new CompareService(services.psat, services.convert);
    expect(comparison.isPumpTypeDifferent(baseline, modification)).toBeTrue();
    expect(comparison.isPumpTypeDifferent(baseline, baseline)).toBeFalse();
    expect(comparison.isPumpTypeDifferent(baseline, {inputs: pumpInputs({pump_style: 11})})).toBeFalse();
  });

  it('uses the US specific-speed convention with either set of input units', () => {
    const speed = new SpecificSpeedService(new UntypedFormBuilder(), services.convert);
    const graph = new SpecificSpeedGraphComponent(services.psat, speed, null, null);
    graph.settings = imperial;
    graph.speedForm = speed.initForm(imperial);
    const usSpecificSpeed = graph.getSpecificSpeed();
    expect(usSpecificSpeed).toBeCloseTo(1172.398, 3);
    graph.settings = {...imperial, flowMeasurement: 'L/s', distanceMeasurement: 'm'};
    graph.speedForm.patchValue({flowRate: services.convert.value(2000).from('gpm').to('L/s'),
      head: services.convert.value(277).from('ft').to('m')});
    expect(graph.getSpecificSpeed()).toBeCloseTo(usSpecificSpeed, 8);
    expect(services.psat.achievableEfficiency(0, graph.getSpecificSpeed()))
      .toBe(services.psat.achievableEfficiency(0, usSpecificSpeed));
  });

  it('keeps a specific-speed endpoint available after equivalent metric conversion', () => {
    const metricSettings = {...imperial, flowMeasurement: 'm3/h', distanceMeasurement: 'm'};
    const rpm = 5958.172136720008;
    const flow = services.convert.value(100).from('gpm').to('m3/h');
    const head = services.convert.value(20).from('ft').to('m');
    const us = services.psat.pumpEfficiency(0, 100, rpm, 1.107, 1, 20, 100, imperial);
    expect(us.max).toBeGreaterThan(0);
    expect(services.psat.pumpSpecificSpeed(0, rpm, flow, head, metricSettings)).toBe(6300);
    const metric = services.psat.pumpEfficiency(0, flow, rpm, 1.107, 1, head, 100, metricSettings);
    expect(metric.max).toBe(us.max);
    // The average is on a rounding tie. The unit conversion can move it by one displayed increment.
    expect(Math.abs(metric.average - us.average)).toBeLessThan(0.00010001);
    expect(services.psat.pumpEfficiency(0, flow, rpm + 1, 1.107, 1, head, 100, metricSettings).max).toBeNaN();

    const psat: PSAT = {inputs: pumpInputs({pump_style: 0, flow_rate: flow, head, pump_rated_speed: rpm,
      stages: 1, kinematic_viscosity: 1.107, pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip'}})};
    services.psat.convertExistingData(psat, metricSettings, imperial);
    expect(services.psat.getEfficiencyForDuty(psat.inputs, imperial)).toBe(us.max * 100);
  });

  it('clears the current calculator markers for incomplete duty and resets the cleared graph', () => {
    const forms = new UntypedFormBuilder();
    const cd = jasmine.createSpyObj<ChangeDetectorRef>('cd', ['detectChanges']);
    const speedService = new SpecificSpeedService(forms, services.convert);
    const speed = new SpecificSpeedGraphComponent(services.psat, speedService, cd, null);
    speed.speedForm = speedService.initForm(imperial);
    speed.renderChart();
    expect(speed.validCurrentSpeed).toBeTrue();
    speed.speedForm.controls.head.setValue(null);
    speed.firstChange = false;
    speed.ngOnChanges({toggleCalculate: new SimpleChange(false, true, false)});
    expect(speed.validCurrentSpeed).toBeFalse();
    expect(speed.selectedDataPoints.length).toBe(0);

    const efficiencyService = new AchievableEfficiencyService(forms, services.convert);
    const efficiency = new AchievableEfficiencyGraphComponent(services.psat, efficiencyService, cd, null);
    efficiency.settings = imperial;
    efficiency.efficiencyForm = efficiencyService.getFormFromObj({pumpType: 6, flowRate: 2000, rpm: 2000,
      kinematicViscosity: 1.107, stageCount: 1, head: 137, pumpEfficiency: 100});
    efficiency.renderChart();
    expect(efficiency.validEfficiency).toBeTrue();
    efficiency.efficiencyForm.controls.head.setValue(null);
    efficiency.firstChange = false;
    efficiency.ngOnChanges({toggleCalculate: new SimpleChange(false, true, false)});
    expect(efficiency.validEfficiency).toBeFalse();
    expect(efficiency.selectedDataPoints.length).toBe(0);
    efficiencyService.selectedDataPoints.next([{id: 'old', x: 400, y: 70, calculationMethod: 'legacy'}]);
    efficiency.ngOnChanges({toggleResetData: new SimpleChange(false, true, false)});
    expect(efficiency.selectedDataPoints.length).toBe(0);
  });

  it('replots Specific Speed when a saved unsupported pump type changes to a supported type', () => {
    const cd = jasmine.createSpyObj<ChangeDetectorRef>('cd', ['detectChanges']);
    const speedService = new SpecificSpeedService(new UntypedFormBuilder(), services.convert);
    const graph = new SpecificSpeedGraphComponent(services.psat, speedService, cd, null);
    graph.settings = imperial;
    graph.speedForm = speedService.initForm(imperial);
    graph.speedForm.controls.pumpType.setValue(11);
    graph.renderChart();
    expect(graph.specificSpeedChart.data[0].x).toEqual([]);

    graph.firstChange = false;
    graph.speedForm.controls.pumpType.setValue(6);
    graph.ngOnChanges({toggleCalculate: new SimpleChange(false, true, false)});
    expect(graph.specificSpeedChart.data[0].x[0]).toBe(630);
    expect(graph.specificSpeedChart.data[0].x.at(-1)).toBe(6300);

    graph.speedForm.controls.pumpType.setValue(12);
    graph.ngOnChanges({toggleCalculate: new SimpleChange(true, false, false)});
    expect(graph.specificSpeedChart.data[0].x).toEqual([]);
    expect(graph.validCurrentSpeed).toBeFalse();
  });

  it('retains a subsequently edited physical style when selecting a supplied efficiency', () => {
    const forms = new PumpFluidService(new UntypedFormBuilder());
    const inputs = pumpInputs({pump_style: 6, pumpEfficiencyModel: {version: 1, source: 'hi-2020-pchip', originalPumpStyle: 6}});
    const form = forms.getFormFromObj(inputs);
    form.controls.pumpType.setValue(4);
    forms.getPsatInputsFromForm(form, inputs);
    form.controls.pumpType.setValue(11);
    form.controls.specifiedPumpEfficiency.setValue(83.123456);
    forms.getPsatInputsFromForm(form, inputs);
    expect(physicalPumpStyle(inputs)).toBe(4);
    expect(inputs.pump_specified).toBe(83.123456);
  });
});
