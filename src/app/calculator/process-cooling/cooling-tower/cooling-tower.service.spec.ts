import { TestBed } from '@angular/core/testing';
import { UntypedFormBuilder } from '@angular/forms';
import { CoolingTowerData } from '../../../shared/models/chillers';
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
  });
});
