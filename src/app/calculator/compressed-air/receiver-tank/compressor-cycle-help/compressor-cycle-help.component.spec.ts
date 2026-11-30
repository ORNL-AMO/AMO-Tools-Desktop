import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CompressorCycleHelpComponent } from './compressor-cycle-help.component';

const FIELD_HEADINGS: Array<{ field: string, heading: string }> = [
  { field: 'loadTime', heading: 'Load Time' },
  { field: 'unloadTime', heading: 'Unload Time' },
  { field: 'compressorCapacity', heading: 'Compressor Capacity' },
  { field: 'fullLoadPressure', heading: 'Full Load or cut-in pressure' },
  { field: 'unloadPressure', heading: 'Unload or cut-out pressure' },
];

describe('CompressorCycleHelpComponent', () => {
  let fixture: ComponentFixture<CompressorCycleHelpComponent>;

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
      declarations: [CompressorCycleHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(CompressorCycleHelpComponent);
  });

  describe('template visibility', () => {
    FIELD_HEADINGS.forEach(({ field, heading }) => {
      it(`shows the method summary and only the ${field} help`, () => {
        render(field);
        expect(headings()).toEqual(['Compressor Cycle', heading]);
      });
    });

    it('shows only the method summary for an unknown field', () => {
      render('default');
      expect(headings()).toEqual(['Compressor Cycle']);
    });
  });
});
