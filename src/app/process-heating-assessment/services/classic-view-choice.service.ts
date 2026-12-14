import { inject, Injectable } from '@angular/core';
import { LocalStorageService } from '../../shared/local-storage.service';
import { PHAST_CLASSIC_VIEW_KEY } from '../../shared/models/app';
import { PhastModuleChoice } from './legacy-phast-assessment.util';

/** Remembers, on this device only, the Process Heating assessments the user chose to open in Classic View. */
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
   * @param assessmentId the assessment's id
   * @param phastModule the module to open the assessment in from now on
   */
  rememberModule(assessmentId: number, phastModule: PhastModuleChoice): void {
    const otherIds = this.classicAssessmentIds().filter(id => id !== assessmentId);
    this.localStorageService.store(PHAST_CLASSIC_VIEW_KEY, phastModule === 'phast' ? [...otherIds, assessmentId] : otherIds);
  }

  private classicAssessmentIds(): number[] {
    return this.localStorageService.retrieve(PHAST_CLASSIC_VIEW_KEY) ?? [];
  }
}
