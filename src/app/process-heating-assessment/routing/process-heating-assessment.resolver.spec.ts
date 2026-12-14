import { ProviderToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, Router } from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { Settings } from '../../shared/models/settings';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { AtmosphereDbService } from '../../indexedDb/atmosphere-db.service';
import { GasLoadMaterialDbService } from '../../indexedDb/gas-load-material-db.service';
import { LiquidLoadMaterialDbService } from '../../indexedDb/liquid-load-material-db.service';
import { SolidLoadMaterialDbService } from '../../indexedDb/solid-load-material-db.service';
import { WallLossesSurfaceDbService } from '../../indexedDb/wall-losses-surface-db.service';
import { AppErrorService } from '../../shared/errors/app-error.service';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingPersistenceService } from '../services/process-heating-persistence.service';
import { PHAST } from '../models/phast';
import { ProcessHeatingAssessmentResolver } from './process-heating-assessment.resolver';

const settings: Settings = { id: 1, assessmentId: 1 } as Settings;

class FakeAssessmentDbService {
  saved: Assessment;

  constructor(private readonly assessment: Assessment) {
    this.saved = assessment;
  }

  findById(): Assessment {
    return this.assessment;
  }

  getByIdWithObservable(): Observable<Assessment> {
    return of(this.saved);
  }
}

class FakeSettingsDbService {
  saved: Settings | undefined = settings;

  getByAssessmentId(): Settings | undefined {
    return this.saved;
  }
}

const MATERIAL_DB_SERVICES: ProviderToken<{ setAllMaterialsFromDb(): Promise<void> }>[] = [SolidLoadMaterialDbService, LiquidLoadMaterialDbService, GasLoadMaterialDbService, AtmosphereDbService, WallLossesSurfaceDbService];

class FakeAppErrorService {
  handleAppError(): void {}
}

class FakeProcessHeatingAssessmentService {
  assessmentValue: Assessment | undefined = undefined;
  settingsValue: Settings | undefined = undefined;
  readonly settings$ = of(settings);

  setProcessHeatingCalls: PHAST[] = [];

  setAssessment(): void {}

  setProcessHeating(phast: PHAST): void {
    this.setProcessHeatingCalls.push(phast);
  }
}

class FakeProcessHeatingPersistenceService {
  savedElsewhere = false;

  initAssessmentSettings(): Promise<void> {
    return Promise.resolve();
  }

  markLoaded(): void {}

  isSavedElsewhere(): boolean {
    return this.savedElsewhere;
  }
}

function buildRoute(id: string): ActivatedRouteSnapshot {
  return { paramMap: convertToParamMap({ assessmentId: id }) } as ActivatedRouteSnapshot;
}

function configure(assessment: Assessment): FakeProcessHeatingAssessmentService {
  const fakeAssessmentService = new FakeProcessHeatingAssessmentService();
  TestBed.configureTestingModule({
    providers: [
      ProcessHeatingAssessmentResolver,
      { provide: AssessmentDbService, useValue: new FakeAssessmentDbService(assessment) },
      { provide: SettingsDbService, useClass: FakeSettingsDbService },
      { provide: AppErrorService, useClass: FakeAppErrorService },
      { provide: ProcessHeatingAssessmentService, useValue: fakeAssessmentService },
      { provide: ProcessHeatingPersistenceService, useClass: FakeProcessHeatingPersistenceService },
      { provide: Router, useValue: { navigate: () => {} } },
      ...MATERIAL_DB_SERVICES.map(service => ({
        provide: service,
        useFactory: () => jasmine.createSpyObj('MaterialDbService', { setAllMaterialsFromDb: Promise.resolve() }),
      })),
    ],
  });
  return fakeAssessmentService;
}

describe('ProcessHeatingAssessmentResolver', () => {
  const baselinePhast = {
    name: 'Baseline',
    systemEfficiency: 80,
    losses: { chargeMaterials: [{ id: 'material-1', name: 'Steel' } as never] },
  };

  it('reloads every material list on open, including when the assessment is already loaded', async () => {
    const fakeAssessmentService = configure({ id: 1, phast: baselinePhast } as unknown as Assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);
    const refreshSpies = MATERIAL_DB_SERVICES.map(service => TestBed.inject(service).setAllMaterialsFromDb);

    await firstValueFrom(resolver.resolve(buildRoute('1')));
    refreshSpies.forEach(spy => expect(spy).toHaveBeenCalledTimes(1));

    fakeAssessmentService.assessmentValue = { id: 1 } as Assessment;
    fakeAssessmentService.settingsValue = settings;
    await firstValueFrom(resolver.resolve(buildRoute('1')));
    refreshSpies.forEach(spy => expect(spy).toHaveBeenCalledTimes(2));
  });

  it('keeps the loaded assessment when its saved record has not changed since this module loaded or saved it', async () => {
    const fakeAssessmentService = configure({ id: 1, phast: baselinePhast } as unknown as Assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);
    await firstValueFrom(resolver.resolve(buildRoute('1')));
    const loaded = { id: 1 } as Assessment;
    fakeAssessmentService.assessmentValue = loaded;
    fakeAssessmentService.settingsValue = settings;

    const resolved = await firstValueFrom(resolver.resolve(buildRoute('1')));

    expect(resolved.assessment).toBe(loaded);
    expect(fakeAssessmentService.setProcessHeatingCalls.length).toBe(1);
  });

  it('reloads the loaded assessment when the legacy module saved only its settings since', async () => {
    const fakeAssessmentService = configure({ id: 1, phast: baselinePhast } as unknown as Assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);
    await firstValueFrom(resolver.resolve(buildRoute('1')));
    fakeAssessmentService.assessmentValue = { id: 1 } as Assessment;
    fakeAssessmentService.settingsValue = settings;
    (TestBed.inject(SettingsDbService) as unknown as FakeSettingsDbService).saved = { ...settings, energySourceType: 'Steam' };

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    expect(fakeAssessmentService.setProcessHeatingCalls.length).toBe(2);
  });

  it('reloads the loaded assessment from IndexedDB when the legacy module saved it since', async () => {
    const fakeAssessmentService = configure({ id: 1, phast: baselinePhast } as unknown as Assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);
    await firstValueFrom(resolver.resolve(buildRoute('1')));
    fakeAssessmentService.assessmentValue = { id: 1 } as Assessment;
    fakeAssessmentService.settingsValue = settings;
    const savedByLegacy = { id: 1, phast: { ...baselinePhast, systemEfficiency: 70 } } as unknown as Assessment;
    (TestBed.inject(AssessmentDbService) as unknown as FakeAssessmentDbService).saved = savedByLegacy;
    (TestBed.inject(ProcessHeatingPersistenceService) as unknown as FakeProcessHeatingPersistenceService).savedElsewhere = true;
    const markLoaded = spyOn(TestBed.inject(ProcessHeatingPersistenceService), 'markLoaded');

    const resolved = await firstValueFrom(resolver.resolve(buildRoute('1')));

    expect(resolved.assessment).toBe(savedByLegacy);
    expect(fakeAssessmentService.setProcessHeatingCalls[1].systemEfficiency).toBe(70);
    expect(markLoaded).toHaveBeenCalledWith(savedByLegacy);
  });

  it('opens the record from IndexedDB rather than the in-memory list', async () => {
    const fakeAssessmentService = configure({ id: 1, phast: baselinePhast } as unknown as Assessment);
    (TestBed.inject(AssessmentDbService) as unknown as FakeAssessmentDbService).saved = { id: 1, phast: { ...baselinePhast, systemEfficiency: 70 } } as unknown as Assessment;
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    expect(fakeAssessmentService.setProcessHeatingCalls[0].systemEfficiency).toBe(70);
  });

  it("reports the route's assessment as loaded only once it and its settings are set", () => {
    const fakeAssessmentService = configure({ id: 1, phast: baselinePhast } as unknown as Assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);
    expect(resolver.isLoaded(buildRoute('1'))).toBeFalse();

    fakeAssessmentService.assessmentValue = { id: 1 } as Assessment;
    expect(resolver.isLoaded(buildRoute('1'))).toBeFalse();

    fakeAssessmentService.settingsValue = settings;
    expect(resolver.isLoaded(buildRoute('1'))).toBeTrue();
    expect(resolver.isLoaded(buildRoute('2'))).toBeFalse();
  });

  it('re-keys unrelated charge material ids before pairing, so materials are matched rather than duplicated', async () => {
    const assessment = {
      id: 1,
      phast: {
        ...baselinePhast,
        modifications: [{ id: 'mod-1', scenarioOverrides: { losses: { chargeMaterials: [{ id: 'unrelated-1', name: 'Preheated' }] } } }],
      },
    } as unknown as Assessment;
    const fakeAssessmentService = configure(assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    const opened = fakeAssessmentService.setProcessHeatingCalls[0];
    const modification = opened.modifications[0] as unknown as { scenarioOverrides: { losses: { chargeMaterials: { id: string; name: string }[] } } };
    expect(opened.losses.chargeMaterials.map(material => material.id)).toEqual(['material-1']);
    expect(modification.scenarioOverrides.losses.chargeMaterials).toEqual([{ id: 'material-1', name: 'Preheated' }]);
  });

  it('pairs loss entries on open', async () => {
    const assessment = {
      id: 1,
      phast: {
        ...baselinePhast,
        modifications: [{ id: 'mod-1', scenarioOverrides: { losses: { chargeMaterials: [{ id: 'material-1', name: 'Steel' }], wallLosses: [{ id: 'wall-1' }] } } }],
      },
    } as unknown as Assessment;
    const fakeAssessmentService = configure(assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    expect(fakeAssessmentService.setProcessHeatingCalls[0].losses.wallLosses.map(loss => loss.id)).toEqual(['wall-1']);
  });

  it('migrates scenarioOverrides for a legacy modification (phast clone, no scenarioOverrides)', async () => {
    const legacyModificationPhast = {
      ...baselinePhast,
      systemEfficiency: 90,
    };
    const assessment: Assessment = {
      id: 1,
      type: 'PHAST',
      name: 'Assessment 1',
      phast: {
        ...baselinePhast,
        modifications: [{ id: 'mod-1', phast: legacyModificationPhast }],
      } as never,
    };
    const fakeAssessmentService = configure(assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    const migrated = fakeAssessmentService.setProcessHeatingCalls[0];
    const modification = migrated.modifications[0] as unknown as { scenarioOverrides: { systemEfficiency?: number } };
    expect(modification.scenarioOverrides.systemEfficiency).toBe(90);
  });

  it('leaves a modification that already has scenarioOverrides untouched', async () => {
    const existingModification = { id: 'mod-1', scenarioOverrides: { systemEfficiency: 95 } };
    const assessment: Assessment = {
      id: 1,
      type: 'PHAST',
      name: 'Assessment 1',
      phast: {
        ...baselinePhast,
        modifications: [existingModification],
      } as never,
    };
    const fakeAssessmentService = configure(assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    const migrated = fakeAssessmentService.setProcessHeatingCalls[0];
    expect(migrated.modifications[0]).toBe(existingModification);
  });

  it('does not touch modification.phast on the migrated record', async () => {
    const legacyModificationPhast = { ...baselinePhast, systemEfficiency: 90 };
    const assessment: Assessment = {
      id: 1,
      type: 'PHAST',
      name: 'Assessment 1',
      phast: {
        ...baselinePhast,
        modifications: [{ id: 'mod-1', phast: legacyModificationPhast }],
      } as never,
    };
    const fakeAssessmentService = configure(assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    const migrated = fakeAssessmentService.setProcessHeatingCalls[0];
    const modification = migrated.modifications[0] as unknown as { phast: unknown };
    expect(modification.phast).toBe(legacyModificationPhast);
  });

  it('migrates legacy exploreOppsShowX flags into exploreOpportunityFlags without deleting the legacy fields', async () => {
    const legacyModificationPhast = { ...baselinePhast, systemEfficiency: 90 };
    const flueGasOpportunity = { hasOpportunity: true, display: 'Flue Gas' };
    const assessment: Assessment = {
      id: 1,
      type: 'PHAST',
      name: 'Assessment 1',
      phast: {
        ...baselinePhast,
        modifications: [{ id: 'mod-1', phast: legacyModificationPhast, exploreOppsShowFlueGas: flueGasOpportunity }],
      } as never,
    };
    const fakeAssessmentService = configure(assessment);
    const resolver = TestBed.inject(ProcessHeatingAssessmentResolver);

    await firstValueFrom(resolver.resolve(buildRoute('1')));

    const migrated = fakeAssessmentService.setProcessHeatingCalls[0];
    const modification = migrated.modifications[0] as unknown as {
      exploreOpportunityFlags: { flueGas?: unknown };
      exploreOppsShowFlueGas: unknown;
    };
    expect(modification.exploreOpportunityFlags.flueGas).toBe(flueGasOpportunity);
    expect(modification.exploreOppsShowFlueGas).toBe(flueGasOpportunity);
  });
});
