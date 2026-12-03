import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PreAssessmentHelpComponent } from './pre-assessment-help.component';

describe('PreAssessmentHelpComponent', () => {
  let fixture: ComponentFixture<PreAssessmentHelpComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PreAssessmentHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PreAssessmentHelpComponent);
    fixture.componentRef.setInput('currentField', 'fuelType');
  });

  const cases = [
    { type: 'Metered', metered: true, designed: false },
    { type: 'Designed', metered: false, designed: true },
    { type: undefined, metered: false, designed: false },
  ];

  cases.forEach(c => {
    it(`for assessment type ${c.type}: metered help ${c.metered ? 'shown' : 'hidden'}, designed help ${c.designed ? 'shown' : 'hidden'}`, () => {
      fixture.componentRef.setInput('currentAssessmentType', c.type);
      fixture.detectChanges();
      const metered = fixture.nativeElement.querySelector('app-metered-energy-help');
      const designed = fixture.nativeElement.querySelector('app-designed-energy-help');
      expect(!!metered).toBe(c.metered);
      expect(!!designed).toBe(c.designed);
    });
  });

  it('passes currentField to the visible help', () => {
    fixture.componentRef.setInput('currentAssessmentType', 'Metered');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-metered-energy-help').currentField).toBe('fuelType');
  });
});
