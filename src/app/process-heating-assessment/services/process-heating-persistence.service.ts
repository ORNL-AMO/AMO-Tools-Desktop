import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, combineLatest, debounce, filter, firstValueFrom, Observable, of, race, Subject, switchMap, tap, timer } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { PHAST as SharedPHAST } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingValidityService } from './process-heating-validity.service';
import { PHAST } from '../models/phast';
import { withLegacyCopies } from './legacy-phast-copy.util';

/** Writes the loaded assessment and its settings to IndexedDB, and creates a new assessment's settings. Started once when the module loads. */
@Injectable()
export class ProcessHeatingPersistenceService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly validityService = inject(ProcessHeatingValidityService);
  private readonly assessmentDbService = inject(AssessmentDbService);
  private readonly settingsDbService = inject(SettingsDbService);

  private persistQueue: Promise<void> = Promise.resolve();
  private syncedModifiedTime: number | undefined;
  private readonly flushRequests = new Subject<void>();
  private readonly savePending = new BehaviorSubject(false);

  constructor() {
    // Settings changes also re-save, since they can change whether the setup is done.
    combineLatest([this.assessmentService.assessment$, this.assessmentService.settings$]).pipe(
      tap(() => this.savePending.next(true)),
      debounce(() => race(timer(300), this.flushRequests)),
      switchMap(([assessment]) => {
        if (assessment) {
          return this.writeAssessment(this.withSetupDone(assessment)).pipe(
             // * getAllAssessments -> setAll workflow is only to satisfy legacy MEASUR patterns that are used for keeping items in memory. 
            // * Satisfying this pattern fixes stale assessment data in the directories
            switchMap(() => this.assessmentDbService.getAllAssessments()),
            tap(allAssessments => this.assessmentDbService.setAll(allAssessments)),
          );
        }
        return of(undefined);
      }),
      tap({ next: () => this.savePending.next(false), error: () => this.savePending.next(false) }),
      takeUntilDestroyed()
    ).subscribe();
  }

  /**
   * Leaving the module must not leave an edit in the auto-save delay, since the legacy module reads the record next.
   * @returns resolves once the pending auto-save, if any, is written
   */
  async flushPendingSave(): Promise<void> {
    this.flushRequests.next();
    await firstValueFrom(this.savePending.pipe(filter(pending => !pending)));
  }

  /**
   * @param assessment the record this module just loaded
   */
  markLoaded(assessment: Assessment): void {
    this.syncedModifiedTime = modifiedTime(assessment);
  }

  /**
   * The legacy module saves to the same record, so its edits make the loaded data stale.
   * @param saved the assessment's record as it is in IndexedDB now
   * @returns whether something other than this module wrote the record since this module last loaded or saved it
   */
  isSavedElsewhere(saved: Assessment): boolean {
    return modifiedTime(saved) !== this.syncedModifiedTime;
  }

  /**
   * Loads the assessment's settings, creating them from its directory's settings the first time it is opened.
   * Data entered before then is Imperial, so it is converted when the new settings are Metric.
   * @param assessment the assessment being opened
   */
  async initAssessmentSettings(assessment: Assessment): Promise<void> {
    let settings: Settings = this.settingsDbService.getByAssessmentId(assessment, true);
    if (settings) {
      this.assessmentService.setSettings(settings);
      return;
    }

    let dirSettings = this.settingsDbService.getByAssessmentId(assessment, false);
    delete dirSettings.id;
    delete dirSettings.directoryId;
    dirSettings.assessmentId = assessment.id;
    await firstValueFrom(this.settingsDbService.addWithObservable(dirSettings));
    const updatedSettings = await firstValueFrom(this.settingsDbService.getAllSettings());
    this.settingsDbService.setAll(updatedSettings);
    settings = this.settingsDbService.getByAssessmentId(assessment, true);

    if (settings.unitsOfMeasure === 'Metric' && this.assessmentService.convertStoredData({ ...settings, unitsOfMeasure: 'Imperial' }, settings)) {
      await firstValueFrom(this.writeAssessment(this.assessmentService.assessmentValue));
    }

    this.assessmentService.setSettings(settings);
  }

  /**
   * Converts stored assessment data to `newSettings` units when the unit system or energy result
   * unit differs from the current settings, then persists the data and the settings.
   *
   * @param newSettings The settings to apply and persist.
   * @param convertData When false, stored values are kept as entered and only relabeled as
   * `newSettings` units (for data entered in the wrong unit system).
   * @returns Whether any stored value was converted. A `lossDataUnits` update alone does not count.
   */
  async saveSettings(newSettings: Settings, convertData = true): Promise<boolean> {
    // Applied before the first await so overlapping saves each start from the previous save's
    // settings instead of converting the same data twice.
    const { dataChanged, valuesConverted } = this.assessmentService.applySettings(newSettings, convertData);
    const persisted = this.persistQueue.then(() => this.persistSettings(newSettings, dataChanged));
    this.persistQueue = persisted.catch(() => undefined);
    await persisted;
    return valuesConverted;
  }

  /**
   * Runs one save's writes after the previous save's writes finish, so an older save cannot
   * overwrite newer settings on disk.
   *
   * Written now instead of through the debounced auto-save so the data reaches disk before the
   * settings that describe its units.
   */
  private async persistSettings(newSettings: Settings, dataChanged: boolean): Promise<void> {
    if (dataChanged) {
      await firstValueFrom(this.writeAssessment(this.withSetupDone(this.assessmentService.assessmentValue)));
    }
    await firstValueFrom(this.settingsDbService.updateWithObservable(newSettings));
    this.settingsDbService.setAll(await firstValueFrom(this.settingsDbService.getAllSettings()));
  }

  /**
   * Every write also refreshes each modification's legacy copy, so the legacy module never opens data older than this module's.
   * The write is tracked when it starts, since `updateWithObservable` stamps `modifiedDate` before writing.
   */
  private writeAssessment(assessment: Assessment): Observable<Assessment> {
    const saved: Assessment = { ...assessment, phast: withLegacyCopies(assessment.phast as unknown as PHAST) as unknown as SharedPHAST };
    const write$ = this.assessmentDbService.updateWithObservable(saved);
    this.markLoaded(saved);
    return write$;
  }

  /**
   * The dashboard, rollup and JUSTIFI export only include assessments marked set up, the same rule as Report access.
   * @param assessment the assessment about to be written
   * @returns a copy whose `setupDone` reflects the current settings and baseline validity
   */
  private withSetupDone(assessment: Assessment): Assessment {
    const setupDone = this.validityService.isAssessmentSettingsValid() && this.validityService.scenarioValidity('baseline').isValid;
    return { ...assessment, phast: { ...assessment.phast, setupDone } };
  }
}

/** Saved records hold a `Date`, imported ones an ISO string. */
function modifiedTime(assessment: Assessment): number | undefined {
  return assessment.modifiedDate ? new Date(assessment.modifiedDate).getTime() : undefined;
}
