import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { AirCapacityHelpComponent } from './air-capacity-help.component';

const FIELD_HEADINGS: Array<{ field: string, heading: string }> = [
  { field: 'tankSize', heading: 'Receiver Tank Size' },
  { field: 'airPressureIn', heading: 'Air Pressure - High' },
  { field: 'airPressureOut', heading: 'Air Pressure - Low' },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure' },
  { field: 'dischargeTime', heading: 'Discharge Time' },
];

describe('AirCapacityHelpComponent', () => {
  let fixture: ComponentFixture<AirCapacityHelpComponent>;

  function headings(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('h6') as NodeListOf<HTMLElement>)
      .map(h6 => h6.firstChild.textContent.trim());
  }

  function render(currentField: string): void {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AirCapacityHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(AirCapacityHelpComponent);
  });

  describe('template visibility', () => {
    FIELD_HEADINGS.forEach(({ field, heading }) => {
      it(`shows only the ${field} help`, () => {
        render(field);
        expect(headings()).toEqual([heading]);
      });
    });

    it('shows no field help for an unknown field', () => {
      render('default');
      expect(headings()).toEqual([]);
    });

    it('always shows the docs link', () => {
      render('default');
      const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a.click-link');
      expect(link.textContent).toContain('How is Usable Air Capacity calculated?');
      expect(link.getAttribute('href')).toContain('group__receiver__tank__calculator');
    });
  });
});
