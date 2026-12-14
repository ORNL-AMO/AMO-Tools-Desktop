import { Assessment } from '../../shared/models/assessment';
import { AssessmentService } from '../../dashboard/assessment.service';
import { ClassicViewChoiceService } from '../../process-heating-assessment/services/classic-view-choice.service';
import { CLASSIC_VIEW_AVAILABLE_UNTIL } from '../../process-heating-assessment/services/legacy-phast-assessment.util';
import { PhastBannerComponent } from './phast-banner.component';

describe('PhastBannerComponent', () => {
  let component: PhastBannerComponent;
  let assessmentService: jasmine.SpyObj<AssessmentService>;
  let classicViewChoiceService: jasmine.SpyObj<ClassicViewChoiceService>;

  beforeEach(() => {
    assessmentService = jasmine.createSpyObj<AssessmentService>('AssessmentService', ['goToAssessment']);
    classicViewChoiceService = jasmine.createSpyObj<ClassicViewChoiceService>('ClassicViewChoiceService', ['rememberModule']);
    component = new PhastBannerComponent(undefined, undefined, undefined, undefined, undefined, assessmentService, classicViewChoiceService);
    component.assessment = { id: 7, type: 'PHAST' } as Assessment;
  });

  it('states when Classic View stops being available', () => {
    expect(component.processHeatingNoticeMessage).toContain(CLASSIC_VIEW_AVAILABLE_UNTIL);
  });

  it('forgets the Classic View choice and opens the assessment in Process Heating', () => {
    component.openInProcessHeating();

    expect(classicViewChoiceService.rememberModule).toHaveBeenCalledWith(7, 'process-heating');
    expect(assessmentService.goToAssessment).toHaveBeenCalledWith(component.assessment, undefined, undefined, 'process-heating');
  });
});
