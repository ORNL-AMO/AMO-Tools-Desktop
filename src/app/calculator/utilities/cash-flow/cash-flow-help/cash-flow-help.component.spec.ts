import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CashFlowHelpComponent } from './cash-flow-help.component';

const HELP_SECTIONS: Array<{ field: string, title: string }> = [
  { field: 'lifeYears', title: 'Lifetime' },
  { field: 'energySavings', title: 'Annual Energy Savings' },
  { field: 'salvageInput', title: 'Salvage' },
  { field: 'installationCost', title: 'Installation Cost' },
  { field: 'operationCost', title: 'Annual Operation Cost' },
  { field: 'otherCost', title: 'Other Annual Cost' },
  { field: 'otherSavings', title: 'Other Annual Savings' },
  { field: 'junkCost', title: 'Disposal' },
  { field: 'discountRate', title: 'Discount Rate' },
  { field: 'cashFlowData', title: 'Advanced Cash Flows' },
];

function getRenderedSections(element: HTMLElement): Array<HTMLElement> {
  return Array.from(element.querySelectorAll('.help-info > div.my-2'));
}

describe('CashFlowHelpComponent', () => {
  let component: CashFlowHelpComponent;
  let fixture: ComponentFixture<CashFlowHelpComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CashFlowHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CashFlowHelpComponent);
    component = fixture.componentInstance;
  });

  describe('initialization', () => {
    it('creates the component', () => {
      fixture.detectChanges();
      expect(component).toBeTruthy();
    });

    it('always renders the help header', () => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('h5').textContent).toContain('Cash Flow Help');
    });
  });

  describe('template visibility', () => {
    HELP_SECTIONS.forEach(section => {
      it(`shows only the ${section.title} help when currentField is ${section.field}`, () => {
        fixture.componentRef.setInput('currentField', section.field);
        fixture.detectChanges();
        const rendered = getRenderedSections(fixture.nativeElement);
        expect(rendered.length).toBe(1);
        expect(rendered[0].querySelector('h6').firstChild.textContent.trim()).toBe(section.title);
      });
    });

    it('shows no field help when currentField matches no section', () => {
      fixture.componentRef.setInput('currentField', 'unknownField');
      fixture.detectChanges();
      expect(getRenderedSections(fixture.nativeElement).length).toBe(0);
    });

    it('swaps the shown section when currentField changes', () => {
      fixture.componentRef.setInput('currentField', 'lifeYears');
      fixture.detectChanges();
      fixture.componentRef.setInput('currentField', 'discountRate');
      fixture.detectChanges();
      const rendered = getRenderedSections(fixture.nativeElement);
      expect(rendered.length).toBe(1);
      expect(rendered[0].querySelector('h6').firstChild.textContent.trim()).toBe('Discount Rate');
    });
  });
});
