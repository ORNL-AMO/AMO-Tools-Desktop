import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FeatureFlagService } from '../../../shared/feature-flag.service';
import { PHAST, PhastResults, PhastValid } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { PhastReportRollupService } from '../../../report-rollup/phast-report-rollup.service';
import { ConvertPhastService } from '../../convert-phast.service';
import { PhastResultsService } from '../../phast-results.service';
import { PhastValidService } from '../../phast-valid.service';
import { ExecutiveSummaryService } from '../executive-summary.service';
import { buildSwitchedPhast, EAF_SETTINGS, ELECTRIC_ARC_FURNACE, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../switched-scenarios.fixture';
import { ResultsDataComponent } from './results-data.component';

describe('ResultsDataComponent', () => {
  let component: ResultsDataComponent;
  let phastResultsService: jasmine.SpyObj<PhastResultsService>;
  let convertPhastService: jasmine.SpyObj<ConvertPhastService>;
  let phastValidService: jasmine.SpyObj<PhastValidService>;

  beforeEach(() => {
    // Result categories depend on settings only, so the real ones are used
    const realResultsService = new (PhastResultsService as unknown as new () => PhastResultsService)();
    phastResultsService = jasmine.createSpyObj<PhastResultsService>('PhastResultsService', ['getResults', 'getAnyScenarioResultCategories']);
    phastResultsService.getResults.and.callFake(() => ({ co2EmissionsOutput: {} } as PhastResults));
    phastResultsService.getAnyScenarioResultCategories.and.callFake(settings => realResultsService.getAnyScenarioResultCategories(settings));
    convertPhastService = jasmine.createSpyObj<ConvertPhastService>('ConvertPhastService', ['convertEAFEnergyUsed']);
    convertPhastService.convertEAFEnergyUsed.and.callFake(results => results);
    phastValidService = jasmine.createSpyObj<PhastValidService>('PhastValidService', ['checkValid']);
    phastValidService.checkValid.and.returnValue({ isValid: true } as PhastValid);
    TestBed.configureTestingModule({
      declarations: [ResultsDataComponent],
      providers: [
        { provide: PhastResultsService, useValue: phastResultsService },
        { provide: ConvertPhastService, useValue: convertPhastService },
        { provide: PhastValidService, useValue: phastValidService },
        { provide: ExecutiveSummaryService, useValue: {} },
        { provide: PhastReportRollupService, useValue: {} },
        { provide: FeatureFlagService, useValue: { showOperationalImpacts: signal(true) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(ResultsDataComponent).componentInstance;
  });

  function initReport(settings: Settings, phast: PHAST): void {
    component.settings = settings;
    component.phast = phast;
    component.inReport = true;
    component.getResults();
  }

  it('calculates and validates each modification with its own energy source', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);

    initReport(FUEL_FIRED_SETTINGS, phast);

    const modificationPhast = phast.modifications[0].phast;
    const modificationSettings = phastResultsService.getResults.calls.allArgs().find(([scenario]) => scenario === modificationPhast)[1];
    expect(modificationSettings).toEqual(jasmine.objectContaining(ELECTRIC_INFRARED));
    expect(phastValidService.checkValid).toHaveBeenCalledWith(modificationPhast, modificationSettings);
    expect(component.modificationResults.length).toBe(1);
  });

  it('shows result rows any scenario uses', () => {
    initReport(FUEL_FIRED_SETTINGS, buildSwitchedPhast(ELECTRIC_ARC_FURNACE));

    expect(component.showResultsCats.showFlueGas).toBeTrue();
    expect(component.showResultsCats.showSlag).toBeTrue();
    expect(component.showEafElectricalDelivered).toBeTrue();
    expect(component.showStandardElectricalDelivered).toBeFalse();
    expect(component.modificationIsEaf).toEqual([true]);
  });

  it('converts EAF energy only for scenarios that are EAF', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);

    initReport(EAF_SETTINGS, phast);

    expect(convertPhastService.convertEAFEnergyUsed).toHaveBeenCalledTimes(1);
    expect(component.showEafElectricalDelivered).toBeTrue();
    expect(component.showStandardElectricalDelivered).toBeTrue();
    expect(component.baselineIsEaf).toBeTrue();
    expect(component.modificationIsEaf).toEqual([false]);
  });

  it('marks the single modification of an EAF assessment as EAF outside the report', () => {
    const phast = buildSwitchedPhast();
    component.settings = EAF_SETTINGS;
    component.phast = phast;
    component.modification = { id: 'mod', phast: { name: 'Mod', losses: {} } as PHAST };

    component.getResults();

    expect(component.modificationIsEaf).toEqual([true]);
  });
});
