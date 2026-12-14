import { Assessment } from '../../shared/models/assessment';
import { AssessmentService } from '../../dashboard/assessment.service';
import { ClassicViewChoiceService } from '../../process-heating-assessment/services/classic-view-choice.service';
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

  it('says Classic View will be removed in a future release', () => {
    expect(component.processHeatingNoticeMessage).toContain('will be removed in a future release');
  });

  it('forgets the Classic View choice and opens the assessment in Process Heating', () => {
    component.openInProcessHeating();

    expect(classicViewChoiceService.rememberModule).toHaveBeenCalledWith(7, 'process-heating');
    expect(assessmentService.goToAssessment).toHaveBeenCalledWith(component.assessment, undefined, undefined, 'process-heating');
  });
});
