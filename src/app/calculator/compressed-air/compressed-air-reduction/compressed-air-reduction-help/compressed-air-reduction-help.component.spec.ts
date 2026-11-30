import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CompressedAirReductionHelpComponent } from './compressed-air-reduction-help.component';
import { Settings } from '../../../../shared/models/settings';

// currentField value -> heading text that identifies its help block.
const HELP_HEADINGS: Array<[field: string, heading: string]> = [
  ['operationHours', 'Annual Operating Hours'],
  ['compressedAirCost', 'Compressed Air Cost'],
  ['utilityType', 'Utility Type'],
  ['utilityCost', 'Utility Cost'],
  ['measurementMethod', 'Method of Measurement'],
  ['meterReading', 'Meter Reading (CFM)'],
  ['numberOfUnits', 'Number of Units'],
  ['fillTime', 'Bag Fill Time (seconds)'],
  ['height', 'Height of Bag'],
  ['diameter', 'Diameter of Bag'],
  ['nozzleType', 'Nozzle Type'],
  ['supplyPressure', 'Supply Pressure (psig or barg)'],
  ['numberOfNozzles', 'Number of Nozzles'],
  ['consumption', 'Consumption (CFM or m/min)'],
  ['compressorControl', 'Trim Compressor Control'],
  ['compressorSpecificPowerControl', 'Compressor Type'],
];

describe('CompressedAirReductionHelpComponent', () => {
  let fixture: ComponentFixture<CompressedAirReductionHelpComponent>;

  // The intro block and the docs link block are always present; field blocks are the ones in between.
  function getFieldHelpBlocks(): Array<HTMLElement> {
    const blocks: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2'));
    return blocks.slice(1, blocks.length - 1);
  }

  function headingText(block: HTMLElement): string {
    return block.querySelector('h6').childNodes[0].textContent.trim();
  }

  function render(currentField: string, unitsOfMeasure: string = 'Imperial'): void {
    fixture.componentRef.setInput('settings', { unitsOfMeasure: unitsOfMeasure } as Settings);
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CompressedAirReductionHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(CompressedAirReductionHelpComponent);
  });

  describe('template visibility', () => {
    it('shows only the intro and docs link when no field is focused', () => {
      render(undefined);
      expect(getFieldHelpBlocks().length).toBe(0);
      expect(fixture.nativeElement.querySelector('.help-info h5').textContent).toContain('Compressed Air Reduction Help');
      expect(fixture.nativeElement.querySelector('a.click-link').textContent).toContain('How is Compressed Air Reduction calculated?');
    });

    it('shows no field block for an unknown field', () => {
      render('electricityCost');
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

    it('shows the imperial compressed air cost unit', () => {
      render('compressedAirCost', 'Imperial');
      const text = getFieldHelpBlocks()[0].textContent;
      expect(text).toContain('$/scf');
      expect(text).not.toContain('$/m3');
    });

    it('shows the metric compressed air cost unit', () => {
      render('compressedAirCost', 'Metric');
      const text = getFieldHelpBlocks()[0].textContent;
      expect(text).toContain('$/m3');
      expect(text).not.toContain('$/scf');
    });

    it('shows neither compressed air cost unit for another unit system', () => {
      render('compressedAirCost', 'Other');
      const text = getFieldHelpBlocks()[0].textContent;
      expect(text).not.toContain('$/scf');
      expect(text).not.toContain('$/m3');
    });

    it('shows the compressor control adjustment table', () => {
      render('compressorControl');
      const cells = Array.from(getFieldHelpBlocks()[0].querySelectorAll('td')).map((cell: HTMLElement) => cell.textContent.trim());
      expect(cells.length).toBe(22);
      expect(cells[0]).toBe('Screw Compressor - Inlet Modulation');
      expect(cells[1]).toBe('30%');
    });

    it('shows the compressor specific power table', () => {
      render('compressorSpecificPowerControl');
      const cells = Array.from(getFieldHelpBlocks()[0].querySelectorAll('td')).map((cell: HTMLElement) => cell.textContent.trim());
      expect(cells).toEqual(['Reciprocating', '16', 'Rotary Screw (Lubricant-Injected)', '20', 'Rotary Screw (Lubricant-Free)', '23', 'Centrifugal', '21']);
    });
  });
});
