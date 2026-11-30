import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { DedicatedStorageHelpComponent } from './dedicated-storage-help.component';

const FIELD_HEADINGS: Array<{ field: string, heading: string }> = [
  { field: 'lengthOfDemand', heading: 'Length of Demand' },
  { field: 'airFlowRequirement', heading: 'Air Flow Demand' },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure' },
  { field: 'initialTankPressure', heading: 'Initial Tank Pressure' },
  { field: 'finalTankPressure', heading: 'Final Tank Pressure' },
];

describe('DedicatedStorageHelpComponent', () => {
  let fixture: ComponentFixture<DedicatedStorageHelpComponent>;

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
      declarations: [DedicatedStorageHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(DedicatedStorageHelpComponent);
  });

  describe('template visibility', () => {
    FIELD_HEADINGS.forEach(({ field, heading }) => {
      it(`shows the method summary and only the ${field} help`, () => {
        render(field);
        expect(headings()).toEqual(['Dedicated Storage', heading]);
      });
    });

    it('shows only the method summary for an unknown field', () => {
      render('default');
      expect(headings()).toEqual(['Dedicated Storage']);
    });

    it('always shows the docs link', () => {
      render('default');
      const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a.click-link');
      expect(link.textContent).toContain('How is Receiver Tank Sizing calculated?');
    });
  });
});
