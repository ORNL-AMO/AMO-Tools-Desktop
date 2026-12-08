import { signal } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { Settings } from '../../shared/models/settings';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { PHAST } from '../models/phast';
import { ProcessHeatingModification } from '../models/modification';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingValidityService } from './process-heating-validity.service';

describe('ProcessHeatingAssessmentService', () => {
  let service: ProcessHeatingAssessmentService;
  let settingsDb: jasmine.SpyObj<SettingsDbService>;
  let assessmentDb: jasmine.SpyObj<AssessmentDbService>;
  const settingsValid = signal(true);
  const baselineValid = signal(true);

  beforeEach(() => {
    settingsValid.set(true);
    baselineValid.set(true);
    settingsDb = jasmine.createSpyObj<SettingsDbService>('SettingsDbService', [
      'updateWithObservable', 'getAllSettings', 'setAll', 'getByAssessmentId', 'addWithObservable',
    ]);
    settingsDb.updateWithObservable.and.returnValue(of(undefined));
    settingsDb.getAllSettings.and.returnValue(of([]));
    assessmentDb = jasmine.createSpyObj<AssessmentDbService>('AssessmentDbService', ['updateWithObservable', 'getAllAssessments', 'setAll']);
    assessmentDb.updateWithObservable.and.returnValue(of(undefined));
    assessmentDb.getAllAssessments.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingAssessmentService,
        { provide: AssessmentDbService, useValue: assessmentDb },
        { provide: SettingsDbService, useValue: settingsDb },
        {
          provide: ProcessHeatingValidityService,
          useValue: { isAssessmentSettingsValid: settingsValid, scenarioValidity: () => ({ isValid: baselineValid() }) },
        },
      ],
    });
    service = TestBed.inject(ProcessHeatingAssessmentService);
  });

  describe('setupDone on save', () => {
    function savedSetupDone(): boolean {
      return (assessmentDb.updateWithObservable.calls.mostRecent().args[0].phast as unknown as PHAST).setupDone;
    }

    // Built inside each fakeAsync test, so the auto-save debounce runs on the fake clock.
    function loadAssessment(): void {
      service = TestBed.runInInjectionContext(() => new ProcessHeatingAssessmentService());
      service.setAssessment({ id: 7, phast: {} } as Assessment);
      service.setSettings({ unitsOfMeasure: 'Imperial' } as Settings);
    }

    it('marks the assessment set up when the settings and baseline are valid', fakeAsync(() => {
      loadAssessment();
      service.setProcessHeating({ name: 'Baseline' });
      tick(300);

      expect(savedSetupDone()).toBeTrue();
    }));

    it('marks the assessment not set up when the baseline is invalid', fakeAsync(() => {
      loadAssessment();
      baselineValid.set(false);
      service.setProcessHeating({ name: 'Baseline' });
      tick(300);

      expect(savedSetupDone()).toBeFalse();
    }));

    it('marks the assessment not set up when the settings are invalid', fakeAsync(() => {
      loadAssessment();
      settingsValid.set(false);
      service.setProcessHeating({ name: 'Baseline' });
      tick(300);

      expect(savedSetupDone()).toBeFalse();
    }));

    it('re-saves the mark when only the settings change', fakeAsync(() => {
      loadAssessment();
      tick(300);
      assessmentDb.updateWithObservable.calls.reset();

      settingsValid.set(false);
      service.setSettings({ unitsOfMeasure: 'Imperial', currency: '\u20AC' } as Settings);
      tick(300);

      expect(assessmentDb.updateWithObservable).toHaveBeenCalledTimes(1);
      expect(savedSetupDone()).toBeFalse();
    }));
  });

  describe('lossSignal / updateLossesProperty', () => {
    const baseline: PHAST = {
      name: 'Baseline',
      losses: {
        wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never],
        chargeMaterials: [{ id: 'material-1', name: 'Steel' } as never],
      },
    };

    it('keeps the same array reference for an untouched loss type when a different loss type is edited', () => {
      service.setProcessHeating(baseline);
      const chargeMaterialsBefore = service.lossSignal('baseline', 'chargeMaterials');

      service.updateLossesProperty('baseline', 'wallLosses', [{ id: 'wall-1', surfaceArea: 999 } as never]);

      expect(service.lossSignal('baseline', 'chargeMaterials')).toBe(chargeMaterialsBefore);
    });

    it('returns the updated array reference for the loss type that was actually edited', () => {
      service.setProcessHeating(baseline);
      const updatedWallLosses = [{ id: 'wall-1', surfaceArea: 999 } as never];

      service.updateLossesProperty('baseline', 'wallLosses', updatedWallLosses);

      expect(service.lossSignal('baseline', 'wallLosses')).toBe(updatedWallLosses);
    });

    it('layers a modification-scenario write onto its existing scenarioOverrides.losses instead of replacing it', () => {
      service.setProcessHeating({
        ...baseline,
        modifications: [{ id: 'mod-1', scenarioOverrides: { losses: { chargeMaterials: [{ id: 'material-1', name: 'Preheated' } as never] } } } as never],
      });
      const updatedWallLosses = [{ id: 'wall-1', surfaceArea: 50 } as never];

      service.updateLossesProperty('mod-1', 'wallLosses', updatedWallLosses);

      expect(service.lossSignal('mod-1', 'wallLosses')).toBe(updatedWallLosses);
      expect(service.lossSignal('mod-1', 'chargeMaterials')?.[0].name).toBe('Preheated');
    });

    it('adds an entry added in a modification to the baseline in the same write', () => {
      service.setProcessHeating({
        ...baseline,
        modifications: [{ id: 'mod-1', scenarioOverrides: { losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] } } } as never],
      });
      let emissions = 0;
      const subscription = service.processHeating$.subscribe(() => emissions++);

      service.updateLossesProperty('mod-1', 'wallLosses', [{ id: 'wall-1', surfaceArea: 100 } as never, { id: 'wall-2', surfaceArea: 5 } as never]);
      subscription.unsubscribe();

      expect(service.lossSignal('baseline', 'wallLosses')?.map(loss => loss.id)).toEqual(['wall-1', 'wall-2']);
      expect(emissions).toBe(2);
    });
  });

  describe('scenarioField', () => {
    beforeEach(() => service.setProcessHeating({
      name: 'Baseline',
      systemEfficiency: 80,
      losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] },
      modifications: [{ id: 'mod-1', scenarioOverrides: { name: 'Mod 1', systemEfficiency: 60 } } as never],
    }));

    it('keeps the same value when another field changes', () => {
      const before = service.scenarioField('baseline', 'operatingHours');
      service.updateProcessHeatingProperty('operatingHours', { hoursPerYear: 8000 } as never);
      const operatingHours = service.scenarioField('baseline', 'operatingHours');

      service.updateLossesProperty('baseline', 'wallLosses', [{ id: 'wall-1', surfaceArea: 50 } as never]);

      expect(before).toBeUndefined();
      expect(service.scenarioField('baseline', 'operatingHours')).toBe(operatingHours);
    });

    it("reads the modification's own value", () => {
      expect(service.scenarioField('mod-1', 'systemEfficiency')).toBe(60);
      expect(service.scenarioField('baseline', 'systemEfficiency')).toBe(80);
    });
  });

  describe('scenarioCalculationInput', () => {
    const baseline: PHAST = {
      name: 'Baseline',
      losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] },
      systemEfficiency: 80,
      modifications: [{ id: 'mod-1', scenarioOverrides: { name: 'Mod 1', losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] } } } as never],
    };

    beforeEach(() => service.setProcessHeating(baseline));

    it('keeps the same object when notes, Metered Energy or a modification name change', () => {
      const baselineBefore = service.scenarioCalculationInput('baseline');
      const modificationBefore = service.scenarioCalculationInput('mod-1');

      service.updateProcessHeatingProperty('equipmentNotes', 'Rebuilt in 2024');
      service.updateProcessHeatingProperty('meteredEnergy', { meteredEnergyFuel: true } as never);
      service.updateModificationProperty('mod-1', 'name', 'Renamed');

      expect(service.scenarioCalculationInput('baseline')).toBe(baselineBefore);
      expect(service.scenarioCalculationInput('mod-1')).toBe(modificationBefore);
    });

    it('changes when a loss changes', () => {
      const before = service.scenarioCalculationInput('mod-1');

      service.updateLossesProperty('mod-1', 'wallLosses', [{ id: 'wall-1', surfaceArea: 50 } as never]);

      expect(service.scenarioCalculationInput('mod-1')).not.toBe(before);
      expect(service.scenarioCalculationInput('mod-1').losses.wallLosses[0].surfaceArea).toBe(50);
    });

    it('changes when system efficiency changes', () => {
      const before = service.scenarioCalculationInput('baseline');

      service.updateProcessHeatingProperty('systemEfficiency', 70);

      expect(service.scenarioCalculationInput('baseline')).not.toBe(before);
      expect(service.scenarioCalculationInput('baseline').systemEfficiency).toBe(70);
    });

    it('is undefined for a modification that does not exist', () => {
      expect(service.scenarioCalculationInput('missing')).toBeUndefined();
    });
  });

  describe('scenarioSettings / scenarioConfiguration', () => {
    const fuelSettings = {
      id: 1, unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu', energySourceType: 'Fuel', furnaceType: null, customFurnaceName: 'Old furnace',
    } as Settings;

    function setModifications(...modifications: ProcessHeatingModification[]): void {
      service.setProcessHeating({ name: 'Baseline', losses: {}, modifications });
    }

    beforeEach(() => {
      service.setSettings(fuelSettings);
    });

    it('returns the assessment settings for the baseline', () => {
      setModifications();

      expect(service.scenarioSettings('baseline')).toBe(fuelSettings);
      expect(service.scenarioConfiguration('baseline')).toBe('fuel-fired');
    });

    it('returns the assessment settings for a modification without its own energy source', () => {
      setModifications({ id: 'mod-1' });

      expect(service.scenarioSettings('mod-1')).toBe(fuelSettings);
    });

    it("applies a modification's own energy source and keeps the assessment units", () => {
      setModifications({ id: 'mod-1', energySource: { energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)' } });

      expect(service.scenarioSettings('mod-1')).toEqual({
        ...fuelSettings, energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)', customFurnaceName: undefined,
      });
      expect(service.scenarioConfiguration('mod-1')).toBe('electrotechnology-eaf');
      expect(service.scenarioConfiguration('baseline')).toBe('fuel-fired');
    });

    it('follows a baseline energy source change when the modification has none of its own', () => {
      setModifications({ id: 'mod-1' });

      service.setSettings({ ...fuelSettings, energySourceType: 'Steam' });

      expect(service.scenarioConfiguration('mod-1')).toBe('steam');
    });

    it('keeps the same settings object when unrelated modification data changes', () => {
      setModifications({ id: 'mod-1', energySource: { energySourceType: 'Steam', furnaceType: null } });
      const before = service.scenarioSettings('mod-1');

      service.updateModificationProperty('mod-1', 'name', 'Renamed');

      expect(service.scenarioSettings('mod-1')).toBe(before);
    });
  });

  describe('saveSettings', () => {
    const imperial = { id: 1, unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings;
    const metric = { id: 1, unitsOfMeasure: 'Metric', energyResultUnit: 'GJ' } as Settings;

    function buildPhast(): PHAST {
      const modification: ProcessHeatingModification = {
        id: 'mod-1',
        scenarioOverrides: { losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } },
      };
      return {
        losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }], otherLosses: [{ id: 'other-1', heatLoss: 10 }] },
        operatingCosts: { fuelCost: 5 },
        modifications: [modification],
      };
    }

    beforeEach(() => {
      service.setSettings(imperial);
      service.setProcessHeating(buildPhast());
    });

    it('converts baseline and modification overrides when the unit system changes', async () => {
      await service.saveSettings(metric);

      const phast = service.processHeatingSignal();
      const [modification] = service.getModifications(phast);
      expect(phast.losses.wallLosses[0].ambientTemperature).toBe(100);
      expect(modification.scenarioOverrides.losses.wallLosses[0].ambientTemperature).toBe(100);
      expect(phast.losses.otherLosses[0].heatLoss).toBeCloseTo(10.5506, 10);
      expect(phast.operatingCosts.fuelCost).toBeCloseTo(5 / 1.05506, 10);
    });

    it('converts only energyResultUnit-based values when only the energy unit changes', async () => {
      await service.saveSettings({ ...imperial, energyResultUnit: 'GJ' });

      const phast = service.processHeatingSignal();
      expect(phast.losses.wallLosses[0].ambientTemperature).toBe(212);
      expect(phast.losses.otherLosses[0].heatLoss).toBeCloseTo(10.5506, 10);
      expect(phast.operatingCosts.fuelCost).toBe(5);
    });

    it('leaves stored data untouched when neither unit changed', async () => {
      const before = service.processHeatingSignal();

      await service.saveSettings({ ...imperial, currency: '\u20AC' });

      expect(service.processHeatingSignal()).toBe(before);
    });

    it('converts once when saves overlap', async () => {
      await Promise.all([service.saveSettings(metric), service.saveSettings({ ...metric })]);

      expect(service.processHeatingSignal().losses.wallLosses[0].ambientTemperature).toBe(100);
    });

    it('persists a later save after an earlier save whose assessment write is still pending', async () => {
      const pendingAssessmentWrite = new Subject<Assessment>();
      assessmentDb.updateWithObservable.and.returnValue(pendingAssessmentWrite);
      const withFacility = { ...metric, facilityInfo: { facilityName: 'Plant A' } } as Settings;

      const unitChange = service.saveSettings(metric);
      const metadataSave = service.saveSettings(withFacility);
      await Promise.resolve();
      expect(settingsDb.updateWithObservable).not.toHaveBeenCalled();

      pendingAssessmentWrite.next(undefined);
      pendingAssessmentWrite.complete();
      await Promise.all([unitChange, metadataSave]);

      expect(settingsDb.updateWithObservable.calls.allArgs()).toEqual([[metric], [withFacility]]);
    });

    it('keeps persisting later saves after an earlier save fails', async () => {
      assessmentDb.updateWithObservable.and.returnValue(throwError(() => new Error('write failed')));

      await expectAsync(service.saveSettings(metric)).toBeRejectedWithError('write failed');
      await service.saveSettings({ ...metric, currency: '\u20AC' });

      expect(settingsDb.updateWithObservable).toHaveBeenCalledTimes(1);
    });

    it('applies the new settings and persists them', async () => {
      await service.saveSettings(metric);

      expect(service.settingsSignal()).toBe(metric);
      expect(settingsDb.updateWithObservable).toHaveBeenCalledWith(metric);
      expect(settingsDb.setAll).toHaveBeenCalledWith([]);
    });

    it('writes the converted assessment before the settings', async () => {
      await service.saveSettings(metric);

      const savedPhast = assessmentDb.updateWithObservable.calls.mostRecent().args[0].phast as unknown as PHAST;
      expect(savedPhast.losses.wallLosses[0].ambientTemperature).toBe(100);
      expect(savedPhast.setupDone).toBeTrue();
      expect(assessmentDb.updateWithObservable).toHaveBeenCalledBefore(settingsDb.updateWithObservable);
    });

    it('does not write the assessment immediately when nothing was converted', async () => {
      await service.saveSettings({ ...imperial, currency: '\u20AC' });

      expect(assessmentDb.updateWithObservable).not.toHaveBeenCalled();
    });

    it('reports whether stored values were converted', async () => {
      expect(await service.saveSettings(metric)).toBeTrue();
      expect(await service.saveSettings({ ...metric, currency: '\u20AC' })).toBeFalse();
    });

    it('reports no conversion when only lossDataUnits changes', async () => {
      service.setProcessHeating({});

      expect(await service.saveSettings(metric)).toBeFalse();
      expect(service.processHeatingSignal().lossDataUnits).toBe('Metric');
    });

    describe('without converting data', () => {
      it('reports no conversion', async () => {
        expect(await service.saveSettings(metric, false)).toBeFalse();
      });

      it('keeps stored values and relabels them in the new unit system', async () => {
        await service.saveSettings(metric, false);

        const phast = service.processHeatingSignal();
        const [modification] = service.getModifications(phast);
        expect(phast.losses.wallLosses[0].ambientTemperature).toBe(212);
        expect(modification.scenarioOverrides.losses.wallLosses[0].ambientTemperature).toBe(212);
        expect(phast.losses.otherLosses[0].heatLoss).toBe(10);
        expect(phast.operatingCosts.fuelCost).toBe(5);
        expect(phast.lossDataUnits).toBe('Metric');
      });

      it('persists the relabeled assessment before the settings', async () => {
        await service.saveSettings(metric, false);

        const savedPhast = assessmentDb.updateWithObservable.calls.mostRecent().args[0].phast as unknown as PHAST;
        expect(savedPhast.lossDataUnits).toBe('Metric');
        expect(assessmentDb.updateWithObservable).toHaveBeenCalledBefore(settingsDb.updateWithObservable);
        expect(settingsDb.updateWithObservable).toHaveBeenCalledWith(metric);
        expect(service.settingsSignal()).toBe(metric);
      });

      it('does not write the assessment when the data units already match', async () => {
        service.setProcessHeating({ ...buildPhast(), lossDataUnits: 'Metric' });

        await service.saveSettings(metric, false);

        expect(assessmentDb.updateWithObservable).not.toHaveBeenCalled();
      });
    });
  });

  describe('initAssessmentSettings', () => {
    const assessment = { id: 7 } as Assessment;

    function stubNewAssessmentSettings(directorySettings: Settings): void {
      settingsDb.addWithObservable.and.returnValue(of(undefined));
      settingsDb.getByAssessmentId.and.callFake((_assessment, assessmentSettings) => {
        if (!assessmentSettings) {
          return { ...directorySettings, id: 3 };
        }
        const created = settingsDb.addWithObservable.calls.count() > 0;
        return created ? { ...directorySettings, assessmentId: 7 } : undefined;
      });
    }

    it('pushes the converted data into the assessment when new Metric settings are created', async () => {
      stubNewAssessmentSettings({ unitsOfMeasure: 'Metric', energyResultUnit: 'GJ' } as Settings);
      service.setProcessHeating({ losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } });

      await service.initAssessmentSettings(assessment);

      expect(service.processHeatingSignal().losses.wallLosses[0].ambientTemperature).toBe(100);
      const savedPhast = assessmentDb.updateWithObservable.calls.mostRecent().args[0].phast as unknown as PHAST;
      expect(savedPhast.losses.wallLosses[0].ambientTemperature).toBe(100);
    });

    it('does not convert when new settings are Imperial', async () => {
      stubNewAssessmentSettings({ unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings);
      service.setProcessHeating({ losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } });

      await service.initAssessmentSettings(assessment);

      expect(service.processHeatingSignal().losses.wallLosses[0].ambientTemperature).toBe(212);
      expect(assessmentDb.updateWithObservable).not.toHaveBeenCalled();
    });
  });
});
