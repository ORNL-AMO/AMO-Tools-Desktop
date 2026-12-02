import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { MaterialLossResultComponent } from './material-loss-result.component';
import { ChargeMaterialResult } from '../../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../../shared/models/settings';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

@Pipe({ name: 'sigFigs', standalone: false })
class SigFigsStubPipe implements PipeTransform {
  transform(value: number): string {
    return String(value);
  }
}

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeResult(overrides: Partial<ChargeMaterialResult> = {}): ChargeMaterialResult {
  return {
    heatRequired: 0,
    netHeatLoss: 0,
    endoExoHeat: 0,
    grossLoss: 0,
    fuelUse: 0,
    fuelCost: 0,
    energyUnit: 'MMBtu',
    ...overrides
  };
}

// label text -> result property rendered under it
const RESULT_ROWS: Array<[label: string, key: keyof ChargeMaterialResult]> = [
  ['Heat Required', 'netHeatLoss'],
  ['Reaction Heat', 'endoExoHeat'],
  ['Total Heat Required', 'heatRequired'],
  ['Gross Loss', 'grossLoss'],
];

describe('MaterialLossResultComponent', () => {
  let fixture: ComponentFixture<MaterialLossResultComponent>;

  function valueText(label: string): string {
    const groups: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.form-group'));
    const group = groups.find(g => g.querySelector('label').textContent.trim() === label);
    const values = group.querySelectorAll('div.text-center');
    expect(values.length).toBe(1);
    return values[0].textContent.replace(/\s+/g, ' ').trim();
  }

  function render(result: ChargeMaterialResult): void {
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.componentRef.setInput('lossResult', result);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [MaterialLossResultComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(MaterialLossResultComponent);
  });

  describe('template visibility', () => {
    RESULT_ROWS.forEach(([label, key]) => {
      it(`shows the ${label} value with its unit when non-zero`, () => {
        render(makeResult({ [key]: 12.5 }));
        expect(valueText(label)).toBe('12.5 MMBtu/hr');
      });

      it(`shows dashes for ${label} when zero`, () => {
        render(makeResult());
        expect(valueText(label)).toBe('— —');
      });
    });

    it('updates when a new result is supplied', () => {
      render(makeResult({ grossLoss: 3 }));
      expect(valueText('Gross Loss')).toBe('3 MMBtu/hr');
      render(makeResult({ grossLoss: 0 }));
      expect(valueText('Gross Loss')).toBe('— —');
    });
  });
});
