import { TestBed } from '@angular/core/testing';
import { UntypedFormBuilder } from '@angular/forms';
import { FanSystemChecklistInput } from '../../../shared/models/fans';
import { FanSystemChecklistFormService } from './fan-system-checklist-form.service';
import { FanSystemChecklistService } from './fan-system-checklist.service';

describe('FanSystemChecklistService', () => {
  let service: FanSystemChecklistService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FanSystemChecklistService, FanSystemChecklistFormService, UntypedFormBuilder],
    });
    service = TestBed.inject(FanSystemChecklistService);
  });

  function makeInput(operatingHours: number): FanSystemChecklistInput {
    const input = service.initEmptyObject(1);
    input.operatingHours = operatingHours;
    return input;
  }

  function calculateOperatingHoursScore(operatingHours: number): number {
    service.fanSystemChecklistInputs.next([makeInput(operatingHours)]);
    service.calculate();
    return service.fanSystemChecklistOutput.getValue().equipmentResults[0].operatingHoursScore;
  }

  describe('operating hours score', () => {
    it('applies the -1 penalty under 4000 hours', () => {
      expect(calculateOperatingHoursScore(3999)).toBe(-1);
    });

    it('scores 0 between 4000 and 6000 hours', () => {
      expect(calculateOperatingHoursScore(4000)).toBe(0);
      expect(calculateOperatingHoursScore(6000)).toBe(0);
    });

    it('scores 1 over 6000 hours', () => {
      expect(calculateOperatingHoursScore(6001)).toBe(1);
    });
  });

  describe('checkValidInputData', () => {
    it('returns true when every input is valid', () => {
      expect(service.checkValidInputData([makeInput(8760), makeInput(100)])).toBeTrue();
    });

    it('returns false when any input is invalid', () => {
      expect(service.checkValidInputData([makeInput(8760), makeInput(9000)])).toBeFalse();
    });

    it('returns false for no inputs', () => {
      expect(service.checkValidInputData([])).toBeFalse();
    });

    it('produces no results when an input is invalid', () => {
      service.fanSystemChecklistInputs.next([makeInput(8760), makeInput(-1)]);
      service.calculate();
      expect(service.fanSystemChecklistOutput.getValue().equipmentResults).toEqual([]);
    });
  });
});
