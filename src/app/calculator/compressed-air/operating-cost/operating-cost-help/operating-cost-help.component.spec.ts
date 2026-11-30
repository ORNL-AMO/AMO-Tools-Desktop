import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { OperatingCostHelpComponent } from './operating-cost-help.component';

const SECTIONS: Array<{ field: string, heading: string, cells: Array<string> }> = [
  { field: 'motorBhp', heading: 'Compressor Motor Brake Horse Power', cells: [] },
  { field: 'bhpUnloaded', heading: 'Compressor Motor Brake Horse Power Un-loaded', cells: [] },
  { field: 'annualOperatingHours', heading: 'Annual Operating Hours', cells: ['0 hrs/yr', '8760 hrs/yr'] },
  { field: 'runTimeUnloaded', heading: 'Run-time Un-loaded %', cells: [] },
  { field: 'runTimeLoaded', heading: 'Run-time Loaded %', cells: [] },
  { field: 'efficiencyLoaded', heading: 'Efficiency Loaded', cells: [] },
  { field: 'efficiencyUnloaded', heading: 'Efficiency Un-loaded', cells: [] },
  { field: 'costOfElectricity', heading: 'Electricity Cost', cells: [] },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('OperatingCostHelpComponent', () => {
  let fixture: ComponentFixture<OperatingCostHelpComponent>;

  function fieldSections(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.my-2'))
      .filter((section: HTMLElement) => section.querySelector('h6')) as Array<HTMLElement>;
  }

  function heading(section: HTMLElement): string {
    return normalize(section.querySelector('h6').childNodes[0].textContent);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [OperatingCostHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(OperatingCostHelpComponent);
  });

  it('renders no field section and keeps the docs link without a current field', () => {
    fixture.detectChanges();
    expect(fieldSections().length).toBe(0);
    expect(fixture.nativeElement.querySelector('a.click-link').getAttribute('href')).toContain('group__operating__cost__calculator');
  });

  SECTIONS.forEach(s => {
    it(`renders only the ${s.heading} section for ${s.field}`, () => {
      fixture.componentRef.setInput('currentField', s.field);
      fixture.detectChanges();
      const sections = fieldSections();
      expect(sections.length).toBe(1);
      expect(heading(sections[0])).toBe(s.heading);
      const cells = Array.from(sections[0].querySelectorAll('td')).map((c: HTMLElement) => normalize(c.textContent));
      expect(cells).toEqual(s.cells);
    });
  });
});
