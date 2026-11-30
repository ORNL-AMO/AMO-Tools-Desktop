import { computed, DestroyRef, inject, Signal, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { getNewIdString } from '../../../shared/helperFunctions';
import { Settings } from '../../../shared/models/settings';
import { Losses } from '../../models/phast';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { AssessmentScenario } from '../../services/scenario-settings.util';
import { EntityWithId, LossItemsStore } from './loss-items-store';
import { createLossDifferences, LossFieldDifferences } from './loss-compare.util';

export interface LossFormItem<TForm> extends EntityWithId {
  name: string;
  form: TForm;
  collapse: boolean;
  heatLoss: number | null;
}

export interface LossEntity {
  id?: string;
  name?: string;
  heatLoss?: number;
}

/**
 * Shared multi-entry list behavior: load, build a per-entry form, recalculate and autosave on
 * `valueChanges`, add/remove/rename. Parameterized by where the entries are stored and three hooks for
 * what's type-specific (form build, entry build, calculation).
 *
 * Heat balance losses use it through {@link LossFormListService}, which stores entries under `losses`;
 * extend it directly only for a list stored elsewhere on the scenario (e.g. `AuxiliaryEquipmentService`).
 * Naming (`TLoss`, `heatLoss`, `onLossesChanged`) follows the loss case.
 */
export abstract class ItemFormListService<TLoss extends LossEntity, TForm extends FormGroup<any>> {
  protected readonly destroyRef = inject(DestroyRef);
  protected readonly assessmentService = inject(ProcessHeatingAssessmentService);

  protected readonly scenario = signal<AssessmentScenario>('baseline');
  /** Whether the calculated `heatLoss` is added to each saved entry. Off for a loss type whose saved shape has no `heatLoss`. */
  protected readonly savesCalculatedHeatLoss: boolean = true;
  private readonly store = new LossItemsStore<LossFormItem<TForm>>();
  private readonly subscriptions = new Map<string, Subscription>();
  private readonly differences = createLossDifferences<TLoss>(
    this.scenario,
    source => this.readItems(source),
    loss => this.normalize(loss),
  );

  readonly items: Signal<LossFormItem<TForm>[]> = this.store.all;
  readonly total: Signal<number> = computed(() =>
    this.items().reduce((sum, item) => sum + (item.heatLoss ?? 0), 0)
  );

  protected abstract readItems(scenario: AssessmentScenario): TLoss[] | undefined;
  protected abstract writeItems(scenario: AssessmentScenario, items: TLoss[]): void;
  protected abstract buildForm(loss: TLoss): TForm;
  protected abstract buildLoss(form: TForm): TLoss;
  protected abstract calculateResult(form: TForm, settings: Settings): number | null;

  initialize(scenario: AssessmentScenario = 'baseline'): void {
    this.scenario.set(scenario);
    const losses = this.readItems(scenario) ?? [];
    const items = losses.map((loss, idx) => this.buildItem(this.ensureId(loss), idx + 1));
    this.store.load(items);
    this.onLossesChanged();
  }

  updateItem(id: string): void {
    const item = this.store.get(id);
    if (!item) return;
    const updated = { ...item };
    this.calculateItemResult(updated);
    this.store.set(id, updated);
    this.saveLosses();
  }

  setName(id: string, name: string): void {
    this.store.update(id, { name });
    this.saveLosses();
  }

  toggleCollapse(id: string): void {
    const item = this.store.get(id);
    if (item) this.store.update(id, { collapse: !item.collapse });
  }

  add(): void {
    const id = getNewIdString();
    const item = this.buildItem({ ...this.newLoss(), id }, this.store.all().length + 1);
    this.store.add(item);
    this.saveLosses();
  }

  remove(id: string): void {
    this.subscriptions.get(id)?.unsubscribe();
    this.subscriptions.delete(id);
    this.store.remove(id);
    this.saveLosses();
  }

  /**
   * @param id loss item id
   * @returns fields of the item that differ from baseline, or undefined when none apply (baseline scenario, new item)
   */
  differingFields(id: string): LossFieldDifferences<TLoss> | undefined {
    return this.differences().get(id);
  }

  /** Rebuilds a saved loss through the form so it compares in the shape a save would persist. */
  private normalize(loss: TLoss): TLoss {
    return { ...this.buildLoss(this.buildForm(loss)), id: loss.id, heatLoss: loss.heatLoss };
  }

  /** Swaps an entry's form for one of a different shape (e.g. a cooling loss switching gas <-> liquid). */
  protected replaceForm(id: string, form: TForm): void {
    const item = this.store.get(id);
    if (!item) return;
    const updated = { ...item, form };
    this.calculateItemResult(updated);
    this.store.set(id, updated);
    this.observeItem(updated);
    this.saveLosses();
  }

  private ensureId(loss: TLoss): TLoss & EntityWithId {
    return loss.id ? (loss as TLoss & EntityWithId) : { ...loss, id: getNewIdString() };
  }

  private buildItem(loss: TLoss & EntityWithId, fallbackIdx: number): LossFormItem<TForm> {
    const item: LossFormItem<TForm> = {
      id: loss.id,
      name: loss.name ?? this.defaultName(fallbackIdx),
      form: this.buildForm(loss),
      collapse: false,
      heatLoss: loss.heatLoss ?? null,
    };
    this.calculateItemResult(item);
    this.observeItem(item);
    return item;
  }

  private observeItem(item: LossFormItem<TForm>): void {
    this.subscriptions.get(item.id)?.unsubscribe();
    const valueChanges: Observable<unknown> = item.form.valueChanges;
    const subscription = valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateItem(item.id);
    });
    this.subscriptions.set(item.id, subscription);
  }

  private calculateItemResult(item: LossFormItem<TForm>): void {
    if (item.form.valid) {
      const settings = this.assessmentService.settingsSignal();
      item.heatLoss = this.calculateResult(item.form, settings);
    } else {
      item.heatLoss = null;
    }
  }

  private saveLosses(): void {
    const losses = this.store.all().map(item => {
      const loss = { ...this.buildLoss(item.form), id: item.id, name: item.name };
      return this.savesCalculatedHeatLoss ? { ...loss, heatLoss: item.heatLoss ?? undefined } : loss;
    });

    this.writeItems(this.scenario(), losses);
    this.onLossesChanged();
  }

  /**
   * Recalculates every entry's cached result after something outside the entry's own form changes its validity.
   * Not persisted until the next save, so a reader of the saved `heatLoss` can briefly see the previous value.
   */
  protected refreshResults(): void {
    for (const item of this.store.all()) {
      const updated = { ...item };
      this.calculateItemResult(updated);
      if (updated.heatLoss !== item.heatLoss) {
        this.store.set(item.id, updated);
      }
    }
  }

  /** Starting values for a new entry; saved entries rebuild from exactly what was saved so a cleared field stays invalid. */
  protected newLoss(): TLoss {
    return {} as TLoss;
  }

  /** Called after entries are loaded or saved; override for work that depends on the scenario's updated losses. */
  protected onLossesChanged(): void {}

  /** Name for a saved entry that has none. */
  protected defaultName(index: number): string {
    return `Loss #${index}`;
  }
}

/**
 * {@link ItemFormListService} for one loss type stored under `losses`. A type whose entries switch between
 * form shapes (cooling's gas/liquid, charge material's solid/liquid/gas) swaps them through `replaceForm`.
 */
export abstract class LossFormListService<TLoss extends LossEntity, TForm extends FormGroup<any>> extends ItemFormListService<TLoss, TForm> {
  protected abstract readonly lossKey: keyof Losses;

  protected readItems(scenario: AssessmentScenario): TLoss[] | undefined {
    return this.assessmentService.lossSignal(scenario, this.lossKey) as TLoss[] | undefined;
  }

  protected writeItems(scenario: AssessmentScenario, losses: TLoss[]): void {
    /** `TLoss[]` matches `Losses[typeof this.lossKey]` per subclass, but TS can't verify that generically here. */
    this.assessmentService.updateLossesProperty(scenario, this.lossKey, losses as never);
  }
}
