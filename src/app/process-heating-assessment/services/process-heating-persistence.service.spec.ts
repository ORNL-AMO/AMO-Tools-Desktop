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
import { ProcessHeatingPersistenceService } from './process-heating-persistence.service';
import { ProcessHeatingValidityService } from './process-heating-validity.service';

describe('ProcessHeatingPersistenceService', () => {
  let service: ProcessHeatingPersistenceService;
  let assessmentService: ProcessHeatingAssessmentService;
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
        ProcessHeatingPersistenceService,
        { provide: AssessmentDbService, useValue: assessmentDb },
        { provide: SettingsDbService, useValue: settingsDb },
        {
          provide: ProcessHeatingValidityService,
          useValue: { isAssessmentSettingsValid: settingsValid, scenarioValidity: () => ({ isValid: baselineValid() }) },
        },
      ],
    });
    assessmentService = TestBed.inject(ProcessHeatingAssessmentService);
    service = TestBed.inject(ProcessHeatingPersistenceService);
  });

  describe('setupDone on save', () => {
    function savedSetupDone(): boolean {
      return (assessmentDb.updateWithObservable.calls.mostRecent().args[0].phast as unknown as PHAST).setupDone;
    }

    // Built inside each fakeAsync test, so the auto-save debounce runs on the fake clock.
    function loadAssessment(): void {
      service = TestBed.runInInjectionContext(() => new ProcessHeatingPersistenceService());
      assessmentService.setAssessment({ id: 7, phast: {} } as Assessment);
      assessmentService.setSettings({ unitsOfMeasure: 'Imperial' } as Settings);
    }

    it('marks the assessment set up when the settings and baseline are valid', fakeAsync(() => {
      loadAssessment();
      assessmentService.setProcessHeating({ name: 'Baseline' });
      tick(300);

      expect(savedSetupDone()).toBeTrue();
    }));

    it('marks the assessment not set up when the baseline is invalid', fakeAsync(() => {
      loadAssessment();
      baselineValid.set(false);
      assessmentService.setProcessHeating({ name: 'Baseline' });
      tick(300);

      expect(savedSetupDone()).toBeFalse();
    }));

    it('marks the assessment not set up when the settings are invalid', fakeAsync(() => {
      loadAssessment();
      settingsValid.set(false);
      assessmentService.setProcessHeating({ name: 'Baseline' });
      tick(300);

      expect(savedSetupDone()).toBeFalse();
    }));

    it('re-saves the mark when only the settings change', fakeAsync(() => {
      loadAssessment();
      tick(300);
      assessmentDb.updateWithObservable.calls.reset();

      settingsValid.set(false);
      assessmentService.setSettings({ unitsOfMeasure: 'Imperial', currency: '\u20AC' } as Settings);
      tick(300);

      expect(assessmentDb.updateWithObservable).toHaveBeenCalledTimes(1);
      expect(savedSetupDone()).toBeFalse();
    }));
  });

  describe('isSavedElsewhere', () => {
    const loadedAt = new Date('2026-12-11T10:00:00.000Z');
    let written: Assessment;

    beforeEach(() => {
      assessmentDb.updateWithObservable.and.callFake(assessment => {
        assessment.modifiedDate = new Date(loadedAt.getTime() + 1000);
        written = assessment;
        return of(assessment);
      });
    });

    it('treats the record as loaded unchanged, including when its date was imported as a string', () => {
      service.markLoaded({ id: 7, modifiedDate: loadedAt } as Assessment);

      expect(service.isSavedElsewhere({ id: 7, modifiedDate: loadedAt } as Assessment)).toBeFalse();
      expect(service.isSavedElsewhere({ id: 7, modifiedDate: loadedAt.toISOString() as unknown as Date } as Assessment)).toBeFalse();
    });

    it('treats a record saved after the load as saved elsewhere', () => {
      service.markLoaded({ id: 7, modifiedDate: loadedAt } as Assessment);

      expect(service.isSavedElsewhere({ id: 7, modifiedDate: new Date(loadedAt.getTime() + 1) } as Assessment)).toBeTrue();
    });

    it('does not treat its own auto-save as saved elsewhere', fakeAsync(() => {
      service = TestBed.runInInjectionContext(() => new ProcessHeatingPersistenceService());
      service.markLoaded({ id: 7, modifiedDate: loadedAt } as Assessment);
      assessmentService.setAssessment({ id: 7, phast: {} } as Assessment);
      assessmentService.setSettings({ unitsOfMeasure: 'Imperial' } as Settings);
      tick(300);

      expect(service.isSavedElsewhere(written)).toBeFalse();
      expect(service.isSavedElsewhere({ id: 7, modifiedDate: loadedAt } as Assessment)).toBeTrue();
    }));

    it('does not treat its own settings save as saved elsewhere', async () => {
      assessmentService.setSettings({ id: 1, unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings);
      assessmentService.setProcessHeating({ losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } });
      service.markLoaded({ id: 7, modifiedDate: loadedAt } as Assessment);

      await service.saveSettings({ id: 1, unitsOfMeasure: 'Metric', energyResultUnit: 'GJ' } as Settings);

      expect(service.isSavedElsewhere(written)).toBeFalse();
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
      assessmentService.setSettings(imperial);
      assessmentService.setProcessHeating(buildPhast());
    });

    it('converts baseline and modification overrides when the unit system changes', async () => {
      await service.saveSettings(metric);

      const phast = assessmentService.processHeatingSignal();
      const [modification] = assessmentService.getModifications(phast);
      expect(phast.losses.wallLosses[0].ambientTemperature).toBe(100);
      expect(modification.scenarioOverrides.losses.wallLosses[0].ambientTemperature).toBe(100);
      expect(phast.losses.otherLosses[0].heatLoss).toBeCloseTo(10.5506, 10);
      expect(phast.operatingCosts.fuelCost).toBeCloseTo(5 / 1.05506, 10);
    });

    it('converts only energyResultUnit-based values when only the energy unit changes', async () => {
      await service.saveSettings({ ...imperial, energyResultUnit: 'GJ' });

      const phast = assessmentService.processHeatingSignal();
      expect(phast.losses.wallLosses[0].ambientTemperature).toBe(212);
      expect(phast.losses.otherLosses[0].heatLoss).toBeCloseTo(10.5506, 10);
      expect(phast.operatingCosts.fuelCost).toBe(5);
    });

    it('leaves stored data untouched when neither unit changed', async () => {
      const before = assessmentService.processHeatingSignal();

      await service.saveSettings({ ...imperial, currency: '\u20AC' });

      expect(assessmentService.processHeatingSignal()).toBe(before);
    });

    it('converts once when saves overlap', async () => {
      await Promise.all([service.saveSettings(metric), service.saveSettings({ ...metric })]);

      expect(assessmentService.processHeatingSignal().losses.wallLosses[0].ambientTemperature).toBe(100);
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

      expect(assessmentService.settingsSignal()).toBe(metric);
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
      assessmentService.setProcessHeating({});

      expect(await service.saveSettings(metric)).toBeFalse();
      expect(assessmentService.processHeatingSignal().lossDataUnits).toBe('Metric');
    });

    describe('without converting data', () => {
      it('reports no conversion', async () => {
        expect(await service.saveSettings(metric, false)).toBeFalse();
      });

      it('keeps stored values and relabels them in the new unit system', async () => {
        await service.saveSettings(metric, false);

        const phast = assessmentService.processHeatingSignal();
        const [modification] = assessmentService.getModifications(phast);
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
        expect(assessmentService.settingsSignal()).toBe(metric);
      });

      it('does not write the assessment when the data units already match', async () => {
        assessmentService.setProcessHeating({ ...buildPhast(), lossDataUnits: 'Metric' });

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
      assessmentService.setProcessHeating({ losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } });

      await service.initAssessmentSettings(assessment);

      expect(assessmentService.processHeatingSignal().losses.wallLosses[0].ambientTemperature).toBe(100);
      const savedPhast = assessmentDb.updateWithObservable.calls.mostRecent().args[0].phast as unknown as PHAST;
      expect(savedPhast.losses.wallLosses[0].ambientTemperature).toBe(100);
    });

    it('does not convert when new settings are Imperial', async () => {
      stubNewAssessmentSettings({ unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings);
      assessmentService.setProcessHeating({ losses: { wallLosses: [{ id: 'wall-1', ambientTemperature: 212 }] } });

      await service.initAssessmentSettings(assessment);

      expect(assessmentService.processHeatingSignal().losses.wallLosses[0].ambientTemperature).toBe(212);
      expect(assessmentDb.updateWithObservable).not.toHaveBeenCalled();
    });
  });
});
