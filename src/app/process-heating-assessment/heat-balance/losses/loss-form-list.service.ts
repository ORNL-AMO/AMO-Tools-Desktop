import { computed, DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';
import { Observable, Subscription, take } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { getNewIdString } from '../../../shared/helperFunctions';
import { ConfirmActionComponent, ConfirmActionData } from '../../../shared/confirm-action/confirm-action.component';
import { ModalDialogService } from '../../../shared/modal-dialog.service';
import { Settings } from '../../../shared/models/settings';
import { Losses } from '../../models/phast';
import { lossViewFor, ProcessHeatingView } from '../../models/views';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { ExpertViewTabStateService } from '../../services/expert-view-tab-state.service';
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
  private readonly tabStateService = inject(ExpertViewTabStateService);
  private readonly modalDialogService = inject(ModalDialogService);

  protected readonly scenario = signal<AssessmentScenario>('baseline');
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

  private initialized = false;

  constructor() {
    effect(() => this.syncAddedAndRemovedLosses());
  }

  /**
   * Picks up entries another view added to or removed from this scenario's saved list, e.g. Expert View's other side,
   * since loss entries stay paired across scenarios. Own saves keep the same ids, so they change nothing here.
   */
  private syncAddedAndRemovedLosses(): void {
    const saved = this.readItems(this.scenario()) ?? [];
    untracked(() => {
      if (this.initialized && saved.every(loss => loss.id)) this.applyAddedAndRemoved(saved);
    });
  }

  protected abstract readItems(scenario: AssessmentScenario): TLoss[] | undefined;
  protected abstract writeItems(scenario: AssessmentScenario, items: TLoss[]): void;
  protected abstract buildForm(loss: TLoss): TForm;
  protected abstract buildLoss(form: TForm): TLoss;
  protected abstract calculateResult(form: TForm, settings: Settings): number | null;
  /** Expert View tab that edits these entries. */
  protected abstract tabView(): ProcessHeatingView;

  initialize(scenario: AssessmentScenario = 'baseline'): void {
    this.scenario.set(scenario);
    const losses = this.readItems(scenario) ?? [];
    const items = losses.map((loss, idx) => this.buildItem(this.ensureId(loss), idx + 1));
    this.store.load(items);
    this.initialized = true;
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

  /** Entries stay paired across scenarios, so every modification that receives a copy has the tab marked to visit. */
  add(): void {
    const id = getNewIdString();
    const item = this.buildItem({ ...this.newLoss(), id }, this.store.all().length + 1);
    const otherModificationIds = (this.assessmentService.processHeatingSignal()?.modifications ?? [])
      .map(modification => modification.id)
      .filter(modificationId => modificationId !== this.scenario());
    const countsBefore = otherModificationIds.map(modificationId => this.readItems(modificationId)?.length ?? 0);
    this.store.add(item);
    this.saveLosses();
    const receivedCopy = otherModificationIds.filter((modificationId, index) => (this.readItems(modificationId)?.length ?? 0) > countsBefore[index]);
    this.tabStateService.addTabToVisit(receivedCopy, this.tabView());
  }

  /** Removing an entry also removes it from every other scenario (entries stay paired), so that asks first. */
  remove(id: string): void {
    const modificationCount = this.assessmentService.processHeatingSignal()?.modifications?.length ?? 0;
    if (modificationCount === 0) {
      this.removeItem(id);
      return;
    }
    const name = this.items().find(item => item.id === id)?.name;
    const dialogRef = this.modalDialogService.openModal<string, ConfirmActionData, ConfirmActionComponent>(ConfirmActionComponent, {
      width: '600px',
      data: {
        modalTitle: this.removeTitle,
        confirmMessage: `Remove '${name}'? It will also be removed from ${otherScenariosLabel(this.scenario(), modificationCount)}.`,
        resourceId: id,
        actionName: 'Remove',
      },
    });
    dialogRef.closed.pipe(take(1)).subscribe(confirmedId => {
      if (confirmedId === id) this.removeItem(id);
    });
  }

  private removeItem(id: string): void {
    this.dropItem(id);
    this.saveLosses();
  }

  private dropItem(id: string): void {
    this.subscriptions.get(id)?.unsubscribe();
    this.subscriptions.delete(id);
    this.store.remove(id);
  }

  private applyAddedAndRemoved(saved: TLoss[]): void {
    const savedIds = new Set(saved.map(loss => loss.id));
    const dropped = this.store.all().filter(item => !savedIds.has(item.id));
    dropped.forEach(item => this.dropItem(item.id));
    const ownIds = new Set(this.store.all().map(item => item.id));
    const added = saved.filter(loss => !ownIds.has(loss.id));
    added.forEach(loss => this.store.add(this.buildItem(loss as TLoss & EntityWithId, this.store.all().length + 1)));
    if (dropped.length > 0 || added.length > 0) {
      this.onLossesChanged();
    }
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
    const losses = this.store.all().map(item => ({
      ...this.buildLoss(item.form),
      id: item.id,
      name: item.name,
      heatLoss: item.heatLoss ?? undefined,
    }));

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

  /** Title of the dialog confirming a removal. */
  protected readonly removeTitle: string = 'Remove Loss';
}

/**
 * @param scenario scenario the entry is removed from
 * @param modificationCount number of modifications in the assessment
 * @returns the other scenarios a removal also applies to, e.g. "the baseline and 2 other modifications"
 */
function otherScenariosLabel(scenario: AssessmentScenario, modificationCount: number): string {
  if (scenario === 'baseline') {
    return modificationCount === 1 ? '1 modification' : `${modificationCount} modifications`;
  }
  const otherModifications = modificationCount - 1;
  if (otherModifications === 0) {
    return 'the baseline';
  }
  return otherModifications === 1 ? 'the baseline and 1 other modification' : `the baseline and ${otherModifications} other modifications`;
}

/**
 * {@link ItemFormListService} for one loss type stored under `losses`. A type whose entries switch between
 * form shapes (cooling's gas/liquid, charge material's solid/liquid/gas) swaps them through `replaceForm`.
 */
export abstract class LossFormListService<TLoss extends LossEntity, TForm extends FormGroup<any>> extends ItemFormListService<TLoss, TForm> {
  protected abstract readonly lossKey: keyof Losses;

  protected tabView(): ProcessHeatingView {
    return lossViewFor(this.lossKey);
  }

  protected readItems(scenario: AssessmentScenario): TLoss[] | undefined {
    return this.assessmentService.lossSignal(scenario, this.lossKey) as TLoss[] | undefined;
  }

  protected writeItems(scenario: AssessmentScenario, losses: TLoss[]): void {
    /** `TLoss[]` matches `Losses[typeof this.lossKey]` per subclass, but TS can't verify that generically here. */
    this.assessmentService.updateLossesProperty(scenario, this.lossKey, losses as never);
  }
}
