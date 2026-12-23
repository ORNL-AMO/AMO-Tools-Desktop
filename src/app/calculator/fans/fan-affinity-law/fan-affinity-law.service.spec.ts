import { TestBed } from '@angular/core/testing';
import { UntypedFormBuilder } from '@angular/forms';
import { FanAffinityLawService } from './fan-affinity-law.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { FanAffinityLawApiService } from '../../../tools-suite-api/fan-affinity-law-api.service';
import { FanAffinityLawsInput } from '../../../shared/models/standalone';

describe('FanAffinityLawService modificationExists', () => {
  let service: FanAffinityLawService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FanAffinityLawService, UntypedFormBuilder, ConvertUnitsService,
        { provide: FanAffinityLawApiService, useValue: {} }]
    });
    service = TestBed.inject(FanAffinityLawService);
  });

  function saveAndReload(inputs: FanAffinityLawsInput, modificationExists: boolean): FanAffinityLawsInput {
    const saved: FanAffinityLawsInput = service.getObjFromForm(service.getFormFromObj(inputs), modificationExists);
    return JSON.parse(JSON.stringify(saved));
  }

  it('keeps a modification left at default values after save and reload', () => {
    const reloaded: FanAffinityLawsInput = saveAndReload(service.initObject(undefined), true);
    expect(reloaded.modificationExists).toBe(true);
    expect(service.hasModification(reloaded)).toBe(true);
  });

  it('keeps no modification after save and reload even when modification values differ', () => {
    const inputs: FanAffinityLawsInput = { ...service.initObject(undefined), motorControlTypeNew: 2 };
    expect(service.hasModification(saveAndReload(inputs, false))).toBe(false);
  });

  it('infers a modification for saves without the flag when a modification field differs from its default', () => {
    const legacy: FanAffinityLawsInput = { ...service.initObject(undefined), desiredFlowPercent: 80 };
    expect(service.hasModification(legacy)).toBe(true);
  });

  it('infers no modification for saves without the flag when modification fields are defaults', () => {
    const legacy: FanAffinityLawsInput = { ...service.initObject(undefined), hoursOperation: 4000, ratedFlow: 5000 };
    expect(service.hasModification(legacy)).toBe(false);
  });
});
