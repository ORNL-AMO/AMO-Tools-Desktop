import { TestBed } from '@angular/core/testing';
import { ConvertInputDataService } from './convert-input-data.service';
import { ConvertUnitsService } from '../shared/convert-units/convert-units.service';
import { Settings } from '../shared/models/settings';
import { EnergyUseItem } from '../shared/models/treasure-hunt';
import { AirLeakTreasureHuntService } from './treasure-hunt-calculator-services/air-leak-treasure-hunt.service';
import { TankInsulationTreasureHuntService } from './treasure-hunt-calculator-services/tank-insulation-treasure-hunt.service';
import { ReplaceExistingTreasureHuntService } from './treasure-hunt-calculator-services/replace-existing-treasure-hunt.service';
import { MotorDriveTreasureHuntService } from './treasure-hunt-calculator-services/motor-drive-treasure-hunt.service';
import { NaturalGasReductionTreasureHuntService } from './treasure-hunt-calculator-services/natural-gas-reduction-treasure-hunt.service';
import { ElectricityReductionTreasureHuntService } from './treasure-hunt-calculator-services/electricity-reduction-treasure-hunt.service';
import { CaReductionTreasureHuntService } from './treasure-hunt-calculator-services/ca-reduction-treasure-hunt.service';
import { CaPressureReductionTreasureHuntService } from './treasure-hunt-calculator-services/ca-pressure-reduction-treasure-hunt.service';
import { WaterReductionTreasureHuntService } from './treasure-hunt-calculator-services/water-reduction-treasure-hunt.service';
import { SteamReductionTreasureHuntService } from './treasure-hunt-calculator-services/steam-reduction-treasure-hunt.service';
import { WasteHeatTreasureHuntService } from './treasure-hunt-calculator-services/waste-heat-treasure-hunt.service';
import { AirHeatingTreasureHuntService } from './treasure-hunt-calculator-services/air-heating-treasure-hunt.service';
import { WallTreasureHuntService } from './treasure-hunt-calculator-services/wall-treasure-hunt.service';
import { OpeningTreasureHuntService } from './treasure-hunt-calculator-services/opening-treasure-hunt.service';
import { FlueGasTreasureHuntService } from './treasure-hunt-calculator-services/flue-gas-treasure-hunt.service';
import { LeakageTreasureHuntService } from './treasure-hunt-calculator-services/leakage-treasure-hunt.service';
import { HeatCascadingTreasureHuntService } from './treasure-hunt-calculator-services/heat-cascading-treasure-hunt.service';
import { WaterHeatingTreasureHuntService } from './treasure-hunt-calculator-services/water-heating-treasure-hunt.service';
import { CoolingTowerMakeupTreasureHuntService } from './treasure-hunt-calculator-services/cooling-tower-makeup-treasure-hunt.service';
import { ChillerStagingTreasureHuntService } from './treasure-hunt-calculator-services/chiller-staging-treasure-hunt.service';
import { ChillerPerformanceTreasureHuntService } from './treasure-hunt-calculator-services/chiller-performance-treasure-hunt.service';
import { CoolingTowerFanTreasureHuntService } from './treasure-hunt-calculator-services/cooling-tower-fan-treasure-hunt.service';
import { CoolingTowerBasinTreasureHuntService } from './treasure-hunt-calculator-services/cooling-tower-basin-treasure-hunt.service';
import { BoilerBlowdownRateTreasureHuntService } from './treasure-hunt-calculator-services/boiler-blowdown-rate-treasure-hunt.service';
import { SteamLeakTreasureHuntService } from './treasure-hunt-calculator-services/steam-leak-treasure-hunt.service';
import { FanAffinityLawTreasureHuntService } from './treasure-hunt-calculator-services/fan-affinity-law-treasure-hunt.service';

// convertEnergyUseItem only uses ConvertUnitsService; the per-opportunity services are stubbed
const UNUSED_DEPENDENCIES = [
  AirLeakTreasureHuntService, TankInsulationTreasureHuntService, ReplaceExistingTreasureHuntService, MotorDriveTreasureHuntService,
  NaturalGasReductionTreasureHuntService, ElectricityReductionTreasureHuntService, CaReductionTreasureHuntService,
  CaPressureReductionTreasureHuntService, WaterReductionTreasureHuntService, SteamReductionTreasureHuntService,
  WasteHeatTreasureHuntService, AirHeatingTreasureHuntService, WallTreasureHuntService, OpeningTreasureHuntService,
  FlueGasTreasureHuntService, LeakageTreasureHuntService, HeatCascadingTreasureHuntService, WaterHeatingTreasureHuntService,
  CoolingTowerMakeupTreasureHuntService, ChillerStagingTreasureHuntService, ChillerPerformanceTreasureHuntService,
  CoolingTowerFanTreasureHuntService, CoolingTowerBasinTreasureHuntService, BoilerBlowdownRateTreasureHuntService,
  SteamLeakTreasureHuntService, FanAffinityLawTreasureHuntService,
];

describe('ConvertInputDataService', () => {
  let service: ConvertInputDataService;
  const imperial = { unitsOfMeasure: 'Imperial' } as Settings;
  const metric = { unitsOfMeasure: 'Metric' } as Settings;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ConvertInputDataService,
        ConvertUnitsService,
        ...UNUSED_DEPENDENCIES.map(dependency => ({ provide: dependency, useValue: {} })),
      ],
    });
    service = TestBed.inject(ConvertInputDataService);
  });

  describe('convertEnergyUseItem', () => {
    it('converts Water items from kgal (Imperial) to L (Metric)', () => {
      const item: EnergyUseItem = { type: 'Water', amount: 1600 };
      expect(service.convertEnergyUseItem(item, imperial, metric).amount).toBeCloseTo(6056659, 0);
    });

    it('converts Waste Water items from L (Metric) back to kgal (Imperial)', () => {
      const item: EnergyUseItem = { type: 'WWT', amount: 6056659 };
      expect(service.convertEnergyUseItem(item, metric, imperial).amount).toBeCloseTo(1600, 3);
    });
  });
});
