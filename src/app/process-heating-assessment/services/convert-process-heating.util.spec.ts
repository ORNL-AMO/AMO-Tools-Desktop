import { cloneDeep } from 'lodash';
import { ConvertValue } from '../../shared/convert-units/ConvertValue';
import { Settings } from '../../shared/models/settings';
import { PHAST } from '../models/phast';
import { AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { MeteredEnergy, MeteredEnergyFuel } from '../../shared/models/phast/meteredEnergy';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { convertProcessHeatingEnergyUnit, convertProcessHeatingUnits } from './convert-process-heating.util';

describe('convertProcessHeatingUnits', () => {
  const imperial = { unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings;
  const metric = { unitsOfMeasure: 'Metric', energyResultUnit: 'GJ' } as Settings;

  function buildPhast(): PHAST {
    return {
      losses: {
        wallLosses: [{ id: 'wall-1', ambientTemperature: 212, surfaceTemperature: 392, surfaceArea: 100, windVelocity: 10 }],
        chargeMaterials: [
          { id: 'solid-1', chargeMaterialType: 'Solid', solidChargeMaterial: { specificHeatSolid: 0.3, meltingPoint: 2500, initialTemperature: 100, chargeFeedRate: 1000 } },
          { id: 'gas-1', chargeMaterialType: 'Gas', gasChargeMaterial: { specificHeatGas: 0.24, specificHeatVapor: 0.45, feedRate: 50 } },
        ],
        coolingLosses: [
          { id: 'air-1', coolingLossType: 'Other Gas', gasCoolingLoss: { initialTemperature: 70, finalTemperature: 212, outletTemperature: 212, flowRate: 100, gasDensity: 0.074887 } },
          { id: 'water-1', coolingLossType: 'Other Liquid', liquidCoolingLoss: { initialTemperature: 70, outletTemperature: 100, flowRate: 10, density: 8.338 } },
        ],
        flueGasLosses: [{ id: 'flue-1', flueGasType: 'By Volume', flueGasByVolume: { flueGasTemperature: 1400, ambientAirTemp: 70 } }],
        fixtureLosses: [{ id: 'fixture-1', specificHeat: 0.12, latentHeat: 100, meltingPoint: 1800, initialTemperature: 70 }],
        otherLosses: [{ id: 'other-1', heatLoss: 12.5 }],
      },
      operatingCosts: { fuelCost: 5, coalCarbonCost: 1, electrodeCost: 2, otherFuelCost: 4, electricityCost: 0.08 },
      co2SavingsData: { energyType: 'fuel', totalEmissionOutputRate: 400, totalFuelEmissionOutputRate: 53.06, electricityUse: 0, totalEmissionOutput: 0 },
      meteredEnergy: { meteredEnergyFuel: { fuelDescription: 'gas', heatingValue: 1000, fuelEnergy: 4.5, fuelFlowRateInput: 4479 } as never },
      designedEnergy: { fuel: true, zones: [{ name: 'Zone', designedEnergyFuel: { totalBurnerCapacity: 10 } } as never] },
    };
  }

  it('returns the same reference when the unit system is unchanged', () => {
    const phast = buildPhast();

    expect(convertProcessHeatingUnits(phast, imperial, imperial)).toBe(phast);
  });

  it('returns the same reference for an unsupported unit system', () => {
    const phast = buildPhast();

    expect(convertProcessHeatingUnits(phast, imperial, { ...metric, unitsOfMeasure: 'Custom' })).toBe(phast);
  });

  it('does not mutate its input', () => {
    const phast = buildPhast();
    const snapshot = cloneDeep(phast);

    convertProcessHeatingUnits(phast, imperial, metric);

    expect(phast).toEqual(snapshot);
  });

  it('handles an assessment with no optional branches', () => {
    expect(() => convertProcessHeatingUnits({}, imperial, metric)).not.toThrow();
    expect(convertProcessHeatingUnits({}, imperial, metric).lossDataUnits).toBe('Metric');
  });

  it('converts and rounds ordinary loss fields to 4 decimals', () => {
    const wall = convertProcessHeatingUnits(buildPhast(), imperial, metric).losses.wallLosses[0];

    expect(wall.ambientTemperature).toBe(100);
    expect(wall.surfaceTemperature).toBe(200);
    expect(wall.surfaceArea).toBe(9.2903);
    expect(wall.windVelocity).toBe(16.0934);
  });

  it('leaves empty fields empty instead of converting them to 0, and keeps a genuine 0 as 0', () => {
    const phast: PHAST = {
      losses: {
        wallLosses: [{ id: 'wall-1', ambientTemperature: null, surfaceTemperature: undefined, surfaceArea: 0, windVelocity: '' as never }],
      },
      operatingCosts: { coalCarbonCost: null, otherFuelCost: undefined, electrodeCost: 0 } as never,
    };

    const converted = convertProcessHeatingUnits(phast, imperial, metric);
    const wall = converted.losses.wallLosses[0];

    expect(wall.ambientTemperature).toBeNull();
    expect(wall.surfaceTemperature).toBeUndefined();
    expect(wall.windVelocity).toBe('' as never);
    expect(wall.surfaceArea).toBe(0);
    expect(converted.operatingCosts.coalCarbonCost).toBeNull();
    expect(converted.operatingCosts.otherFuelCost).toBeUndefined();
    expect(converted.operatingCosts.electrodeCost).toBe(0);
  });

  it('leaves material-DB-linked fields unrounded and rounds the rest of the same material', () => {
    const solid = convertProcessHeatingUnits(buildPhast(), imperial, metric).losses.chargeMaterials[0].solidChargeMaterial;

    expect(solid.specificHeatSolid).toBe(new ConvertValue(0.3, 'btulbF', 'kJkgC').convertedValue);
    expect(solid.meltingPoint).toBe(new ConvertValue(2500, 'F', 'C').convertedValue);
    expect(solid.initialTemperature).toBe(37.7778);
    expect(solid.chargeFeedRate).toBe(453.592);
  });

  it('converts a gas charge material with exact DB specific heat and rounded vapor specific heat', () => {
    const gas = convertProcessHeatingUnits(buildPhast(), imperial, metric).losses.chargeMaterials[1].gasChargeMaterial;

    expect(gas.specificHeatGas).toBe(new ConvertValue(0.24, 'btulbF', 'kJkgC').convertedValue);
    expect(gas.specificHeatVapor).toBe(Number(new ConvertValue(0.45, 'btulbF', 'kJkgC').convertedValue.toFixed(4)));
  });

  it('converts fixture hidden material fields exactly', () => {
    const fixture = convertProcessHeatingUnits(buildPhast(), imperial, metric).losses.fixtureLosses[0];

    expect(fixture.latentHeat).toBe(new ConvertValue(100, 'btuLb', 'kJkg').convertedValue);
    expect(fixture.meltingPoint).toBe(new ConvertValue(1800, 'F', 'C').convertedValue);
    expect(fixture.specificHeatLiquid).toBeUndefined();
  });

  it('converts a gas leakage opening area exactly, so a small opening keeps its leakage', () => {
    const phast = { ...buildPhast(), losses: { leakageLosses: [{ id: 'leak-1', openingArea: 0.06, draftPressure: 0.1 }] } } as PHAST;

    const leakage = convertProcessHeatingUnits(phast, imperial, metric).losses.leakageLosses[0];

    expect(leakage.openingArea).toBe(new ConvertValue(0.06, 'ft2', 'm2').convertedValue);
    expect(leakage.draftPressure).toBe(Number(new ConvertValue(0.1, 'inH2o', 'Pa').convertedValue.toFixed(4)));
  });

  it('converts Other Gas and Other Liquid cooling losses, including the mirrored gas outlet temperature', () => {
    const [gasLoss, liquidLoss] = convertProcessHeatingUnits(buildPhast(), imperial, metric).losses.coolingLosses;

    expect(gasLoss.gasCoolingLoss.finalTemperature).toBe(100);
    expect(gasLoss.gasCoolingLoss.outletTemperature).toBe(100);
    expect(gasLoss.gasCoolingLoss.initialTemperature).toBe(21.1111);
    expect(liquidLoss.liquidCoolingLoss.outletTemperature).toBe(37.7778);
  });

  it('converts flue gas by volume temperatures', () => {
    const flueGas = convertProcessHeatingUnits(buildPhast(), imperial, metric).losses.flueGasLosses[0].flueGasByVolume;

    expect(flueGas.flueGasTemperature).toBe(760);
    expect(flueGas.ambientAirTemp).toBe(21.1111);
  });

  it('does not touch Other heatLoss (it follows energyResultUnit) or the electricity cost', () => {
    const converted = convertProcessHeatingUnits(buildPhast(), imperial, metric);

    expect(converted.losses.otherLosses[0].heatLoss).toBe(12.5);
    expect(converted.operatingCosts.electricityCost).toBe(0.08);
  });

  it('converts fuel and steam cost per MMBtu or GJ without rounding', () => {
    const phast = { ...buildPhast(), operatingCosts: { fuelCost: 5, steamCost: 4 } };
    const costs = convertProcessHeatingUnits(phast, imperial, metric).operatingCosts;
    const roundTrip = convertProcessHeatingUnits(convertProcessHeatingUnits(phast, imperial, metric), metric, imperial).operatingCosts;

    expect(costs.fuelCost).toBeCloseTo(5 / 1.05506, 10);
    expect(costs.steamCost).toBeCloseTo(4 / 1.05506, 10);
    expect(roundTrip.fuelCost).toBeCloseTo(5, 10);
    expect(roundTrip.steamCost).toBeCloseTo(4, 10);
  });

  it('converts per-unit costs by the reciprocal of the quantity conversion', () => {
    const costs = convertProcessHeatingUnits(buildPhast(), imperial, metric).operatingCosts;

    expect(costs.coalCarbonCost).toBeCloseTo(2.2046, 3);
    expect(costs.electrodeCost).toBeCloseTo(4.4092, 3);
    expect(costs.otherFuelCost).toBeCloseTo(3.7913, 3);
  });

  it('converts emission rates per energy unit and leaves the electricity rate alone', () => {
    const co2 = convertProcessHeatingUnits(buildPhast(), imperial, metric).co2SavingsData;

    expect(co2.totalFuelEmissionOutputRate).toBeCloseTo(53.06 / 1.05506, 3);
    expect(co2.totalEmissionOutputRate).toBe(400);
  });

  it('converts metered and designed energy', () => {
    const converted = convertProcessHeatingUnits(buildPhast(), imperial, metric);

    expect(converted.meteredEnergy.meteredEnergyFuel.heatingValue).toBeCloseTo(new ConvertValue(1000, 'btuscf', 'kJNm3').convertedValue, 3);
    expect(converted.meteredEnergy.meteredEnergyFuel.fuelFlowRateInput).toBe(126.8311);
    expect(converted.designedEnergy.zones[0].designedEnergyFuel.totalBurnerCapacity).toBe(10.5506);
  });

  describe('metered fuel', () => {
    // Collection time is not unit-system dependent.
    function meteredFuelEnergy(fuel: MeteredEnergyFuel): number {
      return fuel.fuelFlowRateInput * fuel.heatingValue * fuel.collectionTime / 1_000_000;
    }

    function withMeteredFuel(fuel: MeteredEnergyFuel): PHAST {
      return { meteredEnergy: { meteredEnergyFuel: fuel } as MeteredEnergy };
    }

    it('converts a solid or liquid fuel flow rate as mass, keeping flow rate x heating value equal to fuel energy', () => {
      const coal = { fuelDescription: 'solidLiquid', fuelFlowRateInput: 500, heatingValue: 12000, collectionTime: 2, fuelEnergy: 12 } as MeteredEnergyFuel;

      const fuel = convertProcessHeatingUnits(withMeteredFuel(coal), imperial, metric).meteredEnergy.meteredEnergyFuel;

      expect(fuel.fuelFlowRateInput).toBeCloseTo(226.796, 3);
      expect(fuel.heatingValue).toBeCloseTo(27912, 0);
      expect(fuel.fuelEnergy).toBeCloseTo(12.66, 2);
      expect(meteredFuelEnergy(fuel)).toBeCloseTo(fuel.fuelEnergy, 2);
    });

    it('converts a gas heating value per volume, keeping flow rate x heating value equal to fuel energy', () => {
      const gas = { fuelDescription: 'gas', fuelFlowRateInput: 1000, heatingValue: 1020, collectionTime: 2, fuelEnergy: 2.04 } as MeteredEnergyFuel;

      const fuel = convertProcessHeatingUnits(withMeteredFuel(gas), imperial, metric).meteredEnergy.meteredEnergyFuel;

      expect(fuel.heatingValue).toBeCloseTo(new ConvertValue(1020, 'btuscf', 'kJNm3').convertedValue, 3);
      expect(meteredFuelEnergy(fuel)).toBeCloseTo(fuel.fuelEnergy, 2);
    });

    it('round-trips a solid or liquid fuel', () => {
      const coal = { fuelDescription: 'solidLiquid', fuelFlowRateInput: 500, heatingValue: 12000, collectionTime: 2, fuelEnergy: 12 } as MeteredEnergyFuel;

      const roundTrip = convertProcessHeatingUnits(convertProcessHeatingUnits(withMeteredFuel(coal), imperial, metric), metric, imperial);

      expect(roundTrip.meteredEnergy.meteredEnergyFuel.fuelFlowRateInput).toBeCloseTo(500, 2);
      expect(roundTrip.meteredEnergy.meteredEnergyFuel.heatingValue).toBeCloseTo(12000, 1);
    });
  });

  describe('auxiliary equipment rated motor power', () => {
    function withEquipment(ratedMotorPower: number, userSelectedHP: boolean): PHAST {
      return { auxiliaryEquipment: [{ id: 'aux-1', nameplateData: { ratedMotorPower }, userSelectedHP } as AuxiliaryEquipmentItem] };
    }

    it('converts hp to kW when switching to Metric', () => {
      const [item] = convertProcessHeatingUnits(withEquipment(200, true), imperial, metric).auxiliaryEquipment;

      expect(item.nameplateData.ratedMotorPower).toBeCloseTo(149.14, 2);
      expect(item.userSelectedHP).toBeFalse();
    });

    it('converts kW to hp when switching to Imperial', () => {
      const [item] = convertProcessHeatingUnits(withEquipment(149.14, false), metric, imperial).auxiliaryEquipment;

      expect(item.nameplateData.ratedMotorPower).toBeCloseTo(200, 2);
      expect(item.userSelectedHP).toBeTrue();
    });

    it('leaves an item already in the new unit system\'s unit unchanged', () => {
      const phast = withEquipment(150, false);

      expect(convertProcessHeatingUnits(phast, imperial, metric).auxiliaryEquipment[0]).toBe(phast.auxiliaryEquipment[0]);
    });

    it('converts a modification\'s own equipment list', () => {
      const modification: ProcessHeatingModification = { id: 'mod-1', scenarioOverrides: withEquipment(200, true) };

      const converted = convertProcessHeatingUnits({ modifications: [modification] }, imperial, metric);
      const [item] = (converted.modifications[0] as ProcessHeatingModification).scenarioOverrides.auxiliaryEquipment;

      expect(item.nameplateData.ratedMotorPower).toBeCloseTo(149.14, 2);
    });
  });

  it('converts every modification scenarioOverrides and skips modifications without any', () => {
    const baseline = buildPhast();
    const withOverrides: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] }, operatingCosts: { coalCarbonCost: 1 } },
    };
    const withoutOverrides: ProcessHeatingModification = { id: 'mod-2' };

    const converted = convertProcessHeatingUnits({ ...baseline, modifications: [withOverrides, withoutOverrides] }, imperial, metric);
    const [first, second] = converted.modifications as ProcessHeatingModification[];

    expect(first.scenarioOverrides.losses.wallLosses[0].ambientTemperature).toBe(100);
    expect(first.scenarioOverrides.operatingCosts.coalCarbonCost).toBeCloseTo(2.2046, 3);
    expect(second).toBe(withoutOverrides);
  });

  it('converts a migrated legacy modification phast alongside its scenarioOverrides and round-trips it', () => {
    const legacy: LegacyModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } },
      phast: buildPhast(),
    };

    const converted = convertProcessHeatingUnits({ ...buildPhast(), modifications: [legacy] }, imperial, metric);
    const [modification] = converted.modifications as LegacyModification[];
    const roundTrip = convertProcessHeatingUnits(converted, metric, imperial).modifications[0] as LegacyModification;

    expect(modification.scenarioOverrides.losses.wallLosses[0].ambientTemperature).toBe(100);
    expect(modification.phast.losses.wallLosses[0].ambientTemperature).toBe(100);
    expect(modification.phast.operatingCosts.coalCarbonCost).toBeCloseTo(2.2046, 3);
    expect(roundTrip.phast.losses.wallLosses[0].ambientTemperature).toBeCloseTo(212, 3);
    expect(roundTrip.phast.operatingCosts.coalCarbonCost).toBeCloseTo(1, 3);
  });

  it('round-trips Imperial to Metric and back without drift', () => {
    const original = buildPhast();

    const roundTrip = convertProcessHeatingUnits(convertProcessHeatingUnits(original, imperial, metric), metric, imperial);

    expect(roundTrip.losses.chargeMaterials[0].solidChargeMaterial.specificHeatSolid).toBeCloseTo(0.3, 12);
    expect(roundTrip.losses.fixtureLosses[0].meltingPoint).toBeCloseTo(1800, 9);
    expect(roundTrip.losses.wallLosses[0].surfaceArea).toBeCloseTo(100, 3);
    expect(roundTrip.losses.wallLosses[0].ambientTemperature).toBeCloseTo(212, 3);
    expect(roundTrip.operatingCosts.coalCarbonCost).toBeCloseTo(1, 3);
    expect(roundTrip.lossDataUnits).toBe('Imperial');
  });
});

describe('convertProcessHeatingEnergyUnit', () => {
  const mmbtu = { unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings;
  const gigajoule = { unitsOfMeasure: 'Metric', energyResultUnit: 'GJ' } as Settings;
  const kilowattHour = { unitsOfMeasure: 'Imperial', energyResultUnit: 'kWh' } as Settings;

  function buildPhast(): PHAST {
    return {
      losses: {
        otherLosses: [{ id: 'other-1', heatLoss: 10 }],
        wallLosses: [{ id: 'wall-1', ambientTemperature: 70 }],
      },
      operatingCosts: { fuelCost: 5, steamCost: 4, coalCarbonCost: 1, electricityCost: 0.08 },
    };
  }

  it('returns the same reference when energyResultUnit is unchanged', () => {
    const phast = buildPhast();

    expect(convertProcessHeatingEnergyUnit(phast, mmbtu, mmbtu)).toBe(phast);
    expect(convertProcessHeatingEnergyUnit(phast, kilowattHour, { ...kilowattHour, unitsOfMeasure: 'Metric' })).toBe(phast);
  });

  it('converts Other heatLoss by the energy ratio', () => {
    const converted = convertProcessHeatingEnergyUnit(buildPhast(), mmbtu, gigajoule);

    expect(converted.losses.otherLosses[0].heatLoss).toBeCloseTo(10.5506, 10);
    expect(converted.losses.wallLosses[0].ambientTemperature).toBe(70);
  });

  it('leaves operating costs unchanged because they follow the unit system', () => {
    const phast = buildPhast();

    expect(convertProcessHeatingEnergyUnit(phast, mmbtu, kilowattHour).operatingCosts).toEqual(phast.operatingCosts);
  });

  it('keeps small Other heatLoss values through a round trip to a larger unit', () => {
    const phast: PHAST = { losses: { otherLosses: [{ id: 'other-1', heatLoss: 10 }] } };
    const btu = { unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings;

    const larger = convertProcessHeatingEnergyUnit(phast, btu, mmbtu);
    const roundTrip = convertProcessHeatingEnergyUnit(larger, mmbtu, btu);

    expect(larger.losses.otherLosses[0].heatLoss).toBeCloseTo(0.00001, 12);
    expect(roundTrip.losses.otherLosses[0].heatLoss).toBeCloseTo(10, 8);
  });

  it('converts modification scenarioOverrides', () => {
    const modification: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { otherLosses: [{ id: 'other-1', heatLoss: 10 }] }, operatingCosts: { fuelCost: 5 } },
    };

    const converted = convertProcessHeatingEnergyUnit({ ...buildPhast(), modifications: [modification] }, mmbtu, gigajoule);
    const [convertedModification] = converted.modifications as ProcessHeatingModification[];

    expect(convertedModification.scenarioOverrides.losses.otherLosses[0].heatLoss).toBeCloseTo(10.5506, 10);
    expect(convertedModification.scenarioOverrides.operatingCosts.fuelCost).toBe(5);
  });

  it('leaves empty Other heatLoss empty instead of converting it to 0', () => {
    const phast: PHAST = {
      losses: { otherLosses: [{ id: 'other-1', heatLoss: null }, { id: 'other-2', heatLoss: undefined }, { id: 'other-3', heatLoss: 0 }] },
    };

    const converted = convertProcessHeatingEnergyUnit(phast, mmbtu, gigajoule);

    expect(converted.losses.otherLosses.map(loss => loss.heatLoss)).toEqual([null, undefined, 0]);
  });

  it('does not mutate its input and tolerates missing branches', () => {
    const phast = buildPhast();
    const snapshot = cloneDeep(phast);

    convertProcessHeatingEnergyUnit(phast, mmbtu, gigajoule);

    expect(phast).toEqual(snapshot);
    expect(() => convertProcessHeatingEnergyUnit({}, mmbtu, gigajoule)).not.toThrow();
  });
});
