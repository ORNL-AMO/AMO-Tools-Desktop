import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { SsmtRollupComponent } from './ssmt-rollup.component';
import { SsmtReportRollupService } from '../ssmt-report-rollup.service';
import { ReportRollupService } from '../report-rollup.service';
import { SsmtResultsData } from '../report-rollup-models';
import { SsmtService } from '../../ssmt/ssmt.service';
import { BoilerService } from '../../ssmt/boiler/boiler.service';
import { HeaderService } from '../../ssmt/header/header.service';
import { TurbineService } from '../../ssmt/turbine/turbine.service';
import { OperationsService } from '../../ssmt/operations/operations.service';
import { SteamService } from '../../calculator/steam/steam.service';
import { ConvertSteamService } from '../../calculator/steam/convert-steam.service';
import { AssessmentCo2SavingsService } from '../../shared/assessment-co2-savings/assessment-co2-savings.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { Settings } from '../../shared/models/settings';

function makeResult(baselineCost: number, modificationCost: number, implementationCosts: number): SsmtResultsData {
  return {
    name: 'Steam assessment',
    modName: 'Boiler economizer',
    baselineResults: { operationsOutput: { totalOperatingCost: baselineCost, boilerFuelUsage: 100 } },
    modificationResults: { operationsOutput: { totalOperatingCost: modificationCost, boilerFuelUsage: 90 } },
    modification: { operatingCosts: { implementationCosts } },
  } as SsmtResultsData;
}

describe('SsmtRollupComponent', () => {
  let component: SsmtRollupComponent;
  let rollupService: { selectedSsmtResults: Array<SsmtResultsData> };

  beforeEach(() => {
    rollupService = { selectedSsmtResults: [] };
    const settings = { currency: '$', steamRollupUnit: 'MMBtu' } as Settings;
    TestBed.configureTestingModule({
      declarations: [SsmtRollupComponent],
      providers: [
        SsmtService,
        { provide: SsmtReportRollupService, useValue: rollupService },
        { provide: ReportRollupService, useValue: { settings: new BehaviorSubject<Settings>(settings) } },
        { provide: Router, useValue: {} },
        { provide: SteamService, useValue: {} },
        { provide: AssessmentCo2SavingsService, useValue: {} },
        { provide: ConvertSteamService, useValue: {} },
        { provide: BoilerService, useValue: {} },
        { provide: HeaderService, useValue: {} },
        { provide: TurbineService, useValue: {} },
        { provide: OperationsService, useValue: {} },
        { provide: ConvertUnitsService, useValue: {} },
      ],
    }).overrideTemplate(SsmtRollupComponent, '');
    component = TestBed.createComponent(SsmtRollupComponent).componentInstance;
  });

  it('shows payback in months from implementation cost and annual savings in dollars', () => {
    rollupService.selectedSsmtResults = [makeResult(25205190, 25048414, 500000)];
    component.ngOnInit();
    expect(component.rollupSummaryTableData[0].implementationCosts).toBe(500000);
    expect(component.rollupSummaryTableData[0].payBackPeriod).toBeCloseTo(38.27, 2);
  });

  it('shows zero payback when there are no annual savings', () => {
    rollupService.selectedSsmtResults = [makeResult(25205190, 25205190, 500000)];
    component.ngOnInit();
    expect(component.rollupSummaryTableData[0].payBackPeriod).toBe(0);
  });
});
