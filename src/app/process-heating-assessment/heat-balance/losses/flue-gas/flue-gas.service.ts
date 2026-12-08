import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { getNewIdString } from '../../../../shared/helperFunctions';
import { Settings } from '../../../../shared/models/settings';
import { FlueGas, FlueGasWarnings } from '../../../../shared/models/phast/losses/flueGas';
import { ProcessHeatingAssessmentService } from '../../../services/process-heating-assessment.service';
import { ExpertViewTabStateService } from '../../../services/expert-view-tab-state.service';
import { LossView } from '../../../models/views';
import { AssessmentScenario } from '../../../services/scenario-settings.util';
import { FlueGasAvailableHeatResult, FlueGasCalculationService } from './flue-gas-calculation.service';
import { DEFAULT_FLUE_GAS_NAME, FlueGasForm, FlueGasFormService, FlueGasMassForm, FlueGasType, isFlueGasMassForm } from './flue-gas-form.service';
import { getFlueGasByMassWarnings, getFlueGasByVolumeWarnings } from './flue-gas-warnings';
import { createLossDifferences, LossFieldDifferences } from '../loss-compare.util';

/**
 * Single-entry flue gas state. Results read only `flueGasLosses[0]`, so the form edits that entry and
 * leaves any extra imported entries untouched in the saved assessment.
 */
@Injectable()
export class FlueGasService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly tabStateService = inject(ExpertViewTabStateService);
  private readonly formService = inject(FlueGasFormService);
  private readonly calculationService = inject(FlueGasCalculationService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly scenario = signal<AssessmentScenario>('baseline');
  private id = getNewIdString();
  private name = DEFAULT_FLUE_GAS_NAME;
  private readonly differences = createLossDifferences<FlueGas>(
    this.scenario,
    source => this.assessmentService.lossSignal(source, 'flueGasLosses'),
    loss => this.normalize(loss),
  );

  readonly form = signal<FlueGasForm | null>(null);
  /** One-element list so the template can recreate the form component when the form is replaced. */
  readonly formList = computed(() => {
    const form = this.form();
    return form ? [form] : [];
  });
  readonly flueGasType = signal<FlueGasType>(FlueGasType.ByVolume);
  readonly result = signal<FlueGasAvailableHeatResult | null>(null);
  readonly warnings = signal<FlueGasWarnings | null>(null);

  private initialized = false;

  constructor() {
    effect(() => this.adoptSavedEntry());
  }

  /**
   * Switches to the saved entry when another view created it (e.g. Expert View's other side, since loss entries stay
   * paired). Saving under this service's own unsaved id would otherwise replace that entry in every scenario.
   */
  private adoptSavedEntry(): void {
    const savedId = this.assessmentService.lossSignal(this.scenario(), 'flueGasLosses')?.[0]?.id;
    untracked(() => {
      if (this.initialized && savedId && savedId !== this.id) this.initialize(this.scenario());
    });
  }

  initialize(scenario: AssessmentScenario = 'baseline'): void {
    this.initialized = true;
    this.scenario.set(scenario);
    const existing = this.assessmentService.lossSignal(scenario, 'flueGasLosses')?.[0];
    this.id = existing?.id ?? getNewIdString();
    this.name = existing?.name ?? DEFAULT_FLUE_GAS_NAME;
    this.setForm(existing?.flueGasType === FlueGasType.ByMass ? FlueGasType.ByMass : FlueGasType.ByVolume, existing);
  }

  /**
   * @returns fields of the flue gas entry that differ from baseline, or undefined when none apply (baseline scenario)
   */
  differingFields(): LossFieldDifferences<FlueGas> | undefined {
    return this.differences().get(this.id);
  }

  /** Rebuilds a saved entry through its form so it compares in the shape a save would persist. */
  private normalize(loss: FlueGas): FlueGas {
    const settings = this.assessmentService.settingsSignal();
    if (loss.flueGasType !== FlueGasType.ByMass) {
      return { ...this.formService.buildFlueGasLoss(this.formService.getFlueGasVolumeForm(loss, settings)), id: loss.id };
    }
    const form = this.formService.getFlueGasMassForm(loss, settings);
    form.patchValue(this.calculationService.deriveOxygenAndExcessAir(this.formService.buildFlueGasMassLoss(form).flueGasByMass), { emitEvent: false });
    return { ...this.formService.buildFlueGasMassLoss(form), id: loss.id };
  }

  /** Switching types intentionally discards the other type's values. */
  switchType(type: FlueGasType): void {
    if (type === this.flueGasType()) return;
    this.setForm(type, undefined);
    this.save(this.form());
  }

  private setForm(type: FlueGasType, loss: FlueGas | undefined): void {
    const settings = this.assessmentService.settingsSignal();
    const form: FlueGasForm = type === FlueGasType.ByMass
      ? this.formService.getFlueGasMassForm(loss, settings)
      : this.formService.getFlueGasVolumeForm(loss, settings);
    this.flueGasType.set(type);
    this.form.set(form);
    this.recalculate(form);
    (form.valueChanges as Observable<unknown>).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.update(form));
  }

  private update(form: FlueGasForm): void {
    this.formService.setTemperatureValidators(form);
    this.recalculate(form);
    this.save(form);
  }

  /**
   * Entries stay paired, so the entry a scenario creates on its first edit is copied to the others; each modification
   * that receives a copy has the tab marked to visit, as `ItemFormListService.add()` does.
   */
  private save(form: FlueGasForm): void {
    const entryCount = (scenario: string) => this.assessmentService.lossSignal(scenario, 'flueGasLosses')?.length ?? 0;
    const otherModificationIds = (this.assessmentService.processHeatingSignal()?.modifications ?? [])
      .map(modification => modification.id)
      .filter(modificationId => modificationId !== this.scenario());
    const countsBefore = otherModificationIds.map(entryCount);

    const extraLosses = this.assessmentService.lossSignal(this.scenario(), 'flueGasLosses')?.slice(1) ?? [];
    const losses: FlueGas[] = [{ ...this.formService.buildLoss(form, this.name), id: this.id }, ...extraLosses];
    this.assessmentService.updateLossesProperty(this.scenario(), 'flueGasLosses', losses);

    const receivedCopy = otherModificationIds.filter((modificationId, index) => entryCount(modificationId) > countsBefore[index]);
    this.tabStateService.addTabToVisit(receivedCopy, LossView.FLUE_GAS);
  }

  private recalculate(form: FlueGasForm): void {
    const settings = this.assessmentService.settingsSignal();
    if (isFlueGasMassForm(form)) {
      this.recalculateByMass(form, settings);
      return;
    }
    const volume = this.formService.buildFlueGasLoss(form, this.name).flueGasByVolume;
    this.warnings.set(getFlueGasByVolumeWarnings(volume, settings));
    this.result.set(form.valid ? this.calculationService.calculateByVolume(volume, settings) : null);
  }

  /** Keeps the derived O2 / excess air field in step with the entered one, as the saved shape stores both. */
  private recalculateByMass(form: FlueGasMassForm, settings: Settings): void {
    const mass = this.formService.buildFlueGasMassLoss(form, this.name).flueGasByMass;
    form.patchValue(this.calculationService.deriveOxygenAndExcessAir(mass), { emitEvent: false });
    const synced = this.formService.buildFlueGasMassLoss(form, this.name).flueGasByMass;
    this.warnings.set(getFlueGasByMassWarnings(synced, settings));
    this.result.set(form.valid ? this.calculationService.calculateByMass(synced, settings) : null);
  }
}
