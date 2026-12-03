import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ElectricityReductionHelpComponent } from './electricity-reduction-help.component';

const FIELD_HEADINGS: Array<{ field: string, heading: string }> = [
  { field: 'operatingHours', heading: 'Annual Operating Hours' },
  { field: 'daysPerMonth', heading: 'Days per Month' },
  { field: 'monthsPerYear', heading: 'Months per Year' },
  { field: 'electricityCost', heading: 'Electricity Cost' },
  { field: 'measurementMethod', heading: 'Method of Measurement' },
  { field: 'power', heading: 'Power' },
  { field: 'units', heading: 'Number of Units' },
  { field: 'totalPower', heading: 'Total Power' },
  { field: 'supplyVoltage', heading: 'Supply Voltage' },
  { field: 'averageCurrent', heading: 'Average Current' },
  { field: 'powerFactor', heading: 'Power Factor' },
  { field: 'numberOfPhases', heading: 'Number of Phases' },
  { field: 'ratedMotorPower', heading: 'Rated Motor Power' },
  { field: 'lineFrequency', heading: 'Line Frequency' },
  { field: 'variableSpeedMotor', heading: 'Variable Speed Motor' },
  { field: 'operationalFrequency', heading: 'Operational Frequency' },
  { field: 'motorAndDriveEfficiency', heading: 'Motor & Drive Efficiency' },
  { field: 'loadFactor', heading: 'Percent Loaded' },
  { field: 'energy', heading: 'Energy' },
];

describe('ElectricityReductionHelpComponent', () => {
  let fixture: ComponentFixture<ElectricityReductionHelpComponent>;

  // the first h6 is the always-visible intro; field sections follow it
  function fieldHeadings(): Array<string> {
    const headings: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2 > h6'));
    return headings.slice(1).map(h6 => h6.firstChild.textContent.trim());
  }

  function setField(field: string) {
    fixture.componentRef.setInput('currentField', field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ElectricityReductionHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(ElectricityReductionHelpComponent);
    fixture.detectChanges();
  });

  describe('template visibility', () => {
    it('shows only the intro and docs link when no field is focused', () => {
      expect(fieldHeadings()).toEqual([]);
      expect(fixture.nativeElement.textContent).toContain('Electricity Reduction Help');
      expect(fixture.nativeElement.querySelector('a.click-link').getAttribute('href')).toContain('group__electricity__reduction__calculator');
    });

    it('shows nothing for an unknown field', () => {
      setField('unknownField');
      expect(fieldHeadings()).toEqual([]);
    });

    FIELD_HEADINGS.forEach(({ field, heading }) => {
      it(`shows only the ${field} section when ${field} is focused`, () => {
        setField(field);
        expect(fieldHeadings()).toEqual([heading]);
      });
    });

    it('shows the operating hours range table only for operatingHours', () => {
      setField('electricityCost');
      expect(fixture.nativeElement.querySelector('table')).toBeNull();
      setField('operatingHours');
      expect(fixture.nativeElement.querySelector('table').textContent).toContain('8760 hrs/yr');
    });
  });
});
