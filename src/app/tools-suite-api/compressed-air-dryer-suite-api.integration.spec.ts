import createModule from 'measur-tools-suite';
import { UntypedFormBuilder } from '@angular/forms';
import { CompressedAirDryersSuiteApiService } from './compressed-air-dryer-suite-api.service';
import { SuiteApiHelperService } from './suite-api-helper.service';
import { ToolsSuiteApiService } from './tools-suite-api.service';
import { CompressedAirDryerService } from '../calculator/compressed-air/compressed-air-dryer/compressed-air-dryer.service';
import { ConvertCompressedAirDryerService } from '../calculator/compressed-air/compressed-air-dryer/convert-compressed-air-dryer.service';
import { ConvertUnitsService } from '../shared/convert-units/convert-units.service';
import { DryerOperatingCostInput, DryerType, PurgeInputMode } from '../shared/models/standalone';
import { Settings } from '../shared/models/settings';

describe('Compressed air dryer published Suite beta integration', () => {
  const imperial = { unitsOfMeasure: 'Imperial' } as Settings;
  let service: CompressedAirDryerService;
  let converter: ConvertCompressedAirDryerService;

  beforeAll(async () => {
    const tools = {
      ToolsSuiteModule: await createModule({ locateFile: () => '/base/node_modules/measur-tools-suite/bin/client.wasm' }),
    } as ToolsSuiteApiService;
    const adapter = new CompressedAirDryersSuiteApiService(tools, new SuiteApiHelperService(tools));
    converter = new ConvertCompressedAirDryerService(new ConvertUnitsService());
    service = new CompressedAirDryerService(new UntypedFormBuilder(), adapter, converter);
  });

  const cases = [
    { type: DryerType.Heatless, total: 60020.8602 },
    { type: DryerType.HeatedExternally, total: 38227.1610 },
    { type: DryerType.BlowerPurgeWithSweep, total: 51488.3255 },
    { type: DryerType.BlowerPurgeWithoutSweep, total: 47203.6804 },
    { type: DryerType.HeatOfCompressionHC, total: 3336.4933 },
    { type: DryerType.HeatOfCompressionSP, total: 69.888 },
    { type: DryerType.Refrigerated, total: 8639.0886 },
  ];
  for (const fixture of cases) {
    it(`preserves the workbook total and returns utility consumption for ${DryerType[fixture.type]}`, () => {
      const input = {
        ...service.initObject(imperial),
        dryerType: fixture.type,
        ...service.getTypeDefaults(fixture.type),
        flowRate: 1752, pressure: 50, temperature: 100, annualOperatingHours: 8736,
        costOfElectricity: 0.08, costOfCompressedAir: 0.2, costOfCoolingWater: 0.25,
      };
      const result = service.calculate(input, imperial);
      expect(Math.abs(result.totalCostPerYear - fixture.total)).toBeLessThan(0.02);
      expect(result.electricityCostPerYear + result.coolingWaterCostPerYear + result.purgeAirCostPerYear)
        .toBeCloseTo(result.totalCostPerYear, 8);
      expect(result.electricityConsumptionPerYear).toBeGreaterThan(0);
      expect(result.coolingWaterConsumptionPerYear > 0).toBe(fixture.type === DryerType.Refrigerated);
      expect(result.purgeAirConsumptionPerYear > 0).toBe(service.getTypeConfig(fixture.type).purgeRate !== null);
    });
  }

  it('returns physical consumption at zero prices and converts each annual volume exactly once', () => {
    const input: DryerOperatingCostInput = {
      ...service.initObject(imperial),
      dryerType: DryerType.Refrigerated, ...service.getTypeDefaults(DryerType.Refrigerated),
      flowRate: 1000, pressure: 100, temperature: 75, annualOperatingHours: 1000,
      motorPower: 10, costOfElectricity: 0, costOfCompressedAir: 0, costOfCoolingWater: 0,
    };
    const result = service.calculate(input, imperial);
    expect(result.totalCostPerYear).toBe(0);
    expect(result.electricityConsumptionPerYear).toBeCloseTo(7457, 6);
    expect(result.coolingWaterConsumptionPerYear).toBe(480000);
    const metricInput = converter.convertStoredInput(input, 'Imperial', 'Metric');
    const metricResult = service.calculate(metricInput, { unitsOfMeasure: 'Metric' } as Settings);
    expect(metricResult.totalCostPerYear).toBe(0);
    expect(metricResult.electricityConsumptionPerYear).toBeCloseTo(result.electricityConsumptionPerYear, 1);
    // Existing form conversions round inlet flow to three decimals; allow that input precision.
    expect(Math.abs(metricResult.coolingWaterConsumptionPerYear / 1816997.65632 - 1)).toBeLessThan(0.00001);

    const purgeInput = { ...input, dryerType: DryerType.Heatless, ...service.getTypeDefaults(DryerType.Heatless),
      purgeInputMode: PurgeInputMode.DirectFlow, purgeFlowRate: 100 };
    const purgeResult = service.calculate(purgeInput, imperial);
    expect(purgeResult.purgeAirConsumptionPerYear).toBe(6000); // Suite returns 6,000,000 scf.
  });
});
