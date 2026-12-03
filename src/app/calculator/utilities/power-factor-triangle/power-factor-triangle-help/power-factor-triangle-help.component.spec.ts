import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PowerFactorTriangleHelpComponent } from './power-factor-triangle-help.component';

const HELP_CASES = [
  { field: 'mode', title: 'Known Inputs' },
  { field: 'apparentPower', title: 'Apparent Power' },
  { field: 'realPower', title: 'Real Power' },
  { field: 'reactivePower', title: 'Reactive Power' },
  { field: 'phaseAngle', title: 'Phase Angle' },
  { field: 'powerFactor', title: 'Power Factor' },
];

describe('PowerFactorTriangleHelpComponent', () => {
  let fixture: ComponentFixture<PowerFactorTriangleHelpComponent>;

  const fieldTitles = (): string[] =>
    Array.from(fixture.nativeElement.querySelectorAll('.my-2 h6'))
      .map((h: HTMLElement) => h.firstChild.textContent.trim());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PowerFactorTriangleHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PowerFactorTriangleHelpComponent);
  });

  describe('template visibility', () => {
    it('shows no field help when no field is focused', () => {
      fixture.detectChanges();
      expect(fieldTitles()).toEqual([]);
    });

    HELP_CASES.forEach(({ field, title }) => {
      it(`shows only the ${field} help when ${field} is focused`, () => {
        fixture.componentRef.setInput('currentField', field);
        fixture.detectChanges();
        expect(fieldTitles()).toEqual([title]);
      });
    });

    it('updates the help when the focused field changes', () => {
      fixture.componentRef.setInput('currentField', 'mode');
      fixture.detectChanges();
      fixture.componentRef.setInput('currentField', 'phaseAngle');
      fixture.detectChanges();
      expect(fieldTitles()).toEqual(['Phase Angle']);
    });
  });
});
