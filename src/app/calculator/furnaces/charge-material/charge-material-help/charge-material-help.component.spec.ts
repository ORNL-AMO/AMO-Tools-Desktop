import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ChargeMaterialHelpComponent } from './charge-material-help.component';
import { ChargeMaterialService } from '../charge-material.service';
import { Settings } from '../../../../shared/models/settings';

// currentField value -> heading text that identifies its help block.
const HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['operationHours', 'Annual Operating Hours'],
  ['fuelCost', 'Fuel Cost'],
  ['energySourceType', 'Energy Source'],
  ['chargeMaterialType', 'Charge Material Type'],
  ['materialName', 'Material Name'],
  ['materialSpecificHeatOfSolidMaterial', 'Average Specific Heat of Solid'],
  ['materialLatentHeatOfFusion', 'Latent Heat of Fusion'],
  ['materialHeatOfLiquid', 'Average Specific Heat of Molten Material'],
  ['materialMeltingPoint', 'Melting Point'],
  ['waterContentAsCharged', 'Water Content (Charged)'],
  ['waterContentAsDischarged', 'Water Content (Discharged)'],
  ['percentChargeMelted', 'Charge Melted'],
  ['percentChargeReacted', 'Charge Reacted'],
  ['waterVaporDischargeTemperature', 'Water Vapor Discharge Temperature'],
  ['chargeMaterialDischargeTemperature', 'Charge Outlet Temperature'],
  ['additionalHeatRequired', 'Additional Heat Required'],
  ['materialSpecificHeatLiquid', 'Specific Heat of the Liquid'],
  ['materialVaporizingTemperature', 'Vaporizing Temperature of Liquid'],
  ['materialLatentHeat', 'Latent Heat of Vaporization'],
  ['materialSpecificHeatVapor', 'Specific Heat of Vapor'],
  ['liquidVaporized', 'Charge Vaporized'],
  ['liquidReacted', 'Charge Reacted (% of Charge)'],
  ['materialSpecificHeat', 'Specific Heat of Gas'],
  ['vaporInGas', 'Vapor in Gas Mixture'],
  ['specificHeatOfVapor', 'Specific Heat of Vapor'],
  ['gasReacted', 'Charge Reacted'],
  ['initialTemperature', 'Charge Inlet Temperature'],
  ['dischargeTemperature', 'Charge Outlet Temperature'],
  ['heatOfReaction', 'Heat of Reaction'],
  ['endothermicOrExothermic', 'Type of Reaction (Exothermic/Endothermic)'],
  ['feedRate', 'Charge Feed Rate'],
];

// The three "How is ... calculated?" docs link blocks are always rendered at the end.
const DOCS_LINK_BLOCKS = 3;

describe('ChargeMaterialHelpComponent', () => {
  let fixture: ComponentFixture<ChargeMaterialHelpComponent>;
  let component: ChargeMaterialHelpComponent;
  let serviceMock: Partial<ChargeMaterialService>;

  function blocks(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'));
  }

  // Field blocks come after the suggestions block (if shown) and before the docs link blocks.
  function fieldBlocks(): HTMLElement[] {
    const all = blocks();
    return all.slice(0, all.length - DOCS_LINK_BLOCKS).filter(b => !b.querySelector('ul'));
  }

  function headingText(block: HTMLElement): string {
    return block.querySelector('h6').childNodes[0].textContent.trim();
  }

  function render(currentField: string): void {
    serviceMock.currentField.next(currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = { currentField: new BehaviorSubject<string>('default') };
    await TestBed.configureTestingModule({
      declarations: [ChargeMaterialHelpComponent],
      providers: [{ provide: ChargeMaterialService, useValue: serviceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(ChargeMaterialHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
  });

  describe('initialization', () => {
    it('subscribes to the current field', () => {
      render('feedRate');
      expect(component.currentField).toBe('feedRate');
    });
  });

  describe('template visibility: field help', () => {
    it('shows no field block for the default field', () => {
      render('default');
      expect(fieldBlocks().length).toBe(0);
      expect(blocks().length).toBe(DOCS_LINK_BLOCKS);
    });

    it('shows no field block for an unknown field', () => {
      render('unknownField');
      expect(fieldBlocks().length).toBe(0);
    });

    HELP_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the "${heading}" block for ${field}`, () => {
        render(field);
        const shown = fieldBlocks();
        expect(shown.length).toBe(1);
        expect(headingText(shown[0])).toBe(heading);
      });
    });

    it('switches blocks when the current field changes', () => {
      render('feedRate');
      expect(headingText(fieldBlocks()[0])).toBe('Charge Feed Rate');
      render('vaporInGas');
      expect(fieldBlocks().length).toBe(1);
      expect(headingText(fieldBlocks()[0])).toBe('Vapor in Gas Mixture');
    });
  });

  describe('template visibility: savings suggestions', () => {
    beforeEach(() => render('default'));

    it('is collapsed by default', () => {
      expect(fixture.nativeElement.querySelector('.help-info ul')).toBeNull();
      expect(fixture.nativeElement.querySelector('label .fa-chevron-right')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('label .fa-chevron-down')).toBeNull();
    });

    it('expands when toggled and collapses again', () => {
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.help-info ul li').length).toBe(5);
      expect(fixture.nativeElement.querySelector('label .fa-chevron-down')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('label .fa-chevron-right')).toBeNull();

      component.toggleSuggestions();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.help-info ul')).toBeNull();
      expect(fixture.nativeElement.querySelector('label .fa-chevron-right')).not.toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops following the current field after destroy', () => {
      render('feedRate');
      fixture.destroy();
      serviceMock.currentField.next('vaporInGas');
      expect(component.currentField).toBe('feedRate');
    });
  });
});
