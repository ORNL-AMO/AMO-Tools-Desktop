/**
 * Golden master for the report. Single-source fixtures run through the real results engine and the Executive Summary and
 * Results Data services, and every row is compared with `snapshots/report-values.snap.json`. Those values were captured
 * from this module and checked against the legacy executive summary, so a failure means the report changed, not the snapshot.
 * Legacy has no auxiliary equipment, so the aux rows come from synthetic power-meter items and were checked by hand.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PhastResultsService } from '../../phast/phast-results.service';
import { MeteredEnergyService } from '../../phast/metered-energy/metered-energy.service';
import { DesignedEnergyService } from '../../phast/designed-energy/designed-energy.service';
import { FeatureFlagService } from '../../shared/feature-flag.service';
import { ReportTableRow } from '../../shared/report-builder/models/report-ui-models';
import { Settings } from '../../shared/models/settings';
import { AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { CalculatorSuiteApiService } from '../../tools-suite-api/calculator-suite-api.service';
import { AuxiliaryEquipmentFormService, newAuxiliaryEquipmentItem } from '../auxiliary-equipment/auxiliary-equipment-form.service';
import { AuxiliaryEquipmentMeasurementMethod } from '../models/auxiliary-equipment';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { PHAST } from '../models/phast';
import { ExecutiveSummaryResultsService } from '../report/executive-summary/executive-summary-results.service';
import { ResultsDataResultsService } from '../report/results-data/results-data-results.service';
import { AuxiliaryEquipmentResultsService } from '../services/auxiliary-equipment-results.service';
import { ModificationService } from '../services/modification.service';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingResultsService } from '../services/process-heating-results.service';
import { buildPhastServices } from './snapshot.helper';
import { FIXTURES } from './snapshot-fixtures';

/** Power-meter readings in kW for each scenario's synthetic auxiliary equipment. */
interface AuxiliaryEquipmentPower {
  baseline: number[];
  modification: number[];
}

/* eslint-disable @typescript-eslint/no-require-imports */
const CASES: { name: string; fixture: any; auxiliaryEquipmentPower?: AuxiliaryEquipmentPower }[] = [
  {
    name: 'Process Heating - Fuel Example',
    fixture: require('./fixtures/Process Heating - Fuel Example.json'),
    auxiliaryEquipmentPower: { baseline: [50, 30], modification: [50] },
  },
  { name: 'Steam Synthetic', fixture: require('./fixtures/Steam Synthetic.json') },
  { name: 'Induction melters - With Energy Exhaust', fixture: require('./fixtures/Induction melters - With Energy Exhaust.json') },
  { name: 'EAF Dummy Values', fixture: require('./fixtures/EAF Dummy Values.json') },
];
const EXPECTED = require('./snapshots/report-values.snap.json');
/* eslint-enable @typescript-eslint/no-require-imports */

/** No fixture has an implementation cost, so each modification gets one to cover the payback period. */
const IMPLEMENTATION_COST = 25000;

interface RowValues {
  label: string;
  units?: string;
  baseline: unknown;
  modifications: unknown[];
}

interface ReportValues {
  executiveSummary: Record<'summaryRows' | 'eafEnergyRows' | 'co2Rows' | 'costRows', RowValues[]>;
  resultsData: RowValues[];
  auxiliaryEquipmentRows: RowValues[];
}

function rowValues(rows: ReportTableRow[]): RowValues[] {
  return rows.map(row => ({
    label: row.label,
    units: row.units,
    baseline: row.baseline.value,
    modifications: row.modifications.map(cell => cell.value),
  }));
}

/**
 * @param powers power-meter readings in kW, one item each
 * @param hoursPerYear the scenario's operating hours
 * @returns one auxiliary equipment item per reading
 */
function powerMeterItems(powers: number[], hoursPerYear: number): AuxiliaryEquipmentItem[] {
  return powers.map((power, index) => ({
    ...newAuxiliaryEquipmentItem(hoursPerYear, true),
    id: `equipment-${index}`,
    name: `Equipment ${index + 1}`,
    measurementMethod: AuxiliaryEquipmentMeasurementMethod.POWER_METER,
    powerMeterData: { power },
  }));
}

describe('Report values', () => {
  let phastResultsService: PhastResultsService;
  let calculatorSuiteApiService: CalculatorSuiteApiService;

  beforeAll(async () => {
    const services = await buildPhastServices();
    phastResultsService = services.phastResultsService;
    calculatorSuiteApiService = new CalculatorSuiteApiService(
      services.suiteApiHelperService,
      services.toolsSuiteApiService,
      null as any, // SteamLeakApiService - not used by the auxiliary equipment calculation
    );
  });

  function buildReport(name: string): ReportValues {
    const { fixture, auxiliaryEquipmentPower } = CASES.find(candidate => candidate.name === name);
    const raw = fixture.assessments[0];
    const settings: Settings = raw.settings;
    const baseline: PHAST = structuredClone(raw.assessment.phast);
    const legacyModifications: LegacyModification[] = baseline.modifications as LegacyModification[];
    if (auxiliaryEquipmentPower) {
      baseline.auxiliaryEquipment = powerMeterItems(auxiliaryEquipmentPower.baseline, baseline.operatingHours.hoursPerYear);
    }
    const phasts: Record<string, PHAST> = { baseline };
    const modifications: ProcessHeatingModification[] = legacyModifications.map((modification, index) => {
      const id = `mod-${index}`;
      phasts[id] = { ...modification.phast, implementationCost: IMPLEMENTATION_COST };
      if (auxiliaryEquipmentPower) {
        phasts[id].auxiliaryEquipment = powerMeterItems(auxiliaryEquipmentPower.modification, modification.phast.operatingHours.hoursPerYear);
      }
      return { id, scenarioOverrides: { name: modification.phast.name } };
    });

    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingResultsService,
        ExecutiveSummaryResultsService,
        ResultsDataResultsService,
        AuxiliaryEquipmentResultsService,
        AuxiliaryEquipmentFormService,
        { provide: CalculatorSuiteApiService, useValue: calculatorSuiteApiService },
        { provide: PhastResultsService, useValue: phastResultsService },
        { provide: MeteredEnergyService, useValue: {} },
        { provide: DesignedEnergyService, useValue: {} },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal(settings),
            scenarioSettings: () => settings,
            readScenarioPhast: (scenario: string) => phasts[scenario],
            readScenarioField: (scenario: string, key: keyof PHAST) => phasts[scenario]?.[key],
            scenarioCalculationInput: (scenario: string) => phasts[scenario],
          },
        },
        { provide: ModificationService, useValue: { modifications: signal(modifications) } },
        { provide: FeatureFlagService, useValue: { showOperationalImpacts: signal(true) } },
      ],
    });
    const executiveSummary = TestBed.inject(ExecutiveSummaryResultsService).executiveSummaryUI();
    const resultsData = TestBed.inject(ResultsDataResultsService).resultsDataUI();

    return JSON.parse(JSON.stringify({
      executiveSummary: {
        summaryRows: rowValues(executiveSummary.summaryRows),
        eafEnergyRows: rowValues(executiveSummary.eafEnergyRows),
        co2Rows: rowValues(executiveSummary.co2Rows),
        costRows: rowValues(executiveSummary.costRows),
      },
      resultsData: rowValues(resultsData.rows),
      auxiliaryEquipmentRows: rowValues(resultsData.auxiliaryEquipmentRows),
    }));
  }

  for (const { name } of CASES) {
    it(`${name} matches the captured report values`, () => {
      expect(buildReport(name)).toEqual(EXPECTED[name]);
    });
  }

  it('reports the EAF energy used that legacy calculates', () => {
    const snapshots = FIXTURES.find(candidate => candidate.name === 'EAF Dummy Values').snapshots;
    const energyRows = buildReport('EAF Dummy Values').executiveSummary.eafEnergyRows;
    const legacyFields = {
      'Electrical': 'electricEnergyUsed',
      'Natural Gas': 'naturalGasUsed',
      'Coal Carbon': 'coalCarbonUsed',
      'Electrode': 'electrodeEnergyUsed',
      'Other Fuel': 'otherFuelUsed',
    };

    for (const [label, field] of Object.entries(legacyFields)) {
      const row = energyRows.find(candidate => candidate.label === label);
      expect(row.baseline).withContext(label).toBe(snapshots.baseline.annualEAFResults[field]);
      expect(row.modifications[0]).withContext(label).toBe(snapshots.modification_0.annualEAFResults[field]);
    }
  });
});
