import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { EnergyUseHelpComponent } from './energy-use-help.component';

// currentField value -> heading text that identifies its help block
const HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['gasType', 'Gas Type'],
  ['orificeDiameter', 'Orifice Diameter'],
  ['insidePipeDiameter', 'Inside Pipe Diameter'],
  ['orificePressureDrop', 'Orifice Pressure Drop'],
  ['operatingTime', 'Operating Time'],
  ['sectionType', 'Orifice Type'],
  ['gasTemperature', 'Gas Temperature'],
  ['gasPressure', 'Gas Pressure'],
  ['dischargeCoefficient', 'Discharge Coefficient'],
  ['gasHeatingValue', 'Gas Heating Value - HHV'],
  ['specificGravity', 'Specific Gravity'],
];

describe('EnergyUseHelpComponent', () => {
  let component: EnergyUseHelpComponent;
  let fixture: ComponentFixture<EnergyUseHelpComponent>;

  function getFieldHelpBlocks(): Array<HTMLElement> {
    // the always-visible docs link block has no h6 heading
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'))
      .filter((block: HTMLElement) => block.querySelector('h6') !== null) as Array<HTMLElement>;
  }

  it('always shows the docs link', () => {
    expect(fixture.nativeElement.querySelector('.help-info a[target="_blank"]')).not.toBeNull();
  });

  function showField(field: string): void {
    fixture.componentRef.setInput('currentField', field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EnergyUseHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(EnergyUseHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      expect(component).toBeTruthy();
    });
  });

  describe('template visibility', () => {
    it('shows no field help block when no field is focused', () => {
      expect(getFieldHelpBlocks().length).toBe(0);
    });

    it('shows no field help block for the default field', () => {
      showField('default');
      expect(getFieldHelpBlocks().length).toBe(0);
    });

    HELP_HEADINGS.forEach(([field, heading]) => {
      it(`shows only the ${field} help block when ${field} is focused`, () => {
        showField(field);
        const blocks = getFieldHelpBlocks();
        expect(blocks.length).toBe(1);
        expect(blocks[0].querySelector('h6').textContent).toContain(heading);
      });
    });

    it('swaps the help block when the focused field changes', () => {
      showField('gasType');
      showField('gasPressure');
      const blocks = getFieldHelpBlocks();
      expect(blocks.length).toBe(1);
      expect(blocks[0].querySelector('h6').textContent).toContain('Gas Pressure');
    });
  });
});
