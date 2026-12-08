import { computed, inject, Injectable, Signal } from '@angular/core';
import { AbstractControl, FormControl } from '@angular/forms';
import { isEqual } from 'lodash';
import { ChargeMaterialType } from '../../shared/models/phast/losses/chargeMaterial';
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
import { FlueGasFormService, FlueGasType } from '../heat-balance/losses/flue-gas/flue-gas-form.service';
import { GasLeakageFormService } from '../heat-balance/losses/gas-leakage/gas-leakage-form.service';
import { HEAT_SYSTEM_EFFICIENCY_VALIDATORS } from '../heat-balance/losses/heat-system-efficiency/heat-system-efficiency.component';
import { OpeningFormService } from '../heat-balance/losses/opening/opening-form.service';
import { OtherFormService } from '../heat-balance/losses/other/other-form.service';
import { SlagFormService } from '../heat-balance/losses/slag/slag-form.service';
import { WallLossesFormService } from '../heat-balance/losses/wall-losses/wall-losses-form.service';
import { getModificationName } from '../models/modification';
import { Losses, PhastValid } from '../models/phast';
import { AUXILIARY_EQUIPMENT_VIEW, HeatingEquipmentConfiguration, isViewVisibleForConfiguration, LossView } from '../models/views';
import { AuxiliaryEquipmentFormService } from '../auxiliary-equipment/auxiliary-equipment-form.service';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { AssessmentScenario, deriveHeatingEquipmentConfiguration } from './scenario-settings.util';
import { ProcessHeatingOperationsFormService } from './process-heating-operations-form.service';
import { ProcessHeatingResultsService } from './process-heating-results.service';
import { defaultEnergySources } from '../energy-validation/default-energy-sources';
import { MeteredEnergyFormService } from '../metered-energy/metered-energy-form.service';
import { DesignedEnergyFormService } from '../designed-energy/designed-energy-form.service';

// Derived so the checks table tracks every per-step flag PhastValid declares.
type ValidityKey = Exclude<keyof PhastValid, 'isValid'>;

interface ValidityCheck {
  key: ValidityKey;
  /** Heat balance step the check belongs to; checks for a step hidden by the heating configuration are skipped. */
  view: LossView;
  /** Names the failing step in the alert, matching legacy's "Errors found in ..." lines. */
  label: string;
  /** Reads only the step's own inputs, so an edit to another step doesn't rebuild this step's forms. */
  isValid: (scenario: AssessmentScenario, settings: Settings) => boolean;
}

/** The entry each configuration's energy use comes from; custom furnaces and steam use Heat System Efficiency instead. */
const ENERGY_ENTRY_KEYS: Partial<Record<HeatingEquipmentConfiguration, keyof Losses>> = {
  [HeatingEquipmentConfiguration.FUEL_FIRED]: 'flueGasLosses',
  [HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_STANDARD]: 'energyInputExhaustGasLoss',
  [HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF]: 'energyInputEAF',
};

export interface InvalidModification {
  id: string;
  name: string;
  errors: string[];
}

/**
 * Whether a scenario's saved inputs would pass each step's form validation, so results built from
 * them can be trusted. Each check rebuilds the saved entries through the same form services the
 * steps use, and is cached per scenario and step. Steps hidden by the heating configuration count as valid.
 */
@Injectable()
export class ProcessHeatingValidityService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly resultsService = inject(ProcessHeatingResultsService);
  private readonly settingsService = inject(SettingsService);
  private readonly operationsFormService = inject(ProcessHeatingOperationsFormService);
  private readonly solidMaterialFormService = inject(SolidMaterialFormService);
  private readonly liquidMaterialFormService = inject(LiquidMaterialFormService);
  private readonly gasMaterialFormService = inject(GasMaterialFormService);
  private readonly flueGasFormService = inject(FlueGasFormService);
  private readonly fixtureFormService = inject(FixtureFormService);
  private readonly wallFormService = inject(WallLossesFormService);
  private readonly coolingFormService = inject(CoolingFormService);
  private readonly atmosphereFormService = inject(AtmosphereFormService);
  private readonly openingFormService = inject(OpeningFormService);
  private readonly leakageFormService = inject(GasLeakageFormService);
  private readonly extendedSurfaceFormService = inject(ExtendedSurfaceFormService);
  private readonly otherFormService = inject(OtherFormService);
  private readonly slagFormService = inject(SlagFormService);
  private readonly energyInputFormService = inject(EnergyInputFormService);
  private readonly exhaustGasFormService = inject(ExhaustGasFormService);
  private readonly energyInputExhaustGasFormService = inject(EnergyInputExhaustGasFormService);
  private readonly meteredEnergyFormService = inject(MeteredEnergyFormService);
  private readonly designedEnergyFormService = inject(DesignedEnergyFormService);
  private readonly auxiliaryEquipmentFormService = inject(AuxiliaryEquipmentFormService);

  /** Energy Validation inputs only feed the comparison against the heat balance, so they mark their tab without blocking results. */
  readonly isMeteredEnergyValid: Signal<boolean> = computed(() => this.meteredEnergyFormService.isValid(
    this.assessmentService.processHeatingSignal()?.meteredEnergy,
    defaultEnergySources(deriveHeatingEquipmentConfiguration(this.assessmentService.settingsSignal())),
  ));

  readonly isDesignedEnergyValid: Signal<boolean> = computed(() => this.designedEnergyFormService.isValid(
    this.assessmentService.processHeatingSignal()?.designedEnergy,
    defaultEnergySources(deriveHeatingEquipmentConfiguration(this.assessmentService.settingsSignal())),
  ));

  /** In the order legacy's alert lists them. */
  private readonly checks: ValidityCheck[] = [
    { key: 'operationsValid', view: LossView.OPERATIONS, label: 'Operations', isValid: (scenario, settings) => this.operationsFormService.getForm({
      operatingHours: this.assessmentService.readScenarioField(scenario, 'operatingHours'),
      operatingCosts: this.assessmentService.readScenarioField(scenario, 'operatingCosts'),
    }, deriveHeatingEquipmentConfiguration(settings)).valid },
    { key: 'chargeMaterialValid', view: LossView.CHARGE_MATERIAL, label: 'Charge Materials', isValid: scenario => this.allValid(this.losses(scenario, 'chargeMaterials'), material => {
      switch (material.chargeMaterialType) {
        case ChargeMaterialType.Liquid: return this.liquidMaterialFormService.getLiquidChargeMaterialForm(material);
        case ChargeMaterialType.Gas: return this.gasMaterialFormService.getGasChargeMaterialForm(material);
        default: return this.solidMaterialFormService.getSolidChargeMaterialForm(material);
      }
    }) },
    // The flue gas editor and the results read only the first entry; extra imported entries can't be fixed in the UI.
    { key: 'flueGasValid', view: LossView.FLUE_GAS, label: 'Flue Gas', isValid: (scenario, settings) => this.hasRequiredEnergyEntry(scenario, this.losses(scenario, 'flueGasLosses')) && this.allValid(this.losses(scenario, 'flueGasLosses')?.slice(0, 1), loss =>
      loss.flueGasType === FlueGasType.ByMass
        ? this.flueGasFormService.getFlueGasMassForm(loss, settings)
        : this.flueGasFormService.getFlueGasVolumeForm(loss, settings)) },
    { key: 'fixtureValid', view: LossView.FIXTURE, label: 'Fixture', isValid: scenario => this.allValid(this.losses(scenario, 'fixtureLosses'), loss => this.fixtureFormService.getFixtureForm(loss)) },
    { key: 'wallValid', view: LossView.WALL_LOSSES, label: 'Wall', isValid: scenario => this.allValid(this.losses(scenario, 'wallLosses'), loss => this.wallFormService.getWallLossForm(loss)) },
    { key: 'coolingValid', view: LossView.COOLING, label: 'Cooling', isValid: (scenario, settings) => this.allValid(this.losses(scenario, 'coolingLosses'), loss => this.coolingFormService.getCoolingForm(loss, settings)) },
    { key: 'atmosphereValid', view: LossView.ATMOSPHERE, label: 'Atmosphere', isValid: scenario => this.allValid(this.losses(scenario, 'atmosphereLosses'), loss => this.atmosphereFormService.getAtmosphereForm(loss)) },
    { key: 'openingValid', view: LossView.OPENING, label: 'Opening', isValid: scenario => this.allValid(this.losses(scenario, 'openingLosses'), loss => this.openingFormService.getOpeningForm(loss)) },
    { key: 'leakageValid', view: LossView.GAS_LEAKAGE, label: 'Leakage', isValid: scenario => this.allValid(this.losses(scenario, 'leakageLosses'), loss => this.leakageFormService.getGasLeakageForm(loss)) },
    { key: 'extendedSurfaceValid', view: LossView.EXTENDED_SURFACE, label: 'Extended Surface', isValid: scenario => this.allValid(this.losses(scenario, 'extendedSurfaces'), loss => this.extendedSurfaceFormService.getExtendedSurfaceForm(loss)) },
    { key: 'otherValid', view: LossView.OTHER, label: 'Other', isValid: scenario => this.allValid(this.losses(scenario, 'otherLosses'), loss => this.otherFormService.getOtherForm(loss)) },
    { key: 'slagValid', view: LossView.SLAG, label: 'Slag', isValid: scenario => this.allValid(this.losses(scenario, 'slagLosses'), loss => this.slagFormService.getSlagForm(loss)) },
    { key: 'energyInputValid', view: LossView.ENERGY_INPUT, label: 'Energy Input', isValid: (scenario, settings) => this.hasRequiredEnergyEntry(scenario, this.losses(scenario, 'energyInputEAF')) && this.isEnergyInputValid(scenario, settings) },
    { key: 'systemEfficiencyValid', view: LossView.HEAT_SYSTEM_EFFICIENCY, label: 'System Efficiency', isValid: scenario => new FormControl(this.assessmentService.readScenarioField(scenario, 'systemEfficiency') ?? null, HEAT_SYSTEM_EFFICIENCY_VALIDATORS).valid },
    { key: 'inputExhaustValid', view: LossView.ENERGY_INPUT_EXHAUST_GAS, label: 'Energy Input Exhaust Gas', isValid: scenario => this.hasRequiredEnergyEntry(scenario, this.losses(scenario, 'energyInputExhaustGasLoss')) && this.allValid(this.losses(scenario, 'energyInputExhaustGasLoss'), loss => this.energyInputExhaustGasFormService.getEnergyInputExhaustGasForm(loss)) },
    { key: 'exhaustGasValid', view: LossView.EXHAUST_GAS, label: 'Exhaust Gas', isValid: scenario => this.allValid(this.losses(scenario, 'exhaustGasEAF'), loss => this.exhaustGasFormService.getExhaustGasForm(loss)) },
  ];

  private readonly scenarioValidityCache = new Map<AssessmentScenario, Signal<PhastValid>>();
  private readonly stepValidityCache = new Map<string, Signal<boolean>>();
  private readonly auxiliaryEquipmentValidityCache = new Map<AssessmentScenario, Signal<boolean>>();

  /**
   * Auxiliary equipment is calculated apart from the heat balance, so it marks its tab without blocking results.
   * @param scenario 'baseline' or a modification id
   * @returns whether every item has the inputs its measurement method needs
   */
  isAuxiliaryEquipmentValid(scenario: AssessmentScenario): boolean {
    let cached = this.auxiliaryEquipmentValidityCache.get(scenario);
    if (!cached) {
      cached = computed(() => (this.assessmentService.readScenarioPhast(scenario)?.auxiliaryEquipment ?? [])
        .every(item => this.auxiliaryEquipmentFormService.isValid(item)));
      this.auxiliaryEquipmentValidityCache.set(scenario, cached);
    }
    return cached();
  }

  /** Assessment Settings step: the settings form's own validation. Built from a copy because the settings service normalizes the object it is given. */
  readonly isAssessmentSettingsValid: Signal<boolean> = computed(() => {
    const settings = this.assessmentService.settingsSignal();
    return !!settings && this.settingsService.getFormFromSettings({ ...settings }).valid;
  });

  /** Modifications with at least one invalid step, in assessment order. */
  readonly invalidModifications: Signal<InvalidModification[]> = computed(() =>
    (this.assessmentService.processHeatingSignal()?.modifications ?? []).flatMap(modification => {
      const validity = this.scenarioValidity(modification.id);
      return validity.isValid ? [] : [{ id: modification.id, name: getModificationName(modification), errors: this.errorLines(validity) }];
    })
  );

  /**
   * @param scenario 'baseline' or a modification id
   * @returns per-step validity of the scenario, recalculated only when its inputs or the settings change
   */
  scenarioValidity(scenario: AssessmentScenario): PhastValid {
    let cached = this.scenarioValidityCache.get(scenario);
    if (!cached) {
      cached = computed(() => this.checkValid(scenario), { equal: isEqual });
      this.scenarioValidityCache.set(scenario, cached);
    }
    return cached();
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @returns whether each step's saved inputs pass its form validation. A scenario that doesn't exist is invalid.
   */
  private checkValid(scenario: AssessmentScenario): PhastValid {
    const exists = !!this.assessmentService.readScenarioPhast(scenario);
    const valid = Object.fromEntries(this.checks.map(check => [check.key, !exists || this.isCheckValid(scenario, check)])) as Record<ValidityKey, boolean>;
    return { ...valid, auxPowerValid: true, isValid: exists && Object.values(valid).every(Boolean) };
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @param check the step to check
   * @returns whether the step is valid or hidden by the scenario's heating configuration, recalculated only when the step's own inputs or the settings change
   */
  private isCheckValid(scenario: AssessmentScenario, check: ValidityCheck): boolean {
    const cacheKey = `${scenario}:${check.key}`;
    let cached = this.stepValidityCache.get(cacheKey);
    if (!cached) {
      cached = computed(() => {
        const settings = this.assessmentService.scenarioSettings(scenario);
        return !isViewVisibleForConfiguration(check.view, deriveHeatingEquipmentConfiguration(settings)) || check.isValid(scenario, settings);
      });
      this.stepValidityCache.set(cacheKey, cached);
    }
    return cached();
  }

  private losses<K extends keyof Losses>(scenario: AssessmentScenario, key: K): Losses[K] {
    return this.assessmentService.readLoss(scenario, key);
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @param view the heat balance step
   * @returns whether the step's saved inputs pass its form validation; a step without a check is valid
   */
  isStepValid(scenario: AssessmentScenario, view: string): boolean {
    if (view === AUXILIARY_EQUIPMENT_VIEW) {
      return this.isAuxiliaryEquipmentValid(scenario);
    }
    const check = this.checks.find(candidate => candidate.view === view);
    return !check || this.scenarioValidity(scenario)[check.key];
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @returns labels of the steps whose saved inputs fail validation, in the order legacy's alert lists them
   */
  invalidStepLabels(scenario: AssessmentScenario): string[] {
    const validity = this.scenarioValidity(scenario);
    return this.checks.filter(check => !validity[check.key]).map(check => check.label);
  }

  private errorLines(validity: PhastValid): string[] {
    return this.checks.filter(check => !validity[check.key]).map(check => `Errors found in ${check.label}`);
  }

  private allValid<T>(losses: T[] | undefined, buildForm: (loss: T) => AbstractControl): boolean {
    return (losses ?? []).every(loss => buildForm(loss).valid);
  }

  /**
   * A modification without its energy entry has gross heat 0, so the whole baseline energy reads as savings. It needs the entry when
   * it uses a different energy source than the baseline, or when the baseline has one. The baseline keeps legacy's optional entry.
   * @param scenario 'baseline' or a modification id
   * @returns whether the scenario's energy entry (Flue Gas, Energy Input or Energy Input Exhaust Gas) can't be left empty
   */
  requiresEnergyEntry(scenario: AssessmentScenario): boolean {
    if (scenario === 'baseline') {
      return false;
    }
    const configuration = deriveHeatingEquipmentConfiguration(this.assessmentService.scenarioSettings(scenario));
    const baselineConfiguration = deriveHeatingEquipmentConfiguration(this.assessmentService.scenarioSettings('baseline'));
    if (configuration !== baselineConfiguration) {
      return true;
    }
    const entryKey = ENERGY_ENTRY_KEYS[configuration];
    return !!entryKey && !!this.losses('baseline', entryKey)?.length;
  }

  private hasRequiredEnergyEntry(scenario: AssessmentScenario, entries: unknown[] | undefined): boolean {
    return !this.requiresEnergyEntry(scenario) || !!entries?.length;
  }

  /** The electricity input can't fall below what the scenario's other inputs require. */
  private isEnergyInputValid(scenario: AssessmentScenario, settings: Settings): boolean {
    const losses = this.losses(scenario, 'energyInputEAF');
    if (!losses?.length) {
      return true;
    }
    // The legacy EAF results read operating hours, which the Operations check reports as missing
    const results = this.assessmentService.readScenarioField(scenario, 'operatingHours') ? this.resultsService.scenarioResults(scenario) : undefined;
    const minElectricityInput = this.energyInputFormService.getMinElectricityInput(results, settings);
    return losses.every(loss => {
      const form = this.energyInputFormService.getEnergyInputForm(loss);
      this.energyInputFormService.setMinElectricityInput(form, minElectricityInput);
      return form.valid;
    });
  }
}
