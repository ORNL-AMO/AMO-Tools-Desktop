import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ChargeMaterialResultsComponent } from './charge-material-results.component';
import { ChargeMaterialService } from '../charge-material.service';
import { ChargeMaterialOutput } from '../../../../shared/models/phast/losses/chargeMaterial';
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

function makeOutput(overrides: Partial<ChargeMaterialOutput> = {}): ChargeMaterialOutput {
  return {
    baseline: { totalFuelCost: 0, totalFuelUse: 0, grossLoss: 0, losses: [] },
    modification: { totalFuelCost: 0, totalFuelUse: 0, grossLoss: 0, losses: [] },
    fuelSavings: 0,
    costSavings: 0,
    energyUnit: 'MMBtu',
    ...overrides
  };
}

function makeFilledOutput(): ChargeMaterialOutput {
  return makeOutput({
    baseline: { totalFuelCost: 2000, totalFuelUse: 1500, grossLoss: 4.5, losses: [] },
    modification: { totalFuelCost: 1000, totalFuelUse: 700, grossLoss: 2.5, losses: [] },
    fuelSavings: 800,
    costSavings: 1000,
  });
}

describe('ChargeMaterialResultsComponent', () => {
  let fixture: ComponentFixture<ChargeMaterialResultsComponent>;
  let component: ChargeMaterialResultsComponent;
  let serviceMock: Partial<ChargeMaterialService>;

  function tables(): HTMLTableElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function cellText(table: HTMLTableElement, label: string): string {
    const rows: HTMLTableRowElement[] = Array.from(table.querySelectorAll('tr'));
    const row = rows.find(r => r.querySelector('td').textContent.trim() === label);
    const cells = row.querySelectorAll('td');
    expect(cells.length).toBe(2);
    return cells[1].textContent.replace(/\s+/g, ' ').trim();
  }

  function groupLabels(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label')).map((l: HTMLElement) => l.textContent.trim());
  }

  function render(modificationExists: boolean, output: ChargeMaterialOutput): void {
    serviceMock.output.next(output);
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = { output: new BehaviorSubject<ChargeMaterialOutput>(makeOutput()) };
    await TestBed.configureTestingModule({
      declarations: [ChargeMaterialResultsComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      providers: [{ provide: ChargeMaterialService, useValue: serviceMock }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(ChargeMaterialResultsComponent);
    component = fixture.componentInstance;
  });

  describe('initialization', () => {
    it('subscribes to the service output', () => {
      const output = makeFilledOutput();
      render(false, output);
      expect(component.output).toBe(output);
    });
  });

  describe('template visibility: modification sections', () => {
    it('shows only the baseline table when no modification exists', () => {
      render(false, makeFilledOutput());
      expect(groupLabels()).toEqual(['Baseline Results']);
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows baseline, modification and savings tables when a modification exists', () => {
      render(true, makeFilledOutput());
      expect(groupLabels()).toEqual(['Baseline Results', 'Modification Results', 'Savings']);
      expect(tables().length).toBe(3);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });
  });

  describe('template visibility: values vs dashes', () => {
    it('renders filled values with units', () => {
      render(true, makeFilledOutput());
      const [baseline, modification, savings] = tables();
      expect(cellText(baseline, 'Fuel Use')).toBe('1,500 MMBtu/yr');
      expect(cellText(baseline, 'Fuel Cost')).toBe('$2,000.00');
      expect(cellText(baseline, 'Gross Loss')).toBe('4.5 MMBtu/hr');
      expect(cellText(modification, 'Fuel Use')).toBe('700 MMBtu/yr');
      expect(cellText(modification, 'Fuel Cost')).toBe('$1,000.00');
      expect(cellText(modification, 'Gross Loss')).toBe('2.5 MMBtu/hr');
      expect(cellText(savings, 'Fuel Savings')).toBe('800 MMBtu/yr');
      expect(cellText(savings, 'Annual Cost Savings')).toBe('$1,000.00');
    });

    it('renders dashes for zero values', () => {
      render(true, makeOutput());
      const [baseline, modification, savings] = tables();
      ['Fuel Use', 'Fuel Cost', 'Gross Loss'].forEach(label => {
        expect(cellText(baseline, label)).toBe('— —');
        expect(cellText(modification, label)).toBe('— —');
      });
      expect(cellText(savings, 'Fuel Savings')).toBe('— —');
      expect(cellText(savings, 'Annual Cost Savings')).toBe('— —');
    });

    it('updates when the service emits new output', () => {
      render(true, makeOutput());
      expect(cellText(tables()[0], 'Fuel Use')).toBe('— —');
      serviceMock.output.next(makeFilledOutput());
      fixture.detectChanges();
      expect(cellText(tables()[0], 'Fuel Use')).toBe('1,500 MMBtu/yr');
    });
  });

  describe('destroy', () => {
    it('stops receiving output after destroy', () => {
      const first = makeOutput();
      render(false, first);
      fixture.destroy();
      serviceMock.output.next(makeFilledOutput());
      expect(component.output).toBe(first);
    });
  });
});
