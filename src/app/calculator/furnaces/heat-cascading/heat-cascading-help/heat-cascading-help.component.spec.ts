import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { HeatCascadingHelpComponent } from './heat-cascading-help.component';
import { HeatCascadingService } from '../heat-cascading.service';
import { Settings } from '../../../../shared/models/settings';

// currentField value -> heading text that identifies its help block.
const HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['materialTypeId', 'Fuel'],
  ['utilityType', 'Utility Type'],
  ['materialTypeIdModal', 'Fuel'],
  ['operationHours', 'Annual Operating Hours'],
  ['availableHeat', 'Available Heat'],
  ['firingRate', 'Heat Input (Firing) Rate - Average'],
  ['exhaustTemperature', '(Hot) Process Exhaust Gas Temperature'],
  ['exhaustO2', '% Oxygen in Process Exhaust'],
  ['excessAir', '% Excess Air for Primary Process'],
  ['combAirTemperature', 'Combustion Air Temperature to Burners'],
  ['fuelCost', 'Fuel Cost'],
  ['fuelHV', 'Fuel Heating Value'],
  ['flueGasO2', 'O'],
];

describe('HeatCascadingHelpComponent', () => {
  let component: HeatCascadingHelpComponent;
  let fixture: ComponentFixture<HeatCascadingHelpComponent>;
  let currentField: BehaviorSubject<string>;

  // The last .my-2 block is the always-present docs link; field blocks are the ones before it.
  function getFieldHelpBlocks(): Array<HTMLElement> {
    const blocks: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'));
    return blocks.slice(0, blocks.length - 1);
  }

  function headingText(block: HTMLElement): string {
    return block.querySelector('h6').childNodes[0].textContent.trim();
  }

  function render(field: string): void {
    currentField.next(field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    currentField = new BehaviorSubject<string>(undefined);
    const serviceStub: Partial<HeatCascadingService> = { currentField: currentField };

    await TestBed.configureTestingModule({
      declarations: [HeatCascadingHelpComponent],
      providers: [{ provide: HeatCascadingService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(HeatCascadingHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('tracks the current field from the service', () => {
      currentField.next('fuelCost');
      expect(component.currentField).toBe('fuelCost');
    });
  });

  describe('template visibility', () => {
    it('shows only the intro and docs link when no field is focused', () => {
      render(undefined);
      expect(getFieldHelpBlocks().length).toBe(0);
      expect(fixture.nativeElement.querySelector('.help-info > hr')).toBeNull();
      expect(fixture.nativeElement.querySelector('.help-info h5').textContent).toContain('Heat Cascading from High Temperature Process');
      expect(fixture.nativeElement.querySelector('a.pl-1').textContent).toContain('How are');
    });

    it('shows no field block for an unknown field', () => {
      render('secOpHours');
      expect(getFieldHelpBlocks().length).toBe(0);
    });

    it('shows the divider when a field is focused', () => {
      render('fuelCost');
      expect(fixture.nativeElement.querySelector('.help-info > hr')).not.toBeNull();
    });

    HELP_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the "${heading}" block for ${field}`, () => {
        render(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(headingText(blocks[0])).toBe(heading);
      });
    });

    it('distinguishes the modal fuel help from the form fuel help', () => {
      render('materialTypeIdModal');
      expect(getFieldHelpBlocks()[0].textContent).toContain('Custom Materials');
      render('materialTypeId');
      expect(getFieldHelpBlocks()[0].textContent).not.toContain('Custom Materials');
    });

    it('shows the flue gas O2 range table', () => {
      render('flueGasO2');
      expect(getFieldHelpBlocks()[0].textContent).toContain('21%');
    });

    it('shows the operating hours range table', () => {
      render('operationHours');
      expect(getFieldHelpBlocks()[0].textContent).toContain('8760 hrs/yr');
    });
  });

  describe('destroy', () => {
    it('stops tracking the current field after destroy', () => {
      render('fuelCost');
      fixture.destroy();
      currentField.next('fuelHV');
      expect(component.currentField).toBe('fuelCost');
    });
  });
});
