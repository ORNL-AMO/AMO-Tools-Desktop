import { OperatingCosts, OperatingHours } from '../../../shared/models/operations';
import { signal, WritableSignal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { GasLoadMaterialDbService } from '../../../indexedDb/gas-load-material-db.service';
import { LiquidLoadMaterialDbService } from '../../../indexedDb/liquid-load-material-db.service';
import { SolidLoadMaterialDbService } from '../../../indexedDb/solid-load-material-db.service';
import { WallLossesSurfaceDbService } from '../../../indexedDb/wall-losses-surface-db.service';
import { TestBed } from '@angular/core/testing';
import { ShowResultsCategories } from '../../../shared/models/phast/phast';
import { LeakageLoss } from '../../../shared/models/phast/losses/leakageLoss';
import { Settings } from '../../../shared/models/settings';
import { ProcessHeatingModification } from '../../models/modification';
import { PHAST, Losses } from '../../models/phast';
import { ModificationService } from '../../services/modification.service';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { ProcessHeatingResultsService } from '../../services/process-heating-results.service';
import { InputSummaryResultsService, InputSummaryUI } from './input-summary-results.service';
import { UNIT_SYMBOL } from '../../constants/display-text';

const NO_CATEGORIES: ShowResultsCategories = {
  showSlag: false,
  showAuxPower: false,
  showSystemEff: false,
  showFlueGas: false,
  showEnInput1: false,
  showEnInput2: false,
  showExGas: false,
};

function buildPhast(overrides: Partial<PHAST> = {}): PHAST {
  return {
    losses: {
      wallLosses: [{ name: 'North wall', surfaceTemperature: 300, ambientTemperature: 80, surfaceArea: 100 }],
    } as Losses,
    operatingHours: { hoursPerYear: 8000 } as OperatingHours,
    operatingCosts: { fuelCost: 5 } as OperatingCosts,
    ...overrides,
  };
}

describe('InputSummaryResultsService', () => {
  let service: InputSummaryResultsService;
  let settings: WritableSignal<Partial<Settings>>;
  let categories: WritableSignal<ShowResultsCategories>;
  let modificationOverrides: { settings?: Partial<Settings>; categories?: ShowResultsCategories };
  let scenarios: Record<string, PHAST>;
  let modifications: WritableSignal<ProcessHeatingModification[]>;

  function ui(): InputSummaryUI {
    return service.inputSummaryUI();
  }

  function section(label: string) {
    return ui().categories.flatMap(category => category.sections).find(candidate => candidate.label === label);
  }

  function row(sectionLabel: string, rowLabel: string) {
    return section(sectionLabel)?.rows.find(candidate => candidate.label === rowLabel);
  }

  beforeEach(() => {
    settings = signal<Partial<Settings>>({ unitsOfMeasure: 'Imperial', energySourceType: 'Fuel', furnaceType: 'Rotary Furnace' });
    categories = signal<ShowResultsCategories>({ ...NO_CATEGORIES });
    modificationOverrides = {};
    scenarios = { baseline: buildPhast(), mod1: buildPhast() };
    modifications = signal<ProcessHeatingModification[]>([{ id: 'mod1', scenarioOverrides: { name: 'Scenario 1' } }]);

    TestBed.configureTestingModule({
      providers: [
        InputSummaryResultsService,
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: settings,
            scenarioSettings: (scenario: string) => ({ ...settings(), ...(scenario === 'baseline' ? {} : modificationOverrides.settings) }),
            scenarioPhastSignal: (scenario: string) => scenarios[scenario],
          },
        },
        { provide: ModificationService, useValue: { modifications } },
        { provide: SolidLoadMaterialDbService, useValue: { dbSolidLoadChargeMaterials: new BehaviorSubject([{ id: 7, substance: 'Carbon Steel' }]) } },
        { provide: LiquidLoadMaterialDbService, useValue: { dbLiquidLoadChargeMaterials: new BehaviorSubject([{ id: 7, substance: 'Water' }]) } },
        { provide: GasLoadMaterialDbService, useValue: { dbGasLoadChargeMaterials: new BehaviorSubject([{ id: 7, substance: 'Nitrogen' }]) } },
        { provide: WallLossesSurfaceDbService, useValue: { dbWallLossesSurfaceMaterials: new BehaviorSubject([{ id: 3, surface: 'Vertical Cylinders', conditionFactor: 1.394 }]) } },
        {
          provide: ProcessHeatingResultsService,
          useValue: {
            scenarioResultCategories: (scenario: string) => scenario === 'baseline' ? categories() : modificationOverrides.categories ?? categories(),
          },
        },
      ],
    });
    service = TestBed.inject(InputSummaryResultsService);
  });

  it('builds an operations section from operating hours and costs', () => {
    expect(row('Operations', 'Operating Hours').baseline.value).toBe(8000);
    expect(row('Operations', 'Fuel Cost').baseline.value).toBe(5);
    expect(row('Operations', 'Furnace Type').baseline.value).toBe('Rotary Furnace');
  });

  it('prefers the custom furnace name', () => {
    settings.update(current => ({ ...current, customFurnaceName: 'My Furnace' }));
    expect(row('Operations', 'Furnace Type').baseline.value).toBe('My Furnace');
  });

  it('builds one section per list item, labeled with the item name', () => {
    expect(section('Wall Loss 1: North wall')).toBeDefined();
    expect(row('Wall Loss 1: North wall', 'Total Outside Surface Area').baseline.value).toBe(100);
  });

  it('uses imperial or metric unit labels', () => {
    expect(row('Wall Loss 1: North wall', 'Ambient Temperature').units).toBe(UNIT_SYMBOL.fahrenheit);
    settings.update(current => ({ ...current, unitsOfMeasure: 'Metric' }));
    expect(row('Wall Loss 1: North wall', 'Ambient Temperature').units).toBe(UNIT_SYMBOL.celsius);
  });

  it('omits rows with no value in any scenario', () => {
    expect(row('Wall Loss 1: North wall', 'Wind Velocity')).toBeUndefined();
  });

  it('shows modification values beside baseline', () => {
    scenarios['mod1'] = buildPhast({
      losses: { wallLosses: [{ name: 'North wall', surfaceTemperature: 250, ambientTemperature: 80, surfaceArea: 100 }] } as Losses,
    });
    const surfaceTemperature = row('Wall Loss 1: North wall', 'Average Surface Temperature');
    expect(surfaceTemperature.baseline.value).toBe(300);
    expect(surfaceTemperature.modifications[0].value).toBe(250);
  });

  it('leaves modification cells empty when the modification lacks the item', () => {
    scenarios['mod1'] = buildPhast({ losses: { wallLosses: [] } as Losses });
    expect(row('Wall Loss 1: North wall', 'Total Outside Surface Area').modifications[0].value).toBeNull();
  });

  it('adds sections for items only a modification has', () => {
    scenarios['mod1'] = buildPhast({
      losses: { wallLosses: [{ name: 'North wall', surfaceArea: 100 }, { name: 'South wall', surfaceArea: 50 }] } as Losses,
    });
    const added = row('Wall Loss 2: South wall', 'Total Outside Surface Area');
    expect(added.baseline.value).toBeNull();
    expect(added.modifications[0].value).toBe(50);
  });

  it('groups sections into categories, counting item entries but not scenario-level sections', () => {
    scenarios['baseline'] = buildPhast({
      losses: { wallLosses: [{ name: 'North wall', surfaceArea: 100 }, { name: 'South wall', surfaceArea: 50 }] } as Losses,
    });
    const categoriesByLabel = new Map(ui().categories.map(category => [category.label, category]));
    expect(categoriesByLabel.get('Wall Loss').count).toBe(2);
    expect(categoriesByLabel.get('Wall Loss').sections.length).toBe(2);
    expect(categoriesByLabel.get('Operations').count).toBeUndefined();
  });

  it('reports modification names', () => {
    expect(ui().modificationNames).toEqual([{ id: 'mod1', name: 'Scenario 1' }]);
  });

  describe('configuration-specific sections', () => {
    beforeEach(() => {
      const losses = {
        flueGasLosses: [{ flueGasType: 'By Volume', flueGasByVolume: { flueGasTemperature: 500 } }],
        auxiliaryPowerLosses: [{ supplyVoltage: 480 }],
      } as Losses;
      scenarios['baseline'] = buildPhast({ losses, systemEfficiency: 70 });
      scenarios['mod1'] = buildPhast({ losses, systemEfficiency: 75 });
    });

    it('hides flue gas and system efficiency when the configuration does not use them', () => {
      expect(section('Flue Gas Loss 1')).toBeUndefined();
      expect(section('Heat System Efficiency')).toBeUndefined();
    });

    it('shows flue gas for fuel-fired configurations', () => {
      categories.update(current => ({ ...current, showFlueGas: true }));
      expect(row('Flue Gas Loss 1', 'Flue Gas Temperature').baseline.value).toBe(500);
    });

    it('never shows saved auxiliary power losses', () => {
      categories.update(current => ({ ...current, showAuxPower: true }));
      expect(section('Auxiliary Power Loss 1')).toBeUndefined();
    });

    it('shows system efficiency with baseline and modification values', () => {
      categories.update(current => ({ ...current, showSystemEff: true }));
      const efficiency = row('Heat System Efficiency', 'Heat System Efficiency');
      expect(efficiency.baseline.value).toBe(70);
      expect(efficiency.modifications[0].value).toBe(75);
    });
  });

  describe('baseline and modification with different energy sources', () => {
    beforeEach(() => {
      const losses = { flueGasLosses: [{ flueGasType: 'By Volume', flueGasByVolume: { flueGasTemperature: 500 } }] } as Losses;
      scenarios['baseline'] = buildPhast({ losses });
      scenarios['mod1'] = buildPhast({ losses, systemEfficiency: 75 });
      categories.set({ ...NO_CATEGORIES, showFlueGas: true });
      modificationOverrides = {
        settings: { energySourceType: 'Steam', furnaceType: null },
        categories: { ...NO_CATEGORIES, showSystemEff: true },
      };
    });

    it("shows each scenario's own energy source", () => {
      const energySource = row('Operations', 'Energy Source');
      expect(energySource.baseline.value).toBe('Fuel');
      expect(energySource.modifications[0].value).toBe('Steam');
    });

    it("shows the sections of every scenario's energy source", () => {
      expect(section('Flue Gas Loss 1')).toBeDefined();
      expect(section('Heat System Efficiency')).toBeDefined();
    });

    it("leaves a scenario's column empty for a loss its energy source doesn't use, even with data kept from before the switch", () => {
      const temperature = row('Flue Gas Loss 1', 'Flue Gas Temperature');
      expect(temperature.baseline.value).toBe(500);
      expect(temperature.modifications[0].value).toBeNull();
    });

    it("leaves a scenario's column empty for a scenario-level section its energy source doesn't use", () => {
      scenarios['baseline'] = buildPhast({ ...scenarios['baseline'], systemEfficiency: 70 });
      const efficiency = row('Heat System Efficiency', 'Heat System Efficiency');
      expect(efficiency.baseline.value).toBeNull();
      expect(efficiency.modifications[0].value).toBe(75);
    });

    it('marks each loss type with the energy source of the only scenario that uses it', () => {
      const categoryOf = (label: string) => ui().categories.find(category => category.label === label);

      expect(categoryOf('Flue Gas Loss').marker?.label).toBe('Only used by Baseline (Fuel-fired)');
      expect(categoryOf('Heat System Efficiency').marker?.label).toBe('Only used by Scenario 1 (Steam-based)');
      expect(categoryOf('Operations').marker).toBeUndefined();
    });

    it('shows Gas Leakage for every scenario, whatever its energy source', () => {
      const leakageLosses = [{ id: 'leak-1', draftPressure: 0.1 }] as LeakageLoss[];
      scenarios['baseline'] = buildPhast({ ...scenarios['baseline'], losses: { ...scenarios['baseline'].losses, leakageLosses } });
      scenarios['mod1'] = buildPhast({ ...scenarios['mod1'], losses: { ...scenarios['mod1'].losses, leakageLosses } });

      const draftPressure = row('Gas Leakage Loss 1', 'Furnace Draft Pressure');
      expect(draftPressure?.baseline.value).toBe(0.1);
      expect(draftPressure?.modifications[0].value).toBe(0.1);
    });
  });

  describe('operating cost units', () => {
    it('shows energy cost units for the active unit system', () => {
      expect(row('Operations', 'Fuel Cost').units).toBe('$/MMBtu');
      settings.update(current => ({ ...current, unitsOfMeasure: 'Metric' }));
      expect(row('Operations', 'Fuel Cost').units).toBe('$/GJ');
    });

    it('shows mass cost units for EAF consumables', () => {
      scenarios['baseline'] = buildPhast({ operatingCosts: { coalCarbonCost: 1, electrodeCost: 2, electricityCost: 0.1 } as OperatingCosts });
      expect(row('Operations', 'Coal Carbon Cost').units).toBe('$/lb');
      expect(row('Operations', 'Electrode Cost').units).toBe('$/lb');
      expect(row('Operations', 'Electricity Cost').units).toBe('$/kWh');
    });
  });

  describe('wall surface', () => {
    beforeEach(() => {
      scenarios['baseline'] = buildPhast({
        losses: { wallLosses: [{ name: 'North wall', surfaceShape: 3, conditionFactor: 1.394 }] } as Losses,
      });
    });

    it('shows the selected surface by name, not its stored ID', () => {
      expect(row('Wall Loss 1: North wall', 'Surface Shape / Orientation').baseline.value).toBe('Vertical Cylinders');
    });

    it('shows the condition factor as the orientation factor', () => {
      expect(row('Wall Loss 1: North wall', 'Surface Shape / Orientation Factor').baseline.value).toBe(1.394);
      expect(row('Wall Loss 1: North wall', 'Condition Factor')).toBeUndefined();
    });
  });

  describe('entry alignment', () => {
    const wall = (id: string, name: string) => ({ id, name, surfaceArea: 10 });

    it('matches entries by ID when a modification deletes an earlier entry', () => {
      scenarios['baseline'] = buildPhast({ losses: { wallLosses: [wall('a', 'A'), wall('b', 'B')] } as Losses });
      scenarios['mod1'] = buildPhast({ losses: { wallLosses: [{ ...wall('b', 'B'), surfaceArea: 99 }] } as Losses });
      const first = row('Wall Loss 1: A', 'Total Outside Surface Area');
      const second = row('Wall Loss 2: B', 'Total Outside Surface Area');
      expect(first.modifications[0].value).toBeNull();
      expect(second.baseline.value).toBe(10);
      expect(second.modifications[0].value).toBe(99);
    });

    it('lists entries only a modification has after the baseline entries', () => {
      scenarios['baseline'] = buildPhast({ losses: { wallLosses: [wall('a', 'A')] } as Losses });
      scenarios['mod1'] = buildPhast({ losses: { wallLosses: [wall('c', 'C'), wall('a', 'A')] } as Losses });
      expect(ui().categories.flatMap(category => category.sections).map(section => section.label).filter(label => label.startsWith('Wall'))).toEqual(['Wall Loss 1: A', 'Wall Loss 2: C']);
    });

    it('falls back to position for entries saved without an ID', () => {
      scenarios['baseline'] = buildPhast({ losses: { wallLosses: [{ name: 'Legacy', surfaceArea: 10 }] } as Losses });
      scenarios['mod1'] = buildPhast({ losses: { wallLosses: [{ name: 'Legacy', surfaceArea: 20 }] } as Losses });
      expect(row('Wall Loss 1: Legacy', 'Total Outside Surface Area').modifications[0].value).toBe(20);
    });
  });

  describe('charge material', () => {
    it('shows the selected material by name and the reaction type', () => {
      const losses = {
        chargeMaterials: [{
          name: 'Batch 1',
          chargeMaterialType: 'Liquid',
          liquidChargeMaterial: { materialId: 7, thermicReactionType: 1, chargeFeedRate: 5 },
        }],
      } as unknown as Losses;
      scenarios['baseline'] = buildPhast({ losses });
      expect(row('Charge Material 1: Batch 1', 'Name of Material').baseline.value).toBe('Water');
      expect(row('Charge Material 1: Batch 1', 'Type of Reaction').baseline.value).toBe('Exothermic');
    });

    it('reads fields from the active material type only', () => {
      const losses = {
        chargeMaterials: [{
          name: 'Steel',
          chargeMaterialType: 'Solid',
          solidChargeMaterial: { chargeFeedRate: 1000, meltingPoint: 2500 },
          gasChargeMaterial: { feedRate: 99 },
        }],
      } as unknown as Losses;
      scenarios['baseline'] = buildPhast({ losses });
      expect(row('Charge Material 1: Steel', 'Charge Feed Rate').baseline.value).toBe(1000);
      expect(row('Charge Material 1: Steel', 'Melting Point').baseline.value).toBe(2500);
      expect(row('Charge Material 1: Steel', 'Gas Feed Rate')).toBeUndefined();
    });
  });

  it('returns undefined without settings', () => {
    settings.set(undefined);
    expect(ui()).toBeUndefined();
  });
});
