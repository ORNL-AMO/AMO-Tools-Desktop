import { inject, Injectable } from '@angular/core';
import { LocalStorageService } from '../../shared/local-storage.service';
import { PHAST_CLASSIC_VIEW_KEY, PHAST_CLASSIC_VIEW_NOTICE_DISMISSED_KEY } from '../../shared/models/app';
import { Assessment } from '../../shared/models/assessment';
import { PhastModuleChoice, phastModuleFor } from './legacy-phast-assessment.util';

/** Remembers, on this app instance only, the Process Heating assessments the user chose to open in Classic View and whether they dismissed the notice offering it. */
@Injectable({ providedIn: 'root' })
export class ClassicViewChoiceService {
  private readonly localStorageService = inject(LocalStorageService);

  /**
   * @param assessmentId the assessment's id
   * @returns `'phast'` when the user chose Classic View for the assessment, otherwise no override
   */
  rememberedModule(assessmentId: number): PhastModuleChoice | undefined {
    return this.classicAssessmentIds().includes(assessmentId) ? 'phast' : undefined;
  }

  /**
   * @param assessment Process Heating assessment as saved by either module, never a converted copy
   * @param override module the caller picked, which wins over the remembered choice
   * @returns the module to open the assessment in
   */
  moduleFor(assessment: Assessment, override?: PhastModuleChoice): PhastModuleChoice {
    return phastModuleFor(assessment.phast, override ?? this.rememberedModule(assessment.id));
  }

  /**
   * @param assessmentId the assessment's id
   * @param phastModule the module to open the assessment in from now on
   */
  rememberModule(assessmentId: number, phastModule: PhastModuleChoice): void {
    const otherIds = this.classicAssessmentIds().filter(id => id !== assessmentId);
    this.localStorageService.store(PHAST_CLASSIC_VIEW_KEY, phastModule === 'phast' ? [...otherIds, assessmentId] : otherIds);
  }

  /** @returns whether the user dismissed the notice offering Classic View, for every assessment */
  isNoticeDismissed(): boolean {
    return this.localStorageService.retrieve(PHAST_CLASSIC_VIEW_NOTICE_DISMISSED_KEY) === true;
  }

  dismissNotice(): void {
    this.localStorageService.store(PHAST_CLASSIC_VIEW_NOTICE_DISMISSED_KEY, true);
  }

  /** Resetting all data restarts assessment ids, so a new assessment would otherwise inherit an old one's choice. */
  clearAll(): void {
    this.localStorageService.clearUserControlledKey(PHAST_CLASSIC_VIEW_KEY);
    this.localStorageService.clearUserControlledKey(PHAST_CLASSIC_VIEW_NOTICE_DISMISSED_KEY);
  }

  private classicAssessmentIds(): number[] {
    return this.localStorageService.retrieve(PHAST_CLASSIC_VIEW_KEY) ?? [];
  }
}
