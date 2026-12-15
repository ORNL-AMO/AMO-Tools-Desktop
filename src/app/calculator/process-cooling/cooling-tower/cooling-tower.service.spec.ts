import { TestBed } from '@angular/core/testing';
import { UntypedFormBuilder } from '@angular/forms';
import { CoolingTowerData } from '../../../shared/models/chillers';
import { Settings } from '../../../shared/models/settings';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { ChillerService } from '../chiller.service';
import { CoolingTowerService } from './cooling-tower.service';

describe('CoolingTowerService', () => {
  let service: CoolingTowerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CoolingTowerService,
        UntypedFormBuilder,
        { provide: ConvertUnitsService, useValue: {} },
        { provide: ChillerService, useValue: {} },
      ],
    });
    service = TestBed.inject(CoolingTowerService);
  });

  function makeCase(temperatureDifference: number): CoolingTowerData {
    const data = service.initObject(0, undefined, undefined, false);
    data.userDefinedCoolingLoad = false;
    data.temperatureDifference = temperatureDifference;
    return data;
  }

  describe('checkValidInputData', () => {
    it('returns true when every case is valid', () => {
      expect(service.checkValidInputData([makeCase(10), makeCase(5)])).toBeTrue();
    });

    it('returns false when any case is invalid', () => {
      expect(service.checkValidInputData([makeCase(10), makeCase(0)])).toBeFalse();
    });

    it('returns false when only the first case is invalid', () => {
      expect(service.checkValidInputData([makeCase(0), makeCase(10)])).toBeFalse();
    });

    it('ignores temperature difference when cooling load is user defined', () => {
      const data = service.initObject(0, undefined, undefined, false);
      expect(data.userDefinedCoolingLoad).toBeTrue();
      expect(data.temperatureDifference).toBe(0);
      expect(service.checkValidInputData([data])).toBeTrue();
    });

    it('accepts the generated example data', () => {
      service.generateExampleData({ unitsOfMeasure: 'Imperial' } as Settings);
      expect(service.checkValidInputData(service.baselineData.getValue())).toBeTrue();
      expect(service.checkValidInputData(service.modificationData.getValue())).toBeTrue();
    });
  });

  describe('updateDataArray', () => {
    it('stores cooling load mode and temperature difference on baseline data', () => {
      service.initDefaultEmptyInputs(0, undefined, undefined, false);
      const updated = makeCase(0);
      service.updateDataArray(updated, 0, true);
      const baseline = service.baselineData.getValue()[0];
      expect(baseline.userDefinedCoolingLoad).toBeFalse();
      expect(service.checkValidInputData([baseline])).toBeFalse();
    });
  });
});
