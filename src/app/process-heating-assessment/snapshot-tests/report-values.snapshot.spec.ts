/**
 * Golden master for the report. Single-source fixtures run through the real results engine and the Executive Summary and
 * Results Data services, and every row is compared with `snapshots/report-values.snap.json`. Those values were captured
 * from this module and checked against the legacy executive summary, so a failure means the report changed, not the snapshot.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PhastResultsService } from '../../phast/phast-results.service';
import { MeteredEnergyService } from '../../phast/metered-energy/metered-energy.service';
import { DesignedEnergyService } from '../../phast/designed-energy/designed-energy.service';
import { FeatureFlagService } from '../../shared/feature-flag.service';
import { ReportTableRow } from '../../shared/report-builder/models/report-ui-models';
import { Settings } from '../../shared/models/settings';
import { AuxiliaryEquipmentResults } from '../models/auxiliary-equipment';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { PHAST } from '../models/phast';
import { ExecutiveSummaryResultsService } from '../report/executive-summary/executive-summary-results.service';
import { ResultsDataResultsService } from '../report/results-data/results-data-results.service';
import { AuxiliaryEquipmentResultsService } from '../services/auxiliary-equipment-results.service';
import { ModificationService } from '../services/modification.service';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingResultsService } from '../services/process-heating-results.service';
import { buildPhastServices } from './snapshot.helper';

/* eslint-disable @typescript-eslint/no-require-imports */
const CASES: { name: string; fixture: any }[] = [
  { name: 'Process Heating - Fuel Example', fixture: require('./fixtures/Process Heating - Fuel Example.json') },
  { name: 'Steam Synthetic', fixture: require('./fixtures/Steam Synthetic.json') },
  { name: 'Induction melters - With Energy Exhaust', fixture: require('./fixtures/Induction melters - With Energy Exhaust.json') },
  { name: 'EAF Dummy Values', fixture: require('./fixtures/EAF Dummy Values.json') },
];
const EXPECTED = require('./snapshots/report-values.snap.json');
/* eslint-enable @typescript-eslint/no-require-imports */

/** No fixture has an implementation cost, so each modification gets one to cover the payback period. */
const IMPLEMENTATION_COST = 25000;

const NO_EQUIPMENT: AuxiliaryEquipmentResults = { items: [], isComplete: true, totalPower: 0, totalEnergyUse: 0, totalEnergyCost: 0 };

interface RowValues {
  label: string;
  units?: string;
  baseline: unknown;
  modifications: unknown[];
}

function rowValues(rows: ReportTableRow[]): RowValues[] {
  return rows.map(row => ({
    label: row.label,
    units: row.units,
    baseline: row.baseline.value,
    modifications: row.modifications.map(cell => cell.value),
  }));
}

describe('Report values', () => {
  let phastResultsService: PhastResultsService;

  beforeAll(async () => {
    phastResultsService = (await buildPhastServices()).phastResultsService;
  });

  for (const { name, fixture } of CASES) {
    it(`${name} matches the captured report values`, () => {
      const raw = fixture.assessments[0];
      const settings: Settings = raw.settings;
      const baseline: PHAST = structuredClone(raw.assessment.phast);
      const legacyModifications: LegacyModification[] = baseline.modifications as LegacyModification[];
      const phasts: Record<string, PHAST> = { baseline };
      const modifications: ProcessHeatingModification[] = legacyModifications.map((modification, index) => {
        const id = `mod-${index}`;
        phasts[id] = { ...modification.phast, implementationCost: IMPLEMENTATION_COST };
        return { id, scenarioOverrides: { name: modification.phast.name } };
      });

      TestBed.configureTestingModule({
        providers: [
          ProcessHeatingResultsService,
          ExecutiveSummaryResultsService,
          ResultsDataResultsService,
          { provide: PhastResultsService, useValue: phastResultsService },
          { provide: MeteredEnergyService, useValue: {} },
          { provide: DesignedEnergyService, useValue: {} },
          {
            provide: ProcessHeatingAssessmentService,
            useValue: {
              settingsSignal: signal(settings),
              scenarioSettings: () => settings,
              readScenarioPhast: (scenario: string) => phasts[scenario],
              scenarioCalculationInput: (scenario: string) => phasts[scenario],
            },
          },
          { provide: ModificationService, useValue: { modifications: signal(modifications) } },
          { provide: FeatureFlagService, useValue: { showOperationalImpacts: signal(true) } },
          { provide: AuxiliaryEquipmentResultsService, useValue: { scenarioResults: () => NO_EQUIPMENT } },
        ],
      });
      const executiveSummary = TestBed.inject(ExecutiveSummaryResultsService).executiveSummaryUI();
      const resultsData = TestBed.inject(ResultsDataResultsService).resultsDataUI();

      const actual = {
        executiveSummary: {
          summaryRows: rowValues(executiveSummary.summaryRows),
          eafEnergyRows: rowValues(executiveSummary.eafEnergyRows),
          co2Rows: rowValues(executiveSummary.co2Rows),
          costRows: rowValues(executiveSummary.costRows),
        },
        resultsData: rowValues(resultsData.rows),
      };

      expect(JSON.parse(JSON.stringify(actual))).toEqual(EXPECTED[name]);
    });
  }
});
