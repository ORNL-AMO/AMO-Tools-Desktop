import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Co2SavingsHelpComponent } from './co2-savings-help.component';

const FIELD_HEADINGS: Array<{ field: string, heading: string }> = [
  { field: 'energyType', heading: 'Energy Type' },
  { field: 'energySource', heading: 'Energy Source' },
  { field: 'fuelType', heading: 'Fuel Type' },
  { field: 'totalEmissionOutputRate', heading: 'Total Product Output Rate' },
  { field: 'electricityUse', heading: 'Energy Use' },
  { field: 'eGridSubregion', heading: 'eGrid Sub-Region' },
  { field: 'zipcode', heading: 'Zip code' },
];

describe('Co2SavingsHelpComponent', () => {
  let fixture: ComponentFixture<Co2SavingsHelpComponent>;

  function sectionHeadings(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.my-2 h6'))
      .map((el: HTMLElement) => el.firstChild.textContent.trim());
  }

  function render(currentField: string): void {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [Co2SavingsHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(Co2SavingsHelpComponent);
  });

  it('always shows the calculator overview', () => {
    render('default');
    expect(fixture.nativeElement.querySelector('h5').textContent).toContain('Conversion Help');
  });

  it('shows no field section for an unknown field', () => {
    render('default');
    expect(sectionHeadings()).toEqual([]);
  });

  FIELD_HEADINGS.forEach(({ field, heading }) => {
    it(`shows only the ${heading} section when ${field} is focused`, () => {
      render(field);
      expect(sectionHeadings()).toEqual([heading]);
    });
  });

  it('shows the eGrid subregion map only for the eGridSubregion field', () => {
    render('zipcode');
    expect(fixture.nativeElement.querySelector('img[alt="eGridSubRegions"]')).toBeNull();
    render('eGridSubregion');
    expect(fixture.nativeElement.querySelector('img[alt="eGridSubRegions"]')).not.toBeNull();
  });
});
