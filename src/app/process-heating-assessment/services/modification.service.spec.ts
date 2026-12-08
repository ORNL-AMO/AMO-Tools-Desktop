import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PHAST } from '../models/phast';
import { Settings } from '../../shared/models/settings';
import { ScenarioOverrides, ProcessHeatingModification } from '../models/modification';
import { ModificationService } from './modification.service';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingUiService } from './process-heating-ui.service';
import { ExpertViewTabStateService } from './expert-view-tab-state.service';
import { AssessmentView } from '../models/views';
import { FakeExpertViewTabStateService, FakeProcessHeatingUiService } from '../explore-opportunities/opportunity-test-fakes';

class FakeProcessHeatingAssessmentService {
  readonly processHeatingSignal: WritableSignal<PHAST> = signal<PHAST>({ name: 'Baseline', modifications: [] });
  readonly settingsSignal: WritableSignal<Settings> = signal<Settings>({ energySourceType: 'Fuel', furnaceType: null } as Settings);

  updateProcessHeatingProperty<K extends keyof PHAST>(key: K, value: PHAST[K]): void {
    this.processHeatingSignal.set({ ...this.processHeatingSignal(), [key]: value });
  }

  updateModificationProperty<K extends keyof ScenarioOverrides>(modificationId: string, key: K, value: ScenarioOverrides[K]): void {
    const current = this.processHeatingSignal();
    const modifications = (current.modifications ?? []) as ProcessHeatingModification[];
    const index = modifications.findIndex(modification => modification.id === modificationId);
    if (index === -1) return;
    const updated = [...modifications];
    updated[index] = { ...updated[index], scenarioOverrides: { ...updated[index].scenarioOverrides, [key]: value } };
    this.processHeatingSignal.set({ ...current, modifications: updated });
  }
}

describe('ModificationService', () => {
  let service: ModificationService;
  let uiService: FakeProcessHeatingUiService;
  let tabStateService: FakeExpertViewTabStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ModificationService,
        { provide: ProcessHeatingAssessmentService, useClass: FakeProcessHeatingAssessmentService },
        { provide: ProcessHeatingUiService, useClass: FakeProcessHeatingUiService },
        { provide: ExpertViewTabStateService, useClass: FakeExpertViewTabStateService },
      ],
    });
    service = TestBed.inject(ModificationService);
    uiService = TestBed.inject(ProcessHeatingUiService) as unknown as FakeProcessHeatingUiService;
    tabStateService = TestBed.inject(ExpertViewTabStateService) as unknown as FakeExpertViewTabStateService;
  });

  it('starts with no modifications and no selection', () => {
    expect(service.modifications()).toEqual([]);
    expect(service.selectedModificationId()).toBeUndefined();
    expect(service.selectedModification()).toBeUndefined();
  });

  it('adds a modification with empty legacy note defaults', () => {
    service.addModification();
    expect(service.selectedModification()?.notes?.chargeNotes).toBe('');
    expect(service.selectedModification()?.notes?.operationsNotes).toBe('');
    expect(service.selectedModification()?.notes?.energyInputNotes).toBe('');
  });

  it('sets one note on one modification without touching its other notes or other modifications', () => {
    const firstId = service.addModification();
    const secondId = service.addModification();

    service.setModificationNote(firstId, 'wallNotes', 'check insulation');
    service.setModificationNote(firstId, 'chargeNotes', 'new charge');

    const [first, second] = service.modifications();
    expect(first.id).toBe(firstId);
    expect(first.notes?.wallNotes).toBe('check insulation');
    expect(first.notes?.chargeNotes).toBe('new charge');
    expect(second.id).toBe(secondId);
    expect(second.notes?.wallNotes).toBe('');
  });

  it('adds a modification with an incrementing default name, auto-selecting it', () => {
    const firstId = service.addModification();
    expect(service.selectedModificationId()).toBe(firstId);
    expect(service.selectedModification()?.scenarioOverrides?.name).toBe('Scenario 1');

    const secondId = service.addModification();
    expect(service.modifications().length).toBe(2);
    expect(service.modifications().find((modification: ProcessHeatingModification) => modification.id === secondId)?.scenarioOverrides?.name).toBe('Scenario 2');
  });

  it('freezes a fresh modification\'s calc fields to baseline at creation, unaffected by later baseline edits', () => {
    const assessmentService = TestBed.inject(ProcessHeatingAssessmentService) as unknown as FakeProcessHeatingAssessmentService;
    assessmentService.processHeatingSignal.set({
      name: 'Baseline',
      modifications: [],
      systemEfficiency: 80,
      losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] },
      auxiliaryEquipment: [{ id: 'aux-1', operatingHours: 8760 } as never],
    });

    const id = service.addModification();
    const frozenOverrides = service.selectedModification()?.scenarioOverrides;

    assessmentService.processHeatingSignal.set({
      ...assessmentService.processHeatingSignal(),
      systemEfficiency: 95,
      losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 999 } as never] },
      auxiliaryEquipment: [{ id: 'aux-1', operatingHours: 4000 } as never],
    });

    const modification = service.modifications().find((m: ProcessHeatingModification) => m.id === id);
    expect(modification?.scenarioOverrides?.systemEfficiency).toBe(80);
    expect(modification?.scenarioOverrides?.auxiliaryEquipment?.[0].operatingHours).toBe(8760);
    expect(modification?.scenarioOverrides?.losses?.wallLosses).toEqual(frozenOverrides?.losses?.wallLosses);
    expect(modification?.scenarioOverrides?.losses?.wallLosses?.[0].surfaceArea).toBe(100);
  });

  it('falls back to selecting the first modification when nothing is explicitly selected', () => {
    const firstId = service.addModification('First');
    service.addModification('Second');
    uiService.activeModificationIdSignal.set(undefined);

    expect(service.selectedModificationId()).toBe(firstId);
  });

  it('copies a modification with a new id, a "copy" suffixed name, and its existing data, then selects the copy', () => {
    const originalId = service.addModification('Original');

    const copyId = service.copyModification(originalId);

    expect(copyId).toBeDefined();
    expect(copyId).not.toBe(originalId);
    expect(service.selectedModificationId()).toBe(copyId);
    const copy = service.modifications().find((modification: ProcessHeatingModification) => modification.id === copyId);
    expect(copy?.scenarioOverrides?.name).toBe('Original copy');
    // original is untouched
    expect(service.modifications().find((modification: ProcessHeatingModification) => modification.id === originalId)?.scenarioOverrides?.name).toBe('Original');
  });

  it('returns undefined and makes no change when copying a modification that does not exist', () => {
    expect(service.copyModification('missing-id')).toBeUndefined();
    expect(service.modifications()).toEqual([]);
  });

  it('renames a modification by writing its scenarioOverrides.name', () => {
    const id = service.addModification('Original Name');
    service.renameModification(id, 'Renamed');
    expect(service.modifications().find((modification: ProcessHeatingModification) => modification.id === id)?.scenarioOverrides?.name).toBe('Renamed');
  });

  it('deletes a modification', () => {
    const id = service.addModification();
    service.deleteModification(id);
    expect(service.modifications()).toEqual([]);
  });

  it("drops the deleted modification's tabs to visit", () => {
    const clear = spyOn(tabStateService, 'clearTabsToVisit');
    const id = service.addModification();

    service.deleteModification(id);

    expect(clear).toHaveBeenCalledWith(id);
  });

  it('counts the shown Expert View tab as visited when switching modification there', () => {
    const markShown = spyOn(tabStateService, 'markShownTabVisited');
    const firstId = service.addModification('First');
    const secondId = service.addModification('Second');

    service.selectModification(firstId);
    expect(markShown).not.toHaveBeenCalled();

    uiService.childView.set(AssessmentView.EXPERT_VIEW);
    service.selectModification(secondId);
    expect(markShown).toHaveBeenCalledTimes(1);
  });

  it('ignores reselecting the shown modification in Expert View', () => {
    const markShown = spyOn(tabStateService, 'markShownTabVisited');
    const id = service.addModification();
    uiService.childView.set(AssessmentView.EXPERT_VIEW);

    service.selectModification(id);

    expect(markShown).not.toHaveBeenCalled();
  });

  it('selects the next remaining modification when the deleted one was selected', () => {
    const firstId = service.addModification('First');
    const secondId = service.addModification('Second');
    service.selectModification(firstId);

    service.deleteModification(firstId);

    expect(service.selectedModificationId()).toBe(secondId);
  });

  it('leaves selection untouched when deleting a modification that is not the selected one', () => {
    const firstId = service.addModification('First');
    const secondId = service.addModification('Second');
    service.selectModification(firstId);

    service.deleteModification(secondId);

    expect(service.selectedModificationId()).toBe(firstId);
  });

  describe('setEnergySource', () => {
    it('stores the energy source on that modification only', () => {
      const firstId = service.addModification();
      const secondId = service.addModification();

      service.setEnergySource(firstId, { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' });

      expect(service.modifications().find(mod => mod.id === firstId)?.energySource)
        .toEqual({ energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' });
      expect(service.modifications().find(mod => mod.id === secondId)?.energySource).toBeUndefined();
    });

    it("clears the energy source when it matches the baseline's", () => {
      const id = service.addModification();
      service.setEnergySource(id, { energySourceType: 'Steam', furnaceType: null });

      service.setEnergySource(id, { energySourceType: 'Fuel', furnaceType: null });

      expect(service.selectedModification()?.energySource).toBeUndefined();
    });

    it('ignores a leftover custom furnace name when the furnace type is not Custom Electrotechnology', () => {
      const id = service.addModification();
      service.setEnergySource(id, { energySourceType: 'Steam', furnaceType: null });

      service.setEnergySource(id, { energySourceType: 'Fuel', furnaceType: null, customFurnaceName: 'Kiln' });

      expect(service.selectedModification()?.energySource).toBeUndefined();
    });

    it('keeps a Custom Electrotechnology energy source whose name differs from the baseline', () => {
      const assessmentService = TestBed.inject(ProcessHeatingAssessmentService) as unknown as FakeProcessHeatingAssessmentService;
      const custom = { energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' };
      assessmentService.settingsSignal.set({ ...custom, customFurnaceName: 'Kiln' } as Settings);
      const id = service.addModification();

      service.setEnergySource(id, { ...custom, customFurnaceName: 'Oven' });

      expect(service.selectedModification()?.energySource).toEqual({ ...custom, customFurnaceName: 'Oven' });
    });

    it('clears the energy source when given undefined', () => {
      const id = service.addModification();
      service.setEnergySource(id, { energySourceType: 'Steam', furnaceType: null });

      service.setEnergySource(id, undefined);

      expect(service.selectedModification()?.energySource).toBeUndefined();
    });
  });
});
