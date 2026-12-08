/**
 * Golden master for validity. Every fixture is loaded the way the resolver loads a saved assessment, and each scenario's
 * per-step validity is compared with `snapshots/validity.snap.json`, captured before validity read each step's own inputs.
 */
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PhastResultsService } from '../../phast/phast-results.service';
import { MeteredEnergyService } from '../../phast/metered-energy/metered-energy.service';
import { DesignedEnergyService } from '../../phast/designed-energy/designed-energy.service';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { SettingsService } from '../../settings/settings.service';
import { Settings } from '../../shared/models/settings';
import { AtmosphereFormService } from '../heat-balance/losses/atmosphere/atmosphere-form.service';
import { GasMaterialFormService } from '../heat-balance/losses/charge-material/gas-form/gas-material-form.service';
import { LiquidMaterialFormService } from '../heat-balance/losses/charge-material/liquid-form/liquid-material-form.service';
import { SolidMaterialFormService } from '../heat-balance/losses/charge-material/solid-form/solid-material-form.service';
import { CoolingFormService } from '../heat-balance/losses/cooling/cooling-form.service';
import { EnergyInputExhaustGasFormService } from '../heat-balance/losses/energy-input-exhaust-gas/energy-input-exhaust-gas-form.service';
import { EnergyInputFormService } from '../heat-balance/losses/energy-input/energy-input-form.service';
import { ExhaustGasFormService } from '../heat-balance/losses/exhaust-gas/exhaust-gas-form.service';
import { ExtendedSurfaceFormService } from '../heat-balance/losses/extended-surface/extended-surface-form.service';
import { FixtureFormService } from '../heat-balance/losses/fixture/fixture-form.service';
import { FlueGasFormService } from '../heat-balance/losses/flue-gas/flue-gas-form.service';
import { GasLeakageFormService } from '../heat-balance/losses/gas-leakage/gas-leakage-form.service';
import { OpeningFormService } from '../heat-balance/losses/opening/opening-form.service';
import { OtherFormService } from '../heat-balance/losses/other/other-form.service';
import { SlagFormService } from '../heat-balance/losses/slag/slag-form.service';
import { WallLossesFormService } from '../heat-balance/losses/wall-losses/wall-losses-form.service';
import { AuxiliaryEquipmentFormService } from '../auxiliary-equipment/auxiliary-equipment-form.service';
import { MeteredEnergyFormService } from '../metered-energy/metered-energy-form.service';
import { DesignedEnergyFormService } from '../designed-energy/designed-energy-form.service';
import { Losses, PHAST, PhastValid } from '../models/phast';
import { migrateLegacyPhast } from '../services/legacy-phast-migration.util';
import { pairLossEntriesForPhast } from '../services/loss-pairing.util';
import { ensureLossIdsForPhast } from '../services/scenario-merge.util';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingOperationsFormService } from '../services/process-heating-operations-form.service';
import { ProcessHeatingResultsService } from '../services/process-heating-results.service';
import { ProcessHeatingValidityService } from '../services/process-heating-validity.service';
import { buildPhastServices } from './snapshot.helper';
import { FIXTURES } from './snapshot-fixtures';

/* eslint-disable @typescript-eslint/no-require-imports */
const EXPECTED = require('./snapshots/validity.snap.json');
/* eslint-enable @typescript-eslint/no-require-imports */

type ScenarioValidity = Record<string, PhastValid>;

/** One step's input broken in a fixture's baseline, to show the step's check still reports its own inputs. */
interface InvalidInputCase {
  step: Exclude<keyof PhastValid, 'isValid'>;
  fixtureName: string;
  breakInput: (baseline: PHAST) => void;
}

/** Clears every number in a loss type's first entry, which fails the entry's required-field validators. */
function clearFirstEntry(lossKey: keyof Losses): (baseline: PHAST) => void {
  const clearNumbers = (value: Record<string, unknown>): void => {
    for (const [key, field] of Object.entries(value)) {
      if (typeof field === 'number') {
        value[key] = null;
      } else if (field && typeof field === 'object') {
        clearNumbers(field as Record<string, unknown>);
      }
    }
  };
  return baseline => clearNumbers(baseline.losses[lossKey][0] as Record<string, unknown>);
}

const INVALID_INPUT_CASES: InvalidInputCase[] = [
  { step: 'operationsValid', fixtureName: 'Fuel Example', breakInput: baseline => baseline.operatingHours.hoursPerYear = 9000 },
  { step: 'chargeMaterialValid', fixtureName: 'Fuel Example', breakInput: clearFirstEntry('chargeMaterials') },
  { step: 'flueGasValid', fixtureName: 'Fuel Example', breakInput: clearFirstEntry('flueGasLosses') },
  { step: 'fixtureValid', fixtureName: '123-1363', breakInput: clearFirstEntry('fixtureLosses') },
  { step: 'wallValid', fixtureName: 'Fuel Example', breakInput: clearFirstEntry('wallLosses') },
  { step: 'coolingValid', fixtureName: 'Fuel Example', breakInput: clearFirstEntry('coolingLosses') },
  { step: 'atmosphereValid', fixtureName: '123-1363', breakInput: clearFirstEntry('atmosphereLosses') },
  { step: 'openingValid', fixtureName: 'Fuel Example', breakInput: clearFirstEntry('openingLosses') },
  { step: 'leakageValid', fixtureName: 'Fuel Example', breakInput: clearFirstEntry('leakageLosses') },
  { step: 'extendedSurfaceValid', fixtureName: '123-1363', breakInput: clearFirstEntry('extendedSurfaces') },
  { step: 'otherValid', fixtureName: '123-1363', breakInput: clearFirstEntry('otherLosses') },
  { step: 'slagValid', fixtureName: 'EAF Dummy Values', breakInput: clearFirstEntry('slagLosses') },
  { step: 'energyInputValid', fixtureName: 'EAF Dummy Values', breakInput: clearFirstEntry('energyInputEAF') },
  { step: 'systemEfficiencyValid', fixtureName: 'Steam Synthetic', breakInput: baseline => baseline.systemEfficiency = 150 },
  { step: 'inputExhaustValid', fixtureName: 'Induction melters', breakInput: clearFirstEntry('energyInputExhaustGasLoss') },
  { step: 'exhaustGasValid', fixtureName: 'EAF Dummy Values', breakInput: clearFirstEntry('exhaustGasEAF') },
];

describe('Validity of every fixture', () => {
  let phastResultsService: PhastResultsService;

  beforeAll(async () => {
    phastResultsService = (await buildPhastServices()).phastResultsService;
  });

  /**
   * Loads a fixture the way the resolver loads a saved assessment.
   * @param fixtureName name in FIXTURES
   * @param breakInput change applied to the saved baseline before loading
   * @returns per-step validity of the baseline and of each modification, by position
   */
  function loadValidity(fixtureName: string, breakInput?: (baseline: PHAST) => void): ScenarioValidity {
    const assessmentDb = jasmine.createSpyObj<AssessmentDbService>('AssessmentDbService', ['updateWithObservable', 'getAllAssessments', 'setAll']);
    assessmentDb.updateWithObservable.and.returnValue(of(undefined));
    assessmentDb.getAllAssessments.and.returnValue(of([]));
    const settingsDb = jasmine.createSpyObj<SettingsDbService>('SettingsDbService', ['updateWithObservable', 'getAllSettings', 'setAll']);
    settingsDb.updateWithObservable.and.returnValue(of(undefined));
    settingsDb.getAllSettings.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingAssessmentService,
        ProcessHeatingValidityService,
        ProcessHeatingResultsService,
        ProcessHeatingOperationsFormService,
        SolidMaterialFormService, LiquidMaterialFormService, GasMaterialFormService, FlueGasFormService,
        FixtureFormService, WallLossesFormService, CoolingFormService, AtmosphereFormService, OpeningFormService,
        GasLeakageFormService, ExtendedSurfaceFormService, OtherFormService, SlagFormService, EnergyInputFormService,
        ExhaustGasFormService, EnergyInputExhaustGasFormService, MeteredEnergyFormService, DesignedEnergyFormService,
        AuxiliaryEquipmentFormService,
        { provide: PhastResultsService, useValue: phastResultsService },
        { provide: MeteredEnergyService, useValue: {} },
        { provide: DesignedEnergyService, useValue: {} },
        { provide: SettingsService, useValue: {} },
        { provide: AssessmentDbService, useValue: assessmentDb },
        { provide: SettingsDbService, useValue: settingsDb },
      ],
    });
    const raw = FIXTURES.find(candidate => candidate.name === fixtureName).fixture.assessments[0];
    const settings: Settings = raw.settings;
    const baseline: PHAST = structuredClone(raw.assessment.phast);
    breakInput?.(baseline);
    const assessmentService = TestBed.inject(ProcessHeatingAssessmentService);
    const validityService = TestBed.inject(ProcessHeatingValidityService);
    assessmentService.setSettings(settings);
    assessmentService.setProcessHeating(pairLossEntriesForPhast(ensureLossIdsForPhast(migrateLegacyPhast(baseline, settings.unitsOfMeasure))));

    const validity: ScenarioValidity = { baseline: validityService.scenarioValidity('baseline') };
    (assessmentService.processHeatingSignal().modifications ?? []).forEach((modification, index) => {
      validity[`modification_${index}`] = validityService.scenarioValidity(modification.id);
    });
    return JSON.parse(JSON.stringify(validity));
  }

  for (const { name } of FIXTURES) {
    it(`${name} matches the captured validity`, () => {
      expect(loadValidity(name)).toEqual(EXPECTED.fixtures[name]);
    });
  }

  for (const { step, fixtureName, breakInput } of INVALID_INPUT_CASES) {
    it(`${fixtureName} with a broken ${step} input fails that step and matches the captured validity`, () => {
      const validity = loadValidity(fixtureName, breakInput);

      expect(validity['baseline'][step]).toBeFalse();
      expect(validity).toEqual(EXPECTED.invalidInputs[step]);
    });
  }
});
