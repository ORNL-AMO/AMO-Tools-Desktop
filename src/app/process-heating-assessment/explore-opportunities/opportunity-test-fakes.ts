import { computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import { Settings } from '../../shared/models/settings';
import { PHAST } from '../models/phast';
import { HeatingEquipmentConfiguration } from '../models/views';
import { ProcessHeatingModification, resolveSelectedModificationId, ScenarioOverrides } from '../models/modification';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { getEffectivePhast } from '../services/scenario-merge.util';

/** Spec-only stand-in for `ProcessHeatingAssessmentService`: real merge, in-memory state. */
export class FakeProcessHeatingAssessmentService {
  readonly processHeatingSignal: WritableSignal<PHAST>;
  readonly settingsSignal: WritableSignal<Settings> = signal<Settings>({ unitsOfMeasure: 'Imperial' } as Settings);
  /** Each scenario's heating equipment configuration; fuel-fired when not set. */
  readonly scenarioConfigurations = signal<Record<string, HeatingEquipmentConfiguration>>({});

  constructor(baseline: PHAST = { losses: {}, modifications: [] }) {
    this.processHeatingSignal = signal<PHAST>(baseline);
  }

  updateProcessHeatingProperty<K extends keyof PHAST>(key: K, value: PHAST[K]): void {
    this.processHeatingSignal.set({ ...this.processHeatingSignal(), [key]: value });
  }

  updateModificationProperty<K extends keyof ScenarioOverrides>(modificationId: string, key: K, value: ScenarioOverrides[K]): void {
    const current = this.processHeatingSignal();
    const modifications = (current.modifications ?? []) as ProcessHeatingModification[];
    const index = modifications.findIndex(modification => modification.id === modificationId);
    if (index === -1) return;
    const updated = [...modifications];
    updated[index] = { ...updated[index], scenarioOverrides: { ...updated[index].scenarioOverrides, [key]: value } };
    this.processHeatingSignal.set({ ...current, modifications: updated });
  }

  scenarioPhast(scenario: string): PHAST | undefined {
    const baseline = this.processHeatingSignal();
    if (scenario === 'baseline') {
      return baseline;
    }
    const modifications = (baseline.modifications ?? []) as ProcessHeatingModification[];
    const modification = modifications.find(candidate => candidate.id === scenario);
    return modification ? getEffectivePhast(baseline, modification) : undefined;
  }

  readScenarioPhast(scenario: string): PHAST | undefined {
    return this.scenarioPhast(scenario);
  }

  readScenarioField<K extends keyof PHAST>(scenario: string, key: K): PHAST[K] {
    return this.scenarioPhast(scenario)?.[key];
  }

  scenarioConfiguration(scenario: string): HeatingEquipmentConfiguration {
    return this.scenarioConfigurations()[scenario] ?? HeatingEquipmentConfiguration.FUEL_FIRED;
  }

  readLoss(scenario: string, lossKey: keyof PHAST['losses']) {
    return this.scenarioPhast(scenario)?.losses?.[lossKey];
  }
}

/** Spec-only stand-in for `ProcessHeatingUiService`: real modification selection rule over the injected assessment state. */
export class FakeProcessHeatingUiService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  activeModificationIdSignal: WritableSignal<string | undefined> = signal<string | undefined>(undefined);
  readonly childView: WritableSignal<string> = signal<string>('');
  readonly selectedModificationId: Signal<string | undefined> = computed(() =>
    resolveSelectedModificationId(this.assessmentService.processHeatingSignal()?.modifications ?? [], this.activeModificationIdSignal())
  );

}

/** Spec-only stand-in for `ExpertViewTabStateService`, for specs that use the real `ModificationService`. */
export class FakeExpertViewTabStateService {
  markShownTabVisited(): void {}

  clearTabsToVisit(_modificationId: string): void {}
}
