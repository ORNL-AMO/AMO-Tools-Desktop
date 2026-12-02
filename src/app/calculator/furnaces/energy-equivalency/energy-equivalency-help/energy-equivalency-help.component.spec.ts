import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { EnergyEquivalencyHelpComponent } from './energy-equivalency-help.component';

const FIELD_CASES: Array<{ field: string, title: string, rangeTable: boolean }> = [
  { field: 'fuelFiredEfficiency', title: 'Fuel Fired Efficiency (Electrical)', rangeTable: true },
  { field: 'electricallyHeatedEfficiency', title: 'Electrical Heated Efficiency (Electrical)', rangeTable: true },
  { field: 'fuelFiredHeatInput', title: 'Fuel Fired Heat Input (Electrical)', rangeTable: false },
  { field: 'electricallyHeatedEfficiencyFuel', title: 'Electrically Heated Efficiency (Fuel)', rangeTable: true },
  { field: 'fuelFiredEfficiencyFuel', title: 'Fuel-Fired Efficiency (Fuel)', rangeTable: true },
  { field: 'electricalHeatInput', title: 'Electrical Heat Input (Fuel)', rangeTable: false },
];

describe('EnergyEquivalencyHelpComponent', () => {
  let fixture: ComponentFixture<EnergyEquivalencyHelpComponent>;

  function helpTitles(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2 > h6'))
      .map((h: HTMLElement) => h.childNodes[0].textContent.trim());
  }

  function createComponent(currentField: string) {
    fixture = TestBed.createComponent(EnergyEquivalencyHelpComponent);
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EnergyEquivalencyHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('template visibility: field help', () => {
    it('shows no field help for the default field', () => {
      createComponent('default');
      expect(helpTitles()).toEqual([]);
      expect(fixture.nativeElement.querySelector('table')).toBeNull();
    });

    FIELD_CASES.forEach(({ field, title, rangeTable }) => {
      it(`shows only the ${field} help`, () => {
        createComponent(field);
        expect(helpTitles()).toEqual([title]);
        expect(!!fixture.nativeElement.querySelector('table')).toBe(rangeTable);
      });
    });

    it('switches help when the current field changes', () => {
      createComponent('fuelFiredEfficiency');
      fixture.componentRef.setInput('currentField', 'electricalHeatInput');
      fixture.detectChanges();
      expect(helpTitles()).toEqual(['Electrical Heat Input (Fuel)']);
    });
  });
});
