import { computed, Signal, signal, WritableSignal } from '@angular/core';
import { isEqual } from 'lodash';
import { FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { FlueGas } from '../../shared/models/phast/losses/flueGas';
import { Settings } from '../../shared/models/settings';
import { SettingsService } from '../../settings/settings.service';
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
import { FlueGasFormService, FlueGasVolumeForm } from '../heat-balance/losses/flue-gas/flue-gas-form.service';
import { GasLeakageFormService } from '../heat-balance/losses/gas-leakage/gas-leakage-form.service';
import { OpeningFormService } from '../heat-balance/losses/opening/opening-form.service';
import { OtherFormService } from '../heat-balance/losses/other/other-form.service';
import { SlagFormService } from '../heat-balance/losses/slag/slag-form.service';
import { WallLossesFormService } from '../heat-balance/losses/wall-losses/wall-losses-form.service';
import { ProcessHeatingModification } from '../models/modification';
import { Losses, PHAST, PhastResults } from '../models/phast';
import { AUXILIARY_EQUIPMENT_VIEW, EnergyValidationView, LossView } from '../models/views';
import { AuxiliaryEquipmentFormService, newAuxiliaryEquipmentItem } from '../auxiliary-equipment/auxiliary-equipment-form.service';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingOperationsFormService } from './process-heating-operations-form.service';
import { ProcessHeatingResultsService } from './process-heating-results.service';
import { ProcessHeatingValidityService } from './process-heating-validity.service';
import { MeteredEnergyFormService } from '../metered-energy/metered-energy-form.service';
import { DesignedEnergyFormService } from '../designed-energy/designed-energy-form.service';

const FUEL_FIRED = { unitsOfMeasure: 'Imperial', energyResultUnit: 'kWh', energySourceType: 'Fuel' } as Settings;
const STEAM = { ...FUEL_FIRED, energySourceType: 'Steam' } as Settings;
const EAF = { ...FUEL_FIRED, energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)' } as Settings;

const OPERATIONS: Pick<PHAST, 'operatingHours' | 'operatingCosts'> = {
  operatingHours: { hoursPerYear: 8000 },
  operatingCosts: { fuelCost: 3, steamCost: 5, electricityCost: 0.1, coalCarbonCost: 1, electrodeCost: 1, otherFuelCost: 1 },
};

const phastWith = (losses: Losses, extra: Partial<PHAST> = {}): PHAST => ({ ...OPERATIONS, losses, ...extra });

describe('ProcessHeatingValidityService', () => {
  let service: ProcessHeatingValidityService;
  let settings: WritableSignal<Settings>;
  let scenarioSettings: Record<string, WritableSignal<Settings | undefined>>;
  let scenarios: Record<string, WritableSignal<PHAST | undefined>>;
  let processHeating: WritableSignal<PHAST>;
  let settingsFormValid: boolean;
  let getResults: jasmine.Spy;
  let scenarioResults: jasmine.Spy;
  let narrowReads: Map<string, Signal<unknown>>;

  // Mirrors the real service's equality-cached reads, so a step re-checks only when its own inputs change.
  const narrowRead = (cacheKey: string, read: () => unknown): unknown => {
    let cached = narrowReads.get(cacheKey);
    if (!cached) {
      cached = computed(read, { equal: isEqual });
      narrowReads.set(cacheKey, cached);
    }
    return cached();
  };

  beforeEach(() => {
    getResults = jasmine.createSpy('getResults');
    narrowReads = new Map();
    scenarioResults = jasmine.createSpy('scenarioResults').and.callFake((scenario: string) => {
      if (!scenarios[scenario]().operatingHours) {
        throw new TypeError("Cannot read properties of undefined (reading 'hoursPerYear')");
      }
      return { totalInput: 1000, exothermicHeat: -100, energyInputTotalChemEnergy: 300 } as PhastResults;
    });
    settings = signal(FUEL_FIRED);
    scenarioSettings = { mod1: signal<Settings | undefined>(undefined) };
    scenarios = {
      baseline: signal<PHAST | undefined>(phastWith({})),
      mod1: signal<PHAST | undefined>(phastWith({})),
      mod2: signal<PHAST | undefined>(phastWith({})),
    };
    const modifications: ProcessHeatingModification[] = [
      { id: 'mod1', scenarioOverrides: { name: 'Mod 1' } },
      { id: 'mod2', scenarioOverrides: { name: 'Mod 2' } },
    ];
    processHeating = signal<PHAST>({ modifications });
    settingsFormValid = true;

    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingValidityService,
        ProcessHeatingOperationsFormService,
        SolidMaterialFormService, LiquidMaterialFormService, GasMaterialFormService, FlueGasFormService,
        FixtureFormService, WallLossesFormService, CoolingFormService, AtmosphereFormService, OpeningFormService,
        GasLeakageFormService, ExtendedSurfaceFormService, OtherFormService, SlagFormService, EnergyInputFormService,
        ExhaustGasFormService, EnergyInputExhaustGasFormService, MeteredEnergyFormService, DesignedEnergyFormService,
        AuxiliaryEquipmentFormService,
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: settings,
            processHeatingSignal: processHeating,
            readScenarioPhast: (scenario: string) => scenarios[scenario](),
            readLoss: (scenario: string, key: keyof Losses) => narrowRead(`${scenario}:losses.${key}`, () => scenarios[scenario]()?.losses?.[key]),
            readScenarioField: (scenario: string, key: keyof PHAST) => narrowRead(`${scenario}:${key}`, () => scenarios[scenario]()?.[key]),
            scenarioSettings: (scenario: string) => scenarioSettings[scenario]?.() ?? settings(),
          },
        },
        {
          provide: ProcessHeatingResultsService,
          useValue: {
            getResults,
            scenarioResults,
          },
        },
        {
          provide: SettingsService,
          useValue: {
            getFormFromSettings: (formSettings: Settings) => {
              formSettings.steamPressureMeasurement = 'psig';
              return { valid: settingsFormValid } as FormGroup;
            },
          },
        },
      ],
    });
    service = TestBed.inject(ProcessHeatingValidityService);
  });

  describe('scenarioValidity', () => {
    it('is valid when a scenario has complete operations and no invalid losses', () => {
      const validity = service.scenarioValidity('baseline');

      expect(validity.isValid).toBeTrue();
      expect(Object.values(validity).every(Boolean)).toBeTrue();
    });

    it('flags only the step with an invalid entry', () => {
      scenarios.mod1.set(phastWith({ wallLosses: [{}] }));

      const validity = service.scenarioValidity('mod1');

      expect(validity.isValid).toBeFalse();
      expect(validity.wallValid).toBeFalse();
      expect(validity.operationsValid).toBeTrue();
      expect(validity.coolingValid).toBeTrue();
    });

    it('flags a saved entry whose cleared field a new entry would default', () => {
      const wallLoss = { surfaceArea: 100, surfaceTemperature: 300, ambientTemperature: 70, surfaceShape: 3, conditionFactor: 1.394, surfaceEmissivity: 0.9, correctionFactor: 1 };
      scenarios.baseline.set(phastWith({ wallLosses: [{ ...wallLoss, windVelocity: 5 }] }));
      expect(service.scenarioValidity('baseline').wallValid).toBeTrue();

      scenarios.baseline.set(phastWith({ wallLosses: [wallLoss] }));
      expect(service.scenarioValidity('baseline').wallValid).toBeFalse();
    });

    it('flags missing operations', () => {
      scenarios.baseline.set({ losses: {} });

      expect(service.scenarioValidity('baseline').operationsValid).toBeFalse();
    });

    it('ignores steps hidden by the heating configuration', () => {
      scenarios.baseline.set(phastWith({ flueGasLosses: [{}] }));
      settings.set(EAF);

      expect(service.scenarioValidity('baseline').flueGasValid).toBeTrue();

      settings.set(FUEL_FIRED);
      expect(service.scenarioValidity('baseline').flueGasValid).toBeFalse();
    });

    it("checks each scenario against its own energy source", () => {
      scenarios.baseline.set(phastWith({ flueGasLosses: [{}] }));
      scenarios.mod1.set(phastWith({ flueGasLosses: [{}] }));
      scenarioSettings.mod1.set(EAF);

      expect(service.scenarioValidity('baseline').flueGasValid).toBeFalse();
      expect(service.scenarioValidity('mod1').flueGasValid).toBeTrue();
    });

    it('validates only the first flue gas entry', () => {
      spyOn(TestBed.inject(FlueGasFormService), 'getFlueGasVolumeForm')
        .and.callFake((loss: FlueGas) => ({ valid: loss.name === 'Complete' }) as FlueGasVolumeForm);

      scenarios.baseline.set(phastWith({ flueGasLosses: [{ name: 'Complete' }, { name: 'Incomplete' }] }));
      expect(service.scenarioValidity('baseline').flueGasValid).toBeTrue();

      scenarios.baseline.set(phastWith({ flueGasLosses: [{ name: 'Incomplete' }, { name: 'Complete' }] }));
      expect(service.scenarioValidity('baseline').flueGasValid).toBeFalse();
    });

    it('requires a heat system efficiency for steam and rejects values out of range', () => {
      settings.set(STEAM);
      expect(service.scenarioValidity('baseline').systemEfficiencyValid).toBeFalse();

      scenarios.baseline.set(phastWith({}, { systemEfficiency: 80 }));
      expect(service.scenarioValidity('baseline').systemEfficiencyValid).toBeTrue();

      scenarios.baseline.set(phastWith({}, { systemEfficiency: 120 }));
      expect(service.scenarioValidity('baseline').systemEfficiencyValid).toBeFalse();
    });

    it('is invalid for a scenario that does not exist', () => {
      scenarios.mod1.set(undefined);

      expect(service.scenarioValidity('mod1').isValid).toBeFalse();
    });

    it('recalculates only the scenario whose inputs changed', () => {
      const baseline = service.scenarioValidity('baseline');
      scenarios.mod1.set(phastWith({ wallLosses: [{}] }));

      expect(service.scenarioValidity('mod1').isValid).toBeFalse();
      expect(service.scenarioValidity('baseline')).toBe(baseline);
    });

    it("rebuilds only the edited step's forms", () => {
      scenarios.baseline.set(phastWith({ wallLosses: [{}], fixtureLosses: [{}] }));
      service.scenarioValidity('baseline');
      const wallForm = spyOn(TestBed.inject(WallLossesFormService), 'getWallLossForm').and.callThrough();
      const fixtureForm = spyOn(TestBed.inject(FixtureFormService), 'getFixtureForm').and.callThrough();
      const operationsForm = spyOn(TestBed.inject(ProcessHeatingOperationsFormService), 'getForm').and.callThrough();

      scenarios.baseline.set(phastWith({ wallLosses: [{}, {}], fixtureLosses: [{}] }));
      service.scenarioValidity('baseline');

      expect(wallForm).toHaveBeenCalled();
      expect(fixtureForm).not.toHaveBeenCalled();
      expect(operationsForm).not.toHaveBeenCalled();
    });

    it('rebuilds no forms when only the name changes', () => {
      scenarios.baseline.set(phastWith({ wallLosses: [{}] }));
      service.scenarioValidity('baseline');
      const wallForm = spyOn(TestBed.inject(WallLossesFormService), 'getWallLossForm').and.callThrough();
      const operationsForm = spyOn(TestBed.inject(ProcessHeatingOperationsFormService), 'getForm').and.callThrough();

      scenarios.baseline.set(phastWith({ wallLosses: [{}] }, { name: 'Renamed' }));
      service.scenarioValidity('baseline');

      expect(wallForm).not.toHaveBeenCalled();
      expect(operationsForm).not.toHaveBeenCalled();
    });

    describe('energy input minimum electricity', () => {
      const energyInput = (electricityInput: number): Losses => ({
        energyInputEAF: [{
          naturalGasHeatInput: 0, flowRateInput: 0, coalCarbonInjection: 0, coalHeatingValue: 12000,
          electrodeUse: 0, electrodeHeatingValue: 12000, otherFuels: 0, electricityInput,
        }],
      });

      beforeEach(() => settings.set(EAF));

      it('is invalid below the electricity the scenario requires', () => {
        scenarios.baseline.set(phastWith(energyInput(599)));

        expect(service.scenarioValidity('baseline').energyInputValid).toBeFalse();
      });

      it('reports invalid operations instead of throwing when operating hours are missing', () => {
        scenarios.baseline.set(phastWith(energyInput(600), { operatingHours: undefined }));

        const validity = service.scenarioValidity('baseline');

        expect(validity.operationsValid).toBeFalse();
        expect(validity.isValid).toBeFalse();
      });

      it('is valid at the required electricity', () => {
        scenarios.baseline.set(phastWith(energyInput(600)));

        expect(service.scenarioValidity('baseline').energyInputValid).toBeTrue();
      });

      it('reads the scenario\'s cached results instead of recalculating them', () => {
        scenarios.baseline.set(phastWith(energyInput(600)));

        service.scenarioValidity('baseline');

        expect(scenarioResults).toHaveBeenCalledWith('baseline');
        expect(getResults).not.toHaveBeenCalled();
      });
    });
  });

  describe('energy entry for a modification', () => {
    const ELECTRO_STANDARD = { ...FUEL_FIRED, energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' } as Settings;

    it('requires Energy Input for an EAF modification on a fuel-fired baseline', () => {
      scenarioSettings.mod1.set(EAF);

      expect(service.scenarioValidity('mod1').energyInputValid).toBeFalse();
      expect(service.invalidStepLabels('mod1')).toContain('Energy Input');
    });

    it('requires Energy Input Exhaust Gas for a standard electric modification on a fuel-fired baseline', () => {
      scenarioSettings.mod1.set(ELECTRO_STANDARD);

      expect(service.scenarioValidity('mod1').inputExhaustValid).toBeFalse();
    });

    it('requires Flue Gas for a fuel-fired modification on an EAF baseline', () => {
      settings.set(EAF);
      scenarioSettings.mod1.set(FUEL_FIRED);

      expect(service.scenarioValidity('mod1').flueGasValid).toBeFalse();
    });

    it('keeps the entry optional for the baseline and for a modification on its energy source while the baseline has none', () => {
      settings.set(EAF);

      expect(service.scenarioValidity('baseline').energyInputValid).toBeTrue();
      expect(service.scenarioValidity('mod1').energyInputValid).toBeTrue();
    });

    it('requires the entry for a modification on the baseline\'s energy source once the baseline has one', () => {
      settings.set(EAF);
      scenarios.baseline.set(phastWith({ energyInputEAF: [{}] as never }));

      expect(service.requiresEnergyEntry('mod1')).toBeTrue();
      expect(service.scenarioValidity('mod1').energyInputValid).toBeFalse();
    });

    it('does not require an entry for a custom furnace modification, which has none', () => {
      const CUSTOM = { ...FUEL_FIRED, energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' } as Settings;
      settings.set(CUSTOM);
      scenarios.baseline.set(phastWith({ energyInputExhaustGasLoss: [{}] as never }));

      expect(service.requiresEnergyEntry('mod1')).toBeFalse();
    });

    it('reports the requirement only for a modification on another energy source', () => {
      expect(service.requiresEnergyEntry('mod1')).toBeFalse();

      scenarioSettings.mod1.set(ELECTRO_STANDARD);
      expect(service.requiresEnergyEntry('mod1')).toBeTrue();
      expect(service.requiresEnergyEntry('baseline')).toBeFalse();
    });
  });

  describe('isStepValid', () => {
    it('flags only the step with invalid inputs, in that scenario only', () => {
      scenarios.baseline.set(phastWith({ wallLosses: [{}] }));

      expect(service.isStepValid('baseline', LossView.WALL_LOSSES)).toBeFalse();
      expect(service.isStepValid('baseline', LossView.FIXTURE)).toBeTrue();
      expect(service.isStepValid('mod1', LossView.WALL_LOSSES)).toBeTrue();
    });

    it('treats a step without a validity check as valid', () => {
      expect(service.isStepValid('baseline', EnergyValidationView.METERED_ENERGY)).toBeTrue();
    });

    it('flags auxiliary equipment missing inputs in that scenario only, without invalidating the scenario', () => {
      const missingVoltage = { ...newAuxiliaryEquipmentItem(8760, true), id: 'aux-1', name: 'Fan' };
      missingVoltage.multimeterData = { ...missingVoltage.multimeterData, supplyVoltage: undefined };
      scenarios.mod1.set(phastWith({}, { auxiliaryEquipment: [missingVoltage] }));

      expect(service.isStepValid('mod1', AUXILIARY_EQUIPMENT_VIEW)).toBeFalse();
      expect(service.isStepValid('baseline', AUXILIARY_EQUIPMENT_VIEW)).toBeTrue();
      expect(service.scenarioValidity('mod1').isValid).toBeTrue();
    });

    it('rechecks auxiliary equipment only when the equipment changes', () => {
      const fan = { ...newAuxiliaryEquipmentItem(8760, true), id: 'aux-1', name: 'Fan' };
      scenarios.baseline.set(phastWith({}, { auxiliaryEquipment: [fan] }));
      service.isStepValid('baseline', AUXILIARY_EQUIPMENT_VIEW);
      const isValid = spyOn(TestBed.inject(AuxiliaryEquipmentFormService), 'isValid').and.callThrough();

      scenarios.baseline.set(phastWith({ wallLosses: [{}] }, { auxiliaryEquipment: [fan] }));
      service.isStepValid('baseline', AUXILIARY_EQUIPMENT_VIEW);
      expect(isValid).not.toHaveBeenCalled();

      scenarios.baseline.set(phastWith({ wallLosses: [{}] }, { auxiliaryEquipment: [{ ...fan, name: 'Pump' }] }));
      service.isStepValid('baseline', AUXILIARY_EQUIPMENT_VIEW);
      expect(isValid).toHaveBeenCalledTimes(1);
    });
  });

  describe('invalidModifications', () => {
    it('is empty when every modification is valid, even if baseline is not', () => {
      scenarios.baseline.set(phastWith({ wallLosses: [{}] }));

      expect(service.invalidModifications()).toEqual([]);
    });

    it('lists each invalid modification by name with legacy error labels', () => {
      scenarios.mod2.set(phastWith({ wallLosses: [{}], fixtureLosses: [{}] }));

      expect(service.invalidModifications()).toEqual([
        { id: 'mod2', name: 'Mod 2', errors: ['Errors found in Fixture', 'Errors found in Wall'] },
      ]);
    });
  });

  describe('isAssessmentSettingsValid', () => {
    it('follows the settings form validity', () => {
      expect(service.isAssessmentSettingsValid()).toBeTrue();

      settingsFormValid = false;
      settings.set({ ...FUEL_FIRED });

      expect(service.isAssessmentSettingsValid()).toBeFalse();
    });

    it('leaves the assessment settings untouched', () => {
      const original = { ...FUEL_FIRED, steamPressureMeasurement: 'psi' } as Settings;
      settings.set(original);

      service.isAssessmentSettingsValid();

      expect(original.steamPressureMeasurement).toBe('psi');
    });
  });
});
