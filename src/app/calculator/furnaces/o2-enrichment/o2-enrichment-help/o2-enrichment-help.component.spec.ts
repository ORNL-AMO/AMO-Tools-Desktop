import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { O2EnrichmentHelpComponent } from './o2-enrichment-help.component';
import { O2EnrichmentService } from '../o2-enrichment.service';

// currentField value -> heading text that identifies its help block.
const HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['o2CombAir', 'O2 Combustion Air'],
  ['combAirTemp', 'Combustion Air Preheat Temperature'],
  ['o2FlueGas', 'O2 in Flue Gases'],
  ['flueGasTemp', 'Flue Gas Temperature'],
  ['fuelConsumption', 'Fuel Consumption'],
];

describe('O2EnrichmentHelpComponent', () => {
  let component: O2EnrichmentHelpComponent;
  let fixture: ComponentFixture<O2EnrichmentHelpComponent>;
  let currentField: BehaviorSubject<string>;

  // The last .my-2 block is the always-present docs link; field blocks are the ones before it.
  function getFieldHelpBlocks(): Array<HTMLElement> {
    const blocks: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'));
    return blocks.slice(0, blocks.length - 1);
  }

  // Heading text before the first <br>, with the <sub> content joined in.
  function headingText(block: HTMLElement): string {
    const h6 = block.querySelector('h6');
    const nodes = Array.from(h6.childNodes);
    const brIndex = nodes.findIndex(node => node.nodeName === 'BR');
    return nodes.slice(0, brIndex).map(node => node.textContent).join('').replace(/\s+/g, ' ').trim();
  }

  function render(field: string): void {
    currentField.next(field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    currentField = new BehaviorSubject<string>(undefined);
    const serviceStub: Partial<O2EnrichmentService> = { currentField: currentField };

    await TestBed.configureTestingModule({
      declarations: [O2EnrichmentHelpComponent],
      providers: [{ provide: O2EnrichmentService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(O2EnrichmentHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('tracks the current field from the service', () => {
      currentField.next('o2FlueGas');
      expect(component.currentField).toBe('o2FlueGas');
    });
  });

  describe('template visibility', () => {
    it('shows only the intro, note, and docs link when no field is focused', () => {
      render(undefined);
      expect(getFieldHelpBlocks().length).toBe(0);
      expect(fixture.nativeElement.querySelector('.help-info h5').textContent).toContain('Enrichment Help');
      expect(fixture.nativeElement.querySelector('.alert-info').textContent).toContain('hydrocarbon fuels');
      expect(fixture.nativeElement.querySelector('a.pl-1').textContent).toContain('How are');
    });

    it('shows no field block for an unknown field', () => {
      render('operatingHours');
      expect(getFieldHelpBlocks().length).toBe(0);
    });

    HELP_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the "${heading}" block for ${field}`, () => {
        render(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(headingText(blocks[0])).toBe(heading);
      });
    });

    it('shows the minimum combustion air O2 table', () => {
      render('o2CombAir');
      expect(getFieldHelpBlocks()[0].querySelector('table').textContent).toContain('21 %');
    });
  });

  describe('destroy', () => {
    it('stops tracking the current field after destroy', () => {
      render('o2CombAir');
      fixture.destroy();
      currentField.next('flueGasTemp');
      expect(component.currentField).toBe('o2CombAir');
    });
  });
});
