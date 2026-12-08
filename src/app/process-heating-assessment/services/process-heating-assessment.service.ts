import { computed, inject, Injectable, Signal } from '@angular/core';
import { isEqual } from 'lodash';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { Assessment } from '../../shared/models/assessment';
import { PHAST as SharedPHAST } from '../../shared/models/phast/phast';
import { Losses, PHAST, ScenarioCalculationInput } from '../models/phast';
import { Settings } from '../../shared/models/settings';
import { OperatingHours } from '../../shared/models/operations';
import { AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { HeatingEquipmentConfiguration, HeatingSystemEnergyType } from '../models/views';
import { ScenarioOverrides, ProcessHeatingModification } from '../models/modification';
import { getEffectivePhast } from './scenario-merge.util';
import { propagateAuxiliaryEquipmentChange, propagateLossListChange } from './loss-pairing.util';
import { convertProcessHeatingEnergyUnit, convertProcessHeatingUnits } from './convert-process-heating.util';
import { AssessmentScenario, deriveHeatingEquipmentConfiguration, deriveHeatingSystemEnergyType, scenarioSettingsFor } from './scenario-settings.util';

export type ProcessHeatingDataProperty = keyof PHAST;

export interface AppliedSettingsChange {
  /** Whether stored data was converted or relabeled, so it must reach disk before the settings. */
  dataChanged: boolean;
  /** Whether any stored value was converted. A `lossDataUnits` update alone does not count. */
  valuesConverted: boolean;
}

@Injectable()
export class ProcessHeatingAssessmentService {
  private readonly assessmentDbService = inject(AssessmentDbService);
  private readonly settingsDbService = inject(SettingsDbService);

  private readonly assessment = new BehaviorSubject<Assessment>(undefined);
  readonly assessment$ = this.assessment.asObservable();

  private readonly processHeating = new BehaviorSubject<PHAST>(undefined);
  readonly processHeating$ = this.processHeating.asObservable();
  readonly processHeatingSignal: Signal<PHAST> = toSignal(this.processHeating$, { requireSync: true });

  private readonly settings = new BehaviorSubject<Settings>(undefined);
  readonly settings$ = this.settings.asObservable();
  readonly settingsSignal: Signal<Settings> = toSignal(this.settings$, { requireSync: true });

  readonly heatingEquipmentConfiguration: Signal<HeatingEquipmentConfiguration> = computed(() =>
    deriveHeatingEquipmentConfiguration(this.settingsSignal())
  );

  readonly heatingSystemEnergyType: Signal<HeatingSystemEnergyType> = computed(() =>
    deriveHeatingSystemEnergyType(this.heatingEquipmentConfiguration())
  );

  setAssessment(assessment: Assessment): void {
    this.assessment.next(assessment);
  }

  get assessmentValue(): Assessment {
    return this.assessment.getValue();
  }

  get settingsValue(): Settings {
    return this.settings.getValue();
  }

  setProcessHeating(phast: PHAST): void {
    this.processHeating.next(phast);
    // Writing back into `Assessment.phast`, which is still typed against the shared, legacy-owned
    // PHAST shape.
    this.setAssessment({ ...this.assessmentValue, phast: phast as unknown as SharedPHAST });
  }

  setSettings(settings: Settings): void {
    this.settings.next(settings);
  }

  updateProcessHeatingProperty<K extends ProcessHeatingDataProperty>(key: K, value: PHAST[K]): void {
    const current = this.processHeating.getValue();
    if (current) {
      this.setProcessHeating({ ...current, [key]: value });
    }
  }

  // `PHAST.modifications` is declared as the base `Modification[]`, but every modification this
  // module stores is a `ProcessHeatingModification` (it has `scenarioOverrides`). Centralizing the
  // cast here keeps it in one place instead of copy-pasted at each read site.
  getModifications(phast: PHAST | undefined): ProcessHeatingModification[] {
    return (phast?.modifications ?? []) as ProcessHeatingModification[];
  }

  updateModificationProperty<K extends keyof ScenarioOverrides>(modificationId: string, key: K, value: ScenarioOverrides[K]): void {
    const current = this.processHeating.getValue();
    const modifications = this.getModifications(current);
    const modIndex = modifications.findIndex(mod => mod.id === modificationId);
    if (modIndex === -1) {
      return;
    }
    const updatedModifications = [...modifications];
    const existingOverrides = updatedModifications[modIndex].scenarioOverrides;
    updatedModifications[modIndex] = { ...updatedModifications[modIndex], scenarioOverrides: { ...existingOverrides, [key]: value } };
    this.setProcessHeating({ ...current, modifications: updatedModifications });
  }

  scenarioPhast(scenario: AssessmentScenario): PHAST | undefined {
    const baseline = this.processHeatingSignal();
    if (scenario === 'baseline') {
      return baseline;
    }
    const modification = this.getModifications(baseline).find(mod => mod.id === scenario);
    if (!modification || !baseline) {
      return undefined;
    }
    return getEffectivePhast(baseline, modification);
  }

  private readonly readLossCache = new Map<string, Signal<unknown>>();

  readLoss<K extends keyof Losses>(scenario: AssessmentScenario, lossKey: K): Losses[K] {
    const cacheKey = `${scenario}:${lossKey}`;
    let cached = this.readLossCache.get(cacheKey);
    if (!cached) {
      cached = computed(() => this.scenarioPhast(scenario)?.losses?.[lossKey], { equal: isEqual });
      this.readLossCache.set(cacheKey, cached);
    }
    return cached() as Losses[K];
  }

  private readonly readScenarioFieldCache = new Map<string, Signal<unknown>>();

  /**
   * The top-level counterpart of `readLoss()`.
   * @param scenario 'baseline' or a modification id
   * @param key the PHAST field to read
   * @returns the scenario's value for the field, changing only when that field changes
   */
  readScenarioField<K extends keyof PHAST>(scenario: AssessmentScenario, key: K): PHAST[K] {
    const cacheKey = `${scenario}:${key}`;
    let cached = this.readScenarioFieldCache.get(cacheKey);
    if (!cached) {
      cached = computed(() => this.scenarioPhast(scenario)?.[key], { equal: isEqual });
      this.readScenarioFieldCache.set(cacheKey, cached);
    }
    return cached() as PHAST[K];
  }

  private readonly readScenarioPhastCache = new Map<AssessmentScenario, Signal<PHAST | undefined>>();

  /**
   * Equality-cached whole-tree read for consumers needing more than one loss key, who can't
   * narrow to `readLoss()`.
   */
  readScenarioPhast(scenario: AssessmentScenario): PHAST | undefined {
    let cached = this.readScenarioPhastCache.get(scenario);
    if (!cached) {
      cached = computed(() => this.scenarioPhast(scenario), { equal: isEqual });
      this.readScenarioPhastCache.set(scenario, cached);
    }
    return cached();
  }

  private readonly scenarioCalculationInputCache = new Map<AssessmentScenario, Signal<ScenarioCalculationInput | undefined>>();

  /**
   * Changes only when a field the heat balance reads changes, so edits to notes, Metered or Designed Energy,
   * or a modification's name don't recalculate results.
   * @param scenario 'baseline' or a modification id
   * @returns the scenario's heat balance inputs, or undefined when the scenario doesn't exist
   */
  scenarioCalculationInput(scenario: AssessmentScenario): ScenarioCalculationInput | undefined {
    let cached = this.scenarioCalculationInputCache.get(scenario);
    if (!cached) {
      cached = computed(() => {
        const phast = this.scenarioPhast(scenario);
        if (!phast) return undefined;
        const { losses, systemEfficiency, co2SavingsData } = phast;
        // The heat balance reads only the annual hours; the rest of operatingHours holds the Operating Conditions note.
        let operatingHours: OperatingHours | undefined;
        if (phast.operatingHours) {
          operatingHours = { hoursPerYear: phast.operatingHours.hoursPerYear };
        }
        return { losses, operatingHours, systemEfficiency, co2SavingsData };
      }, { equal: isEqual });
      this.scenarioCalculationInputCache.set(scenario, cached);
    }
    return cached();
  }

  private readonly scenarioSettingsCache = new Map<AssessmentScenario, Signal<Settings>>();

  /**
   * @param scenario 'baseline' or a modification id
   * @returns the assessment settings with the modification's own energy source applied, when it has one
   */
  scenarioSettings(scenario: AssessmentScenario): Settings {
    let cached = this.scenarioSettingsCache.get(scenario);
    if (!cached) {
      cached = computed(() => scenarioSettingsFor(this.settingsSignal(), this.processHeatingSignal(), scenario), { equal: isEqual });
      this.scenarioSettingsCache.set(scenario, cached);
    }
    return cached();
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @returns the heating equipment configuration of the scenario's energy source
   */
  scenarioConfiguration(scenario: AssessmentScenario): HeatingEquipmentConfiguration {
    return deriveHeatingEquipmentConfiguration(this.scenarioSettings(scenario));
  }

  /** Adding or removing an entry in one scenario adds or removes it in every other scenario too (see `propagateLossListChange`). */
  updateLossesProperty<K extends keyof Losses>(scenario: AssessmentScenario, lossKey: K, value: Losses[K]): void {
    const current = this.processHeating.getValue();
    if (!current) {
      return;
    }
    const updated = propagateLossListChange(current, scenario, lossKey, value);
    if (updated !== current) {
      this.setProcessHeating(updated);
    }
  }

  /** Adding or removing equipment in one scenario adds or removes it in every other scenario too (see `propagateAuxiliaryEquipmentChange`). */
  updateAuxiliaryEquipment(scenario: AssessmentScenario, items: AuxiliaryEquipmentItem[]): void {
    const current = this.processHeating.getValue();
    if (current) {
      this.setProcessHeating(propagateAuxiliaryEquipmentChange(current, scenario, items));
    }
  }

  async initAssessmentSettings(assessment: Assessment): Promise<void> {
    let settings: Settings = this.settingsDbService.getByAssessmentId(assessment, true);
    if (settings) {
      this.setSettings(settings);
      return;
    }

    let dirSettings = this.settingsDbService.getByAssessmentId(assessment, false);
    delete dirSettings.id;
    delete dirSettings.directoryId;
    dirSettings.assessmentId = assessment.id;
    await firstValueFrom(this.settingsDbService.addWithObservable(dirSettings));
    const updatedSettings = await firstValueFrom(this.settingsDbService.getAllSettings());
    this.settingsDbService.setAll(updatedSettings);
    settings = this.settingsDbService.getByAssessmentId(assessment, true);

    if (settings.unitsOfMeasure === 'Metric' && this.convertStoredData({ ...settings, unitsOfMeasure: 'Imperial' }, settings)) {
      await firstValueFrom(this.assessmentDbService.updateWithObservable(this.assessmentValue));
    }

    this.setSettings(settings);
  }

  /**
   * Converts stored data to `newSettings` units, or only relabels it, then applies the settings.
   * Writing both to disk is the persistence service's job.
   * @param newSettings the settings to apply
   * @param convertData when false, stored values are kept as entered and only relabeled as `newSettings` units
   * @returns whether the stored data changed, and whether any value was converted
   */
  applySettings(newSettings: Settings, convertData: boolean): AppliedSettingsChange {
    const original = this.processHeating.getValue();
    const dataChanged = convertData
      ? this.convertStoredData(this.settingsValue, newSettings)
      : this.relabelStoredData(newSettings);
    const valuesConverted = convertData && dataChanged
      && !isEqual({ ...this.processHeating.getValue(), lossDataUnits: undefined }, { ...original, lossDataUnits: undefined });
    this.setSettings(newSettings);
    return { dataChanged, valuesConverted };
  }

  /**
   * @returns Whether stored data was converted and pushed through `setProcessHeating`.
   */
  private convertStoredData(oldSettings: Settings, newSettings: Settings): boolean {
    const phast = this.processHeating.getValue();
    if (!phast) {
      return false;
    }
    const converted = convertProcessHeatingEnergyUnit(convertProcessHeatingUnits(phast, oldSettings, newSettings), oldSettings, newSettings);
    if (converted === phast) {
      return false;
    }
    this.setProcessHeating(converted);
    return true;
  }

  /**
   * Only the classic PHAST view reads `lossDataUnits`; it prompts to update data when that differs
   * from the settings units, so keeping it in sync prevents a false prompt there.
   *
   * @returns Whether `lossDataUnits` changed and was pushed through `setProcessHeating`.
   */
  private relabelStoredData(newSettings: Settings): boolean {
    const phast = this.processHeating.getValue();
    if (!phast || phast.lossDataUnits === newSettings.unitsOfMeasure) {
      return false;
    }
    this.setProcessHeating({ ...phast, lossDataUnits: newSettings.unitsOfMeasure });
    return true;
  }
}
