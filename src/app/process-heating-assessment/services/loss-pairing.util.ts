import { cloneDeep } from 'lodash';
import { AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { Losses, PHAST } from '../models/phast';
import { ProcessHeatingModification } from '../models/modification';
import { AssessmentScenario } from './scenario-settings.util';
import { ID_MATCHED_LOSS_KEYS } from './scenario-merge.util';

type LossEntry = { id?: string };

/**
 * Results read only the first entry of these, so a scenario's existing entry is the counterpart of another
 * scenario's entry at the same position; pairing them by id alone would give each scenario a second, unused entry.
 */
const POSITION_PAIRED_LOSS_KEYS: ReadonlySet<keyof Losses> = new Set<keyof Losses>(['flueGasLosses', 'energyInputEAF', 'energyInputExhaustGasLoss']);

interface EntryIdChanges {
  removedIds: ReadonlySet<string | undefined>;
  added: LossEntry[];
}

/** One scenario's own loss lists; `modification` is absent for the baseline. */
interface ScenarioLosses {
  modification?: ProcessHeatingModification;
  losses: Losses | undefined;
}

/**
 * A modification without `scenarioOverrides.losses` reads baseline's lists (see `getEffectivePhast`), so it is paired
 * already and never written to here.
 */
function hasOwnLosses(modification: ProcessHeatingModification): boolean {
  return !!modification.scenarioOverrides?.losses;
}

function withLossList(losses: Losses | undefined, lossKey: keyof Losses, items: LossEntry[] | undefined): Losses {
  return { ...losses, [lossKey]: items };
}

function withModificationLosses(modification: ProcessHeatingModification, losses: Losses): ProcessHeatingModification {
  return { ...modification, scenarioOverrides: { ...modification.scenarioOverrides, losses } };
}

function diffEntryIds(current: LossEntry[], next: LossEntry[]): EntryIdChanges {
  const currentIds = new Set(current.map(entry => entry.id));
  const nextIds = new Set(next.map(entry => entry.id));
  return {
    removedIds: new Set([...currentIds].filter(id => !nextIds.has(id))),
    added: next.filter(entry => !currentIds.has(entry.id)),
  };
}

/**
 * @param items one scenario's list
 * @param idsByPosition the id each position should carry; undefined where no scenario has an entry there
 * @returns the list with each entry re-keyed to its position's id (values kept), or `items` itself when no id changed.
 * An entry keeps its id when the list already uses the position's id elsewhere, including one given to an earlier
 * position here: when scenarios hold an id at different positions, `idsByPosition` can repeat it.
 */
function alignIdsByPosition(items: LossEntry[] | undefined, idsByPosition: (string | undefined)[]): LossEntry[] | undefined {
  if (!items) return items;
  const usedIds = new Set(items.map(entry => entry.id));
  let changed = false;
  const aligned = items.map((entry, index) => {
    const id = idsByPosition[index];
    if (id === undefined || entry.id === id || usedIds.has(id)) return entry;
    usedIds.add(id);
    changed = true;
    return { ...entry, id };
  });
  return changed ? aligned : items;
}

/**
 * Applies another scenario's adds and removes to one list: removed ids are dropped, then added entries are copied to
 * the end unless the list already has them.
 *
 * @param alignTo for position-paired loss types, the writing scenario's ids by position, applied before the copies
 */
function applyEntryIdChanges(items: LossEntry[] | undefined, changes: EntryIdChanges, alignTo: (string | undefined)[] | undefined): LossEntry[] | undefined {
  if (changes.removedIds.size === 0 && changes.added.length === 0) return items;
  const remaining = (items ?? []).filter(entry => !changes.removedIds.has(entry.id));
  const kept = alignTo ? alignIdsByPosition(remaining, alignTo) : remaining;
  const keptIds = new Set(kept.map(entry => entry.id));
  const copies = changes.added.filter(entry => !keptIds.has(entry.id)).map(entry => cloneDeep(entry));
  return [...kept, ...copies];
}

/**
 * Applies one scenario's loss list write and keeps every other scenario paired with it: entries the write removed
 * are removed everywhere, and entries it added are copied, with the same id, to the end of every other list.
 *
 * @param phast current assessment data
 * @param scenario 'baseline' or the id of the modification being written
 * @param lossKey loss type being written
 * @param nextItems the scenario's new list for that loss type
 * @returns the assessment with the write applied, or `phast` unchanged when `scenario` is an unknown modification
 */
export function propagateLossListChange<K extends keyof Losses>(phast: PHAST, scenario: AssessmentScenario, lossKey: K, nextItems: Losses[K]): PHAST {
  const modifications = (phast.modifications ?? []) as ProcessHeatingModification[];
  const writtenModification = modifications.find(modification => modification.id === scenario);
  if (scenario !== 'baseline' && !writtenModification) {
    return phast;
  }

  const ownLosses = writtenModification && hasOwnLosses(writtenModification) ? writtenModification.scenarioOverrides.losses : phast.losses;
  const next = (nextItems ?? []) as LossEntry[];
  const changes = diffEntryIds((ownLosses?.[lossKey] ?? []) as LossEntry[], next);
  const alignTo = POSITION_PAIRED_LOSS_KEYS.has(lossKey) ? next.map(entry => entry.id) : undefined;

  const baselineItems = phast.losses?.[lossKey] as LossEntry[] | undefined;
  const pairedBaseline = scenario === 'baseline' ? next : applyEntryIdChanges(baselineItems, changes, alignTo);
  const losses = pairedBaseline === baselineItems ? phast.losses : withLossList(phast.losses, lossKey, pairedBaseline);

  const pairedModifications = modifications.map(modification => {
    if (modification === writtenModification) {
      return withModificationLosses(modification, withLossList(modification.scenarioOverrides?.losses, lossKey, nextItems as LossEntry[]));
    }
    if (!hasOwnLosses(modification)) return modification;
    const items = modification.scenarioOverrides.losses[lossKey] as LossEntry[] | undefined;
    const paired = applyEntryIdChanges(items, changes, alignTo);
    return paired === items ? modification : withModificationLosses(modification, withLossList(modification.scenarioOverrides.losses, lossKey, paired));
  });
  const modificationsChanged = pairedModifications.some((modification, index) => modification !== modifications[index]);

  return {
    ...phast,
    losses,
    modifications: modificationsChanged ? pairedModifications : phast.modifications,
  };
}

function hasOwnAuxiliaryEquipment(modification: ProcessHeatingModification): boolean {
  return modification.scenarioOverrides?.auxiliaryEquipment !== undefined;
}

function withModificationEquipment(modification: ProcessHeatingModification, auxiliaryEquipment: AuxiliaryEquipmentItem[] | undefined): ProcessHeatingModification {
  return { ...modification, scenarioOverrides: { ...modification.scenarioOverrides, auxiliaryEquipment } };
}

/**
 * Auxiliary equipment counterpart of {@link propagateLossListChange}: equipment one scenario adds is copied, with the
 * same id, to every other scenario, and equipment it removes is removed everywhere. A modification without its own
 * list reads the baseline's (see `getEffectivePhast`), so it is paired already and never written to here.
 *
 * @param phast current assessment data
 * @param scenario 'baseline' or the id of the modification being written
 * @param nextItems the scenario's new equipment list
 * @returns the assessment with the write applied, or `phast` unchanged when `scenario` is an unknown modification
 */
export function propagateAuxiliaryEquipmentChange(phast: PHAST, scenario: AssessmentScenario, nextItems: AuxiliaryEquipmentItem[]): PHAST {
  const modifications = (phast.modifications ?? []) as ProcessHeatingModification[];
  const writtenModification = modifications.find(modification => modification.id === scenario);
  if (scenario !== 'baseline' && !writtenModification) {
    return phast;
  }

  const ownItems = writtenModification && hasOwnAuxiliaryEquipment(writtenModification)
    ? writtenModification.scenarioOverrides.auxiliaryEquipment
    : phast.auxiliaryEquipment;
  const changes = diffEntryIds(ownItems ?? [], nextItems);
  const pair = (items: AuxiliaryEquipmentItem[] | undefined) => applyEntryIdChanges(items, changes, undefined) as AuxiliaryEquipmentItem[] | undefined;

  const auxiliaryEquipment = scenario === 'baseline' ? nextItems : pair(phast.auxiliaryEquipment);
  const pairedModifications = modifications.map(modification => {
    if (modification === writtenModification) {
      return withModificationEquipment(modification, nextItems);
    }
    if (!hasOwnAuxiliaryEquipment(modification)) return modification;
    const items = modification.scenarioOverrides.auxiliaryEquipment;
    const paired = pair(items);
    return paired === items ? modification : withModificationEquipment(modification, paired);
  });
  const modificationsChanged = pairedModifications.some((modification, index) => modification !== modifications[index]);

  return {
    ...phast,
    auxiliaryEquipment,
    modifications: modificationsChanged ? pairedModifications : phast.modifications,
  };
}

/** @returns for each position, the id of the first list (in scenario order) with an entry there */
function firstIdsByPosition(lists: (LossEntry[] | undefined)[]): (string | undefined)[] {
  const ids: (string | undefined)[] = [];
  for (const list of lists) {
    (list ?? []).forEach((entry, index) => {
      if (ids[index] === undefined) ids[index] = entry.id;
    });
  }
  return ids;
}

/** @returns each id's entry from the first list (in scenario order) that has it, in first-seen order */
function firstEntriesById(lists: (LossEntry[] | undefined)[]): Map<string | undefined, LossEntry> {
  const firstSeen = new Map<string | undefined, LossEntry>();
  for (const list of lists) {
    for (const entry of list ?? []) {
      if (!firstSeen.has(entry.id)) firstSeen.set(entry.id, entry);
    }
  }
  return firstSeen;
}

/**
 * Appends a copy of every entry the list lacks. Existing entries never move, because Flue Gas, Energy Input and
 * Energy Input Exhaust Gas calculate from the first entry only.
 *
 * @returns the extended list, or `list` itself when nothing is missing
 */
function withMissingEntries(list: LossEntry[] | undefined, firstSeen: Map<string | undefined, LossEntry>): LossEntry[] | undefined {
  const ownIds = new Set((list ?? []).map(entry => entry.id));
  const missingIds = [...firstSeen.keys()].filter(id => !ownIds.has(id));
  if (missingIds.length === 0) return list;
  const copies = missingIds.map(id => cloneDeep(firstSeen.get(id)));
  return [...(list ?? []), ...copies];
}

function withScenarioList(scenario: ScenarioLosses, lossKey: keyof Losses, items: LossEntry[] | undefined): ScenarioLosses {
  return items === scenario.losses?.[lossKey] ? scenario : { ...scenario, losses: withLossList(scenario.losses, lossKey, items) };
}

/**
 * Load-time fix-up for assessments saved before loss entries were kept paired: gives the baseline and every
 * modification the same entries, by id, for every loss type. Must run after `ensureLossIdsForPhast`, which
 * backfills and aligns the ids this matches on.
 *
 * @param phast assessment data with loss ids backfilled
 * @returns the paired assessment, or the same `phast` reference when every loss type is already paired
 */
export function pairLossEntriesForPhast(phast: PHAST): PHAST {
  const modifications = (phast.modifications ?? []) as ProcessHeatingModification[];
  const snapshotted = modifications.filter(hasOwnLosses);
  if (snapshotted.length === 0) {
    return phast;
  }

  let scenarios: ScenarioLosses[] = [
    { losses: phast.losses },
    ...snapshotted.map(modification => ({ modification, losses: modification.scenarioOverrides.losses })),
  ];
  for (const lossKey of ID_MATCHED_LOSS_KEYS) {
    const listOf = (scenario: ScenarioLosses) => scenario.losses?.[lossKey] as LossEntry[] | undefined;
    if (POSITION_PAIRED_LOSS_KEYS.has(lossKey)) {
      const idsByPosition = firstIdsByPosition(scenarios.map(listOf));
      scenarios = scenarios.map(scenario => withScenarioList(scenario, lossKey, alignIdsByPosition(listOf(scenario), idsByPosition)));
    }
    const firstSeen = firstEntriesById(scenarios.map(listOf));
    scenarios = scenarios.map(scenario => withScenarioList(scenario, lossKey, withMissingEntries(listOf(scenario), firstSeen)));
  }

  const baselineLosses = scenarios.find(scenario => !scenario.modification).losses;
  const pairedLossesByModification = new Map(scenarios.filter(scenario => scenario.modification).map(scenario => [scenario.modification, scenario.losses]));
  const pairedModifications = modifications.map(modification => {
    const losses = pairedLossesByModification.get(modification);
    return !losses || losses === modification.scenarioOverrides.losses ? modification : withModificationLosses(modification, losses);
  });
  const modificationsChanged = pairedModifications.some((modification, index) => modification !== modifications[index]);
  if (baselineLosses === phast.losses && !modificationsChanged) {
    return phast;
  }

  return {
    ...phast,
    losses: baselineLosses,
    modifications: modificationsChanged ? pairedModifications : phast.modifications,
  };
}
