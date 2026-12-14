import { inject, Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, Resolve, Router } from '@angular/router';
import { catchError, forkJoin, from, map, Observable, of, switchMap, take, tap, throwError } from 'rxjs';
import { isEqual } from 'lodash';
import { Assessment } from '../../shared/models/assessment';
import { PHAST } from '../models/phast';
import { Settings } from '../../shared/models/settings';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { AtmosphereDbService } from '../../indexedDb/atmosphere-db.service';
import { GasLoadMaterialDbService } from '../../indexedDb/gas-load-material-db.service';
import { LiquidLoadMaterialDbService } from '../../indexedDb/liquid-load-material-db.service';
import { SolidLoadMaterialDbService } from '../../indexedDb/solid-load-material-db.service';
import { WallLossesSurfaceDbService } from '../../indexedDb/wall-losses-surface-db.service';
import { AppErrorService } from '../../shared/errors/app-error.service';
import { MeasurAppError } from '../../shared/errors/errors';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingPersistenceService } from '../services/process-heating-persistence.service';
import { ensureLossIdsForPhast } from '../services/scenario-merge.util';
import { pairLossEntriesForPhast } from '../services/loss-pairing.util';
import { migrateLegacyPhast } from '../services/legacy-phast-migration.util';

export interface ProcessHeatingResolverData {
  assessment: Assessment;
  settings: Settings;
}

// URL reference during parallel development:
//   Legacy module:  /phast/:id          (src/app/phast)
//   New module:     /process-heating/:id (src/app/process-heating-assessment)
@Injectable()
export class ProcessHeatingAssessmentResolver implements Resolve<ProcessHeatingResolverData> {
  private readonly appErrorService = inject(AppErrorService);
  private readonly assessmentDbService = inject(AssessmentDbService);
  private readonly settingsDbService = inject(SettingsDbService);
  private readonly processHeatingAssessmentService = inject(ProcessHeatingAssessmentService);
  private readonly persistenceService = inject(ProcessHeatingPersistenceService);
  private readonly router = inject(Router);
  private readonly solidLoadMaterialDbService = inject(SolidLoadMaterialDbService);
  private readonly liquidLoadMaterialDbService = inject(LiquidLoadMaterialDbService);
  private readonly gasLoadMaterialDbService = inject(GasLoadMaterialDbService);
  private readonly atmosphereDbService = inject(AtmosphereDbService);
  private readonly wallLossesSurfaceDbService = inject(WallLossesSurfaceDbService);

  resolve(route: ActivatedRouteSnapshot): Observable<ProcessHeatingResolverData> {
    const id = route.paramMap.get('assessmentId');
    if (!id || isNaN(Number(id))) {
      this.router.navigate(['/error']);
      return throwError(() => new MeasurAppError('Route Assessment ID is undefined'));
    }

    return this.readSavedAssessment(Number(id)).pipe(
      switchMap(saved => from(this.refreshMaterialLists()).pipe(map(() => saved))),
      switchMap(saved => this.canKeepLoaded(route, saved)
        ? of({ assessment: this.processHeatingAssessmentService.assessmentValue, settings: this.processHeatingAssessmentService.settingsValue })
        : this.load(saved)),
      catchError(error => this.failResolve(error)),
    );
  }

  /**
   * Reads IndexedDB rather than the in-memory list, which still holds the previous copy until a legacy save's reload finishes.
   * @param id the route's assessment id
   * @returns the assessment's record as saved
   */
  private readSavedAssessment(id: number): Observable<Assessment> {
    // refresh or direct route access - reload DB into memory cache first
    const cacheReady$: Observable<unknown> = this.assessmentDbService.findById(id)
      ? of(undefined)
      : forkJoin([this.assessmentDbService.setAll(), this.settingsDbService.setAll()]);
    return cacheReady$.pipe(
      switchMap(() => this.assessmentDbService.getByIdWithObservable(id)),
      map(assessment => {
        if (!assessment) {
          throw new MeasurAppError(`Resolver Assessment ${id} not found`);
        }
        return assessment;
      }),
    );
  }

  private load(assessment: Assessment): Observable<ProcessHeatingResolverData> {
    this.persistenceService.markLoaded(assessment);
    this.processHeatingAssessmentService.setAssessment(assessment);
    // Module load-time entry point: `assessment.phast` is still typed against the shared,
    // legacy-owned PHAST shape at this boundary. Everything past this point uses the module's
    // own local PHAST type.
    // Migrating flows through setProcessHeating() below, which feeds the 300ms debounced auto-save like any
    // edit would: opening a legacy assessment here rewrites its modifications to the new shape on disk within
    // ~300ms, even without an explicit edit. Accepted as-is rather than suppressed, since a migrated record
    // stays fully readable by legacy afterward.
    // Without its own settings, the assessment's data is Imperial until initAssessmentSettings() converts it.
    const unitsOfMeasure = this.settingsDbService.getByAssessmentId(assessment, true)?.unitsOfMeasure ?? 'Imperial';
    const migratedPhast = migrateLegacyPhast(assessment.phast as unknown as PHAST, unitsOfMeasure);
    this.processHeatingAssessmentService.setProcessHeating(pairLossEntriesForPhast(ensureLossIdsForPhast(migratedPhast)));

    return from(this.persistenceService.initAssessmentSettings(assessment)).pipe(
      switchMap(() =>
        this.processHeatingAssessmentService.settings$.pipe(
          take(1),
          map(settings => ({ assessment, settings }))
        )
      )
    );
  }

  /**
   * @param route the route holding the `assessmentId` param
   * @returns whether that assessment and its settings are already loaded
   */
  /**
   * The legacy module saves a settings-only change, such as the energy source, without touching the assessment record.
   * @param route the route being resolved
   * @param saved the assessment's record as it is in IndexedDB now
   * @returns whether the loaded assessment and settings are still what is saved
   */
  private canKeepLoaded(route: ActivatedRouteSnapshot, saved: Assessment): boolean {
    return this.isLoaded(route)
      && !this.persistenceService.isSavedElsewhere(saved)
      && isEqual(this.settingsDbService.getByAssessmentId(saved, true), this.processHeatingAssessmentService.settingsValue);
  }

  isLoaded(route: ActivatedRouteSnapshot): boolean {
    const assessment = this.processHeatingAssessmentService.assessmentValue;
    return !!assessment && assessment.id === Number(route.paramMap.get('assessmentId')) && !!this.processHeatingAssessmentService.settingsValue;
  }

  /** Reloads the material lists the loss forms and Input Summary read, so materials added or deleted elsewhere since the last open show up. */
  private async refreshMaterialLists(): Promise<void> {
    await Promise.all([
      this.solidLoadMaterialDbService.setAllMaterialsFromDb(),
      this.liquidLoadMaterialDbService.setAllMaterialsFromDb(),
      this.gasLoadMaterialDbService.setAllMaterialsFromDb(),
      this.atmosphereDbService.setAllMaterialsFromDb(),
      this.wallLossesSurfaceDbService.setAllMaterialsFromDb(),
    ]);
  }

  private failResolve(error: Error): Observable<never> {
    this.appErrorService.handleAppError('ProcessHeatingAssessmentResolver error', error);
    return throwError(() => new MeasurAppError('ProcessHeatingAssessmentResolver error', error));
  }
}
