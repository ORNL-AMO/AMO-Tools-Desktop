import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FixtureResultsComponent } from './fixture-results.component';
import { FixtureService } from '../fixture.service';
import { FixtureLossOutput } from '../../../../shared/models/phast/losses/fixtureLoss';
import { Settings } from '../../../../shared/models/settings';
import { SharedPipesModule } from '../../../../shared/shared-pipes/shared-pipes.module';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const EMPTY = '— —';

function makeOutput(overrides: Partial<FixtureLossOutput> = {}): FixtureLossOutput {
  return {
    baseline: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: [] },
    modification: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: [] },
    energyUnit: 'MMBtu',
    fuelSavings: 0,
    costSavings: 0,
    ...overrides,
  };
}

function makeFilledOutput(): FixtureLossOutput {
  return makeOutput({
    baseline: { totalFuelUse: 12345, grossLoss: 12.3, totalFuelCost: 1500.5, losses: [] },
    modification: { totalFuelUse: 10000, grossLoss: 9.87, totalFuelCost: 1200.25, losses: [] },
    fuelSavings: 2345,
    costSavings: 300.25,
  });
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('FixtureResultsComponent', () => {
  let component: FixtureResultsComponent;
  let fixture: ComponentFixture<FixtureResultsComponent>;
  let output: BehaviorSubject<FixtureLossOutput>;

  function tables(): Array<HTMLTableElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('table'));
  }

  function groupLabels(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('label.group-label'))
      .map((label: HTMLElement) => normalize(label.textContent));
  }

  function valueCells(table: HTMLTableElement): Array<string> {
    return Array.from(table.querySelectorAll('tr'))
      .map(row => {
        const cells = row.querySelectorAll('td');
        expect(cells.length).toBe(2);
        return normalize(cells[1].textContent);
      });
  }

  function createComponent(modificationExists: boolean): void {
    fixture = TestBed.createComponent(FixtureResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.componentRef.setInput('modificationExists', modificationExists);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    output = new BehaviorSubject<FixtureLossOutput>(makeOutput());
    const fixtureServiceMock: Partial<FixtureService> = { output };

    await TestBed.configureTestingModule({
      imports: [SharedPipesModule],
      declarations: [FixtureResultsComponent],
      providers: [
        { provide: FixtureService, useValue: fixtureServiceMock },
        ConvertUnitsService,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('reads the output from the service', () => {
      createComponent(false);
      expect(component.output).toEqual(makeOutput());
    });
  });

  describe('modification sections', () => {
    it('shows only the baseline table when no modification exists', () => {
      createComponent(false);
      expect(groupLabels()).toEqual(['Baseline Results']);
      expect(tables().length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(1);
    });

    it('shows modification and savings tables when a modification exists', () => {
      createComponent(true);
      expect(groupLabels()).toEqual(['Baseline Results', 'Modification Results', 'Savings']);
      expect(tables().length).toBe(3);
      expect(fixture.nativeElement.querySelectorAll('app-exportable-results-table').length).toBe(3);
    });

    it('hides the modification sections when modificationExists becomes false', () => {
      createComponent(true);
      fixture.componentRef.setInput('modificationExists', false);
      fixture.detectChanges();
      expect(tables().length).toBe(1);
    });
  });

  describe('result values', () => {
    it('shows dashes for every zero result', () => {
      createComponent(true);
      expect(valueCells(tables()[0])).toEqual([EMPTY, EMPTY, EMPTY]);
      expect(valueCells(tables()[1])).toEqual([EMPTY, EMPTY, EMPTY]);
      expect(valueCells(tables()[2])).toEqual([EMPTY, EMPTY]);
    });

    it('shows formatted baseline values with energy units', () => {
      output.next(makeFilledOutput());
      createComponent(true);
      expect(valueCells(tables()[0])).toEqual(['12,345 MMBtu/yr', '$1,500.50', '12.3 MMBtu/hr']);
    });

    it('shows formatted modification values with energy units', () => {
      output.next(makeFilledOutput());
      createComponent(true);
      expect(valueCells(tables()[1])).toEqual(['10,000 MMBtu/yr', '$1,200.25', '9.87 MMBtu/hr']);
    });

    it('shows formatted savings values', () => {
      output.next(makeFilledOutput());
      createComponent(true);
      expect(valueCells(tables()[2])).toEqual(['2,345 MMBtu/yr', '$300.25']);
    });

    it('updates when the service emits new output', () => {
      createComponent(false);
      output.next(makeFilledOutput());
      fixture.detectChanges();
      expect(valueCells(tables()[0])).toEqual(['12,345 MMBtu/yr', '$1,500.50', '12.3 MMBtu/hr']);
    });
  });

  describe('copy tables', () => {
    it('updates the table strings from the rendered tables', () => {
      output.next(makeFilledOutput());
      createComponent(true);
      component.updateTable0String();
      component.updateTable1String();
      component.updateTable2String();
      expect(component.table0String).toContain('Fuel Use');
      expect(component.table1String).toContain('Fuel Cost');
      expect(component.table2String).toContain('Annual Cost Savings');
    });
  });

  describe('destroy', () => {
    it('stops following the service output', () => {
      createComponent(false);
      fixture.destroy();
      output.next(makeFilledOutput());
      expect(component.output).toEqual(makeOutput());
    });
  });
});
