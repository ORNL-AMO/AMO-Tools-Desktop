import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NaturalGasReductionHelpComponent } from './natural-gas-reduction-help.component';
import { Settings } from '../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial', energyResultUnit: 'MMBtu' } as Settings;

const FIELD_HEADINGS: Array<[field: string, heading: string]> = [
  ['operatingHours', 'Annual Operating Hours'],
  ['daysPerMonth', 'Days per Month'],
  ['monthsPerYear', 'Months per Year'],
  ['fuelCost', 'Fuel Cost'],
  ['systemEfficiency', 'System Efficiency'],
  ['measurementMethod', 'Method of Measurement'],
  ['flowRate', 'Fuel Flow Rate'],
  ['units', 'Number of Units'],
  ['isNameplate', 'Air Flow Measurement'],
  ['areaOfDuct', 'Area of Duct'],
  ['airVelocity', 'Air Velocity'],
  ['airFlow', 'Air Flow Rate'],
  ['airInletTemperature', 'Inlet Temperature'],
  ['airOutletTemperature', 'Outlet Temperature'],
  ['waterFlowRate', 'Water Flow Rate'],
  ['waterInletTemperature', 'Inlet Temperature'],
  ['waterOutletTemperature', 'Outlet Temperature'],
  ['consumption', 'Consumption'],
];

describe('NaturalGasReductionHelpComponent', () => {
  let component: NaturalGasReductionHelpComponent;
  let fixture: ComponentFixture<NaturalGasReductionHelpComponent>;

  function normalize(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
  }

  // The intro block and the docs link are always rendered; field help blocks sit between them.
  function getFieldHelpBlocks(): Array<HTMLElement> {
    const blocks: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2'));
    return blocks.slice(1, blocks.length - 1);
  }

  function getFieldHeading(block: HTMLElement): string {
    return normalize(block.querySelector('h6').childNodes[0].textContent);
  }

  function setCurrentField(field: string): void {
    fixture.componentRef.setInput('currentField', field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [NaturalGasReductionHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(NaturalGasReductionHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('always renders the intro and the docs link', () => {
      expect(fixture.nativeElement.textContent).toContain('Natural Gas Reduction Help');
      expect(fixture.nativeElement.querySelector('a.click-link').textContent).toContain('How is Natural Gas Reduction calculated?');
    });
  });

  describe('template visibility', () => {
    it('shows no field help when no field is focused', () => {
      expect(getFieldHelpBlocks().length).toBe(0);
    });

    it('shows no field help for an unrecognized field', () => {
      setCurrentField('notAField');
      expect(getFieldHelpBlocks().length).toBe(0);
    });

    FIELD_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the "${heading}" help for ${field}`, () => {
        setCurrentField(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(getFieldHeading(blocks[0])).toBe(heading);
      });
    });

    it('shows the operating hours range table only for operating hours', () => {
      setCurrentField('operatingHours');
      expect(getFieldHelpBlocks()[0].querySelector('table')).not.toBeNull();
      setCurrentField('fuelCost');
      expect(fixture.nativeElement.querySelector('table')).toBeNull();
    });

    it('distinguishes air and water inlet temperature help', () => {
      setCurrentField('airInletTemperature');
      expect(normalize(getFieldHelpBlocks()[0].textContent)).toContain('incoming air');
      setCurrentField('waterInletTemperature');
      expect(normalize(getFieldHelpBlocks()[0].textContent)).toContain('incoming water');
    });

    it('shows the energy result unit in the fuel cost help', () => {
      setCurrentField('fuelCost');
      expect(normalize(getFieldHelpBlocks()[0].textContent)).toContain('($/MMBtu)');
    });

    it('shows the energy result unit in the consumption help', () => {
      setCurrentField('consumption');
      expect(normalize(getFieldHelpBlocks()[0].textContent)).toContain('energy consumption in MMBtu.');
    });
  });
});
