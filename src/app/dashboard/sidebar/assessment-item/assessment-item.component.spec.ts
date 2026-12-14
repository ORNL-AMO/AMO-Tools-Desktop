import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AssessmentItemComponent } from './assessment-item.component';
import { AssessmentService } from '../../assessment.service';
import { buildRebuiltAssessment } from '../../../process-heating-assessment/services/rebuilt-assessment.fixture';

describe('AssessmentItemComponent', () => {
  let component: AssessmentItemComponent;
  let fixture: ComponentFixture<AssessmentItemComponent>;
  let assessmentService: jasmine.SpyObj<AssessmentService>;

  beforeEach(() => {
    assessmentService = jasmine.createSpyObj('AssessmentService', ['goToAssessment']);

    TestBed.configureTestingModule({
      declarations: [AssessmentItemComponent],
      providers: [{ provide: AssessmentService, useValue: assessmentService }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(AssessmentItemComponent);
    component = fixture.componentInstance;
  });

  it('opens a Process Heating assessment directly, leaving the module to the assessment service', () => {
    const assessment = buildRebuiltAssessment();

    component.goToAssessment(assessment);

    expect(assessmentService.goToAssessment).toHaveBeenCalledWith(assessment);
  });
});
