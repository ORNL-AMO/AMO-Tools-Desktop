import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { Settings } from '../../shared/models/settings';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { PHAST } from '../models/phast';
import { ProcessHeatingModification } from '../models/modification';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';

describe('ProcessHeatingAssessmentService', () => {
  let service: ProcessHeatingAssessmentService;
  let settingsDb: jasmine.SpyObj<SettingsDbService>;
  let assessmentDb: jasmine.SpyObj<AssessmentDbService>;

  beforeEach(() => {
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
      ],
    });
    service = TestBed.inject(ProcessHeatingAssessmentService);
  });

  describe('readLoss / updateLossesProperty', () => {
    const baseline: PHAST = {
      name: 'Baseline',
      losses: {
        wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never],
        chargeMaterials: [{ id: 'material-1', name: 'Steel' } as never],
      },
    };

    it('keeps the same array reference for an untouched loss type when a different loss type is edited', () => {
      service.setProcessHeating(baseline);
      const chargeMaterialsBefore = service.readLoss('baseline', 'chargeMaterials');

      service.updateLossesProperty('baseline', 'wallLosses', [{ id: 'wall-1', surfaceArea: 999 } as never]);

      expect(service.readLoss('baseline', 'chargeMaterials')).toBe(chargeMaterialsBefore);
    });

    it('returns the updated array reference for the loss type that was actually edited', () => {
      service.setProcessHeating(baseline);
      const updatedWallLosses = [{ id: 'wall-1', surfaceArea: 999 } as never];

      service.updateLossesProperty('baseline', 'wallLosses', updatedWallLosses);

      expect(service.readLoss('baseline', 'wallLosses')).toBe(updatedWallLosses);
    });

    it('layers a modification-scenario write onto its existing scenarioOverrides.losses instead of replacing it', () => {
      service.setProcessHeating({
        ...baseline,
        modifications: [{ id: 'mod-1', scenarioOverrides: { losses: { chargeMaterials: [{ id: 'material-1', name: 'Preheated' } as never] } } } as never],
      });
      const updatedWallLosses = [{ id: 'wall-1', surfaceArea: 50 } as never];

      service.updateLossesProperty('mod-1', 'wallLosses', updatedWallLosses);

      expect(service.readLoss('mod-1', 'wallLosses')).toBe(updatedWallLosses);
      expect(service.readLoss('mod-1', 'chargeMaterials')?.[0].name).toBe('Preheated');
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

      expect(service.readLoss('baseline', 'wallLosses')?.map(loss => loss.id)).toEqual(['wall-1', 'wall-2']);
      expect(emissions).toBe(2);
    });
  });

  describe('readScenarioField', () => {
    beforeEach(() => service.setProcessHeating({
      name: 'Baseline',
      systemEfficiency: 80,
      losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] },
      modifications: [{ id: 'mod-1', scenarioOverrides: { name: 'Mod 1', systemEfficiency: 60 } } as never],
    }));

    it('keeps the same value when another field changes', () => {
      const before = service.readScenarioField('baseline', 'operatingHours');
      service.updateProcessHeatingProperty('operatingHours', { hoursPerYear: 8000 } as never);
      const operatingHours = service.readScenarioField('baseline', 'operatingHours');

      service.updateLossesProperty('baseline', 'wallLosses', [{ id: 'wall-1', surfaceArea: 50 } as never]);

      expect(before).toBeUndefined();
      expect(service.readScenarioField('baseline', 'operatingHours')).toBe(operatingHours);
    });

    it("reads the modification's own value", () => {
      expect(service.readScenarioField('mod-1', 'systemEfficiency')).toBe(60);
      expect(service.readScenarioField('baseline', 'systemEfficiency')).toBe(80);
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

    it('keeps the same object when only the Operating Conditions note changes, and changes with the annual hours', () => {
      service.updateProcessHeatingProperty('operatingHours', { hoursPerYear: 8000 });
      const before = service.scenarioCalculationInput('baseline');

      service.updateProcessHeatingProperty('operatingHours', { hoursPerYear: 8000, operatingConditions: 'Night shift only' });
      const afterNote = service.scenarioCalculationInput('baseline');
      service.updateProcessHeatingProperty('operatingHours', { hoursPerYear: 6000, operatingConditions: 'Night shift only' });

      expect(afterNote).toBe(before);
      expect(service.scenarioCalculationInput('baseline').operatingHours).toEqual({ hoursPerYear: 6000 });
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
