import {
  EXPERT_VIEW_LOSS_VIEWS, getEnergySourceTabChanges, HEAT_BALANCE_VIEW_LINKS, HeatingEquipmentConfiguration, LOSS_KEYS, LOSS_TYPES, LOSS_VIEW_KEYS,
  LOSS_VIEW_NOTES_KEY, LossView, POSITION_PAIRED_LOSS_KEYS, TABBED_LOSS_TYPES,
} from './views';

const HC = HeatingEquipmentConfiguration;

/** Heat Balance tabs each configuration shows that at least one other configuration hides. */
const CONFIGURATION_ONLY_TABS: Record<HeatingEquipmentConfiguration, string[]> = {
  [HC.FUEL_FIRED]: ['Flue Gas'],
  [HC.ELECTROTECHNOLOGY_STANDARD]: ['Energy Input Exhaust Gas'],
  [HC.ELECTROTECHNOLOGY_EAF]: ['Energy Input', 'Exhaust Gas', 'Slag'],
  [HC.CUSTOM_ELECTROTECHNOLOGY]: ['Heat System Efficiency'],
  [HC.STEAM]: ['Heat System Efficiency'],
};

describe('getEnergySourceTabChanges', () => {
  const configurations = Object.values(HC);

  it('reports no changes when the configuration is unchanged', () => {
    configurations.forEach(configuration => {
      expect(getEnergySourceTabChanges(configuration, configuration)).toEqual({ hidden: [], added: [] });
    });
  });

  configurations.forEach(from => {
    configurations.filter(to => to !== from).forEach(to => {
      it(`lists hidden and added tabs from ${from} to ${to}`, () => {
        const { hidden, added } = getEnergySourceTabChanges(from, to);

        expect(hidden.map(link => link.label)).toEqual(CONFIGURATION_ONLY_TABS[from].filter(tab => !CONFIGURATION_ONLY_TABS[to].includes(tab)));
        expect(added.map(link => link.label)).toEqual(CONFIGURATION_ONLY_TABS[to].filter(tab => !CONFIGURATION_ONLY_TABS[from].includes(tab)));
      });
    });
  });

  it('keeps tabs shared by both configurations out of both lists', () => {
    expect(getEnergySourceTabChanges(HC.STEAM, HC.CUSTOM_ELECTROTECHNOLOGY)).toEqual({ hidden: [], added: [] });
  });
});

describe('LOSS_TYPES', () => {
  const lossTabs = HEAT_BALANCE_VIEW_LINKS.map(link => link.view).filter(view => view !== LossView.OPERATIONS && view !== LossView.HEAT_SYSTEM_EFFICIENCY);

  it('gives every loss tab a loss type, and each loss type at most one tab', () => {
    expect(lossTabs.map(view => LOSS_VIEW_KEYS[view]).every(Boolean)).toBeTrue();
    expect(new Set(Object.values(LOSS_VIEW_KEYS)).size).toBe(Object.keys(LOSS_VIEW_KEYS).length);
    lossTabs.forEach(view => expect(TABBED_LOSS_TYPES[LOSS_VIEW_KEYS[view]].view).toBe(view));
  });

  it('lists every loss type once', () => {
    expect(new Set(LOSS_KEYS).size).toBe(Object.keys(LOSS_TYPES).length);
  });

  it('gives every Expert View tab its own notes field', () => {
    const notesKeys = [...EXPERT_VIEW_LOSS_VIEWS].map(view => LOSS_VIEW_NOTES_KEY[view]);

    expect(notesKeys.every(Boolean)).toBeTrue();
    expect(new Set(notesKeys).size).toBe(notesKeys.length);
  });

  it('puts Operations, every loss tab and Heat System Efficiency in Expert View', () => {
    expect([...EXPERT_VIEW_LOSS_VIEWS].sort()).toEqual([LossView.OPERATIONS, ...lossTabs, LossView.HEAT_SYSTEM_EFFICIENCY].sort());
  });

  it('pairs by position only the loss types whose results read the first entry', () => {
    expect([...POSITION_PAIRED_LOSS_KEYS].sort()).toEqual(['energyInputEAF', 'energyInputExhaustGasLoss', 'flueGasLosses']);
  });
});
