import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CompressedAirPressureReductionHelpComponent } from './compressed-air-pressure-reduction-help.component';
import { Settings } from '../../../../shared/models/settings';

const FIELD_HEADINGS: Array<{ field: string, heading: string }> = [
  { field: 'electricityCost', heading: 'Electricity Cost' },
  { field: 'hoursPerYear', heading: 'Operation Hours' },
  { field: 'powerType', heading: 'Power Type' },
  { field: 'compressorPower', heading: 'Compressor Power' },
  { field: 'pressure', heading: 'Pressure' },
  { field: 'proposedPressure', heading: 'Proposed Pressure' },
  { field: 'ratedPressure', heading: 'Rated Pressure' },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure' },
];

describe('CompressedAirPressureReductionHelpComponent', () => {
  let fixture: ComponentFixture<CompressedAirPressureReductionHelpComponent>;

  function fieldHeadings(): string[] {
    const sections: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'));
    return sections
      .map(section => section.querySelector('h6'))
      .filter(h6 => h6 && !h6.textContent.includes('This calculator can be used'))
      .map(h6 => h6.firstChild.textContent.trim());
  }

  function createComponent(currentField: string): void {
    fixture = TestBed.createComponent(CompressedAirPressureReductionHelpComponent);
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CompressedAirPressureReductionHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('template visibility', () => {
    it('always shows the general description and docs link', () => {
      createComponent(undefined);
      expect(fixture.nativeElement.textContent).toContain('This calculator can be used');
      expect(fixture.nativeElement.querySelector('a.click-link').getAttribute('href'))
        .toContain('group__compressed__air__pressure__reduction__calculator');
    });

    it('shows no field help when no field is focused', () => {
      createComponent(undefined);
      expect(fieldHeadings()).toEqual([]);
    });

    FIELD_HEADINGS.forEach(({ field, heading }) => {
      it(`shows only the ${heading} help for ${field}`, () => {
        createComponent(field);
        expect(fieldHeadings()).toEqual([heading]);
      });
    });

    it('shows no field help for pressureRated, the field name the form emits', () => {
      createComponent('pressureRated');
      expect(fieldHeadings()).toEqual([]);
    });

    it('switches the shown help when the focused field changes', () => {
      createComponent('pressure');
      fixture.componentRef.setInput('currentField', 'electricityCost');
      fixture.detectChanges();
      expect(fieldHeadings()).toEqual(['Electricity Cost']);
    });
  });
});
