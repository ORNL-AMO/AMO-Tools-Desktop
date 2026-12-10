import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FeatureFlagService } from '../../../shared/feature-flag.service';
import { SharedPipesModule } from '../../../shared/shared-pipes/shared-pipes.module';
import { ExecutiveSummary, Modification, PHAST, PhastResults, PhastValid } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { PhastReportRollupService } from '../../../report-rollup/phast-report-rollup.service';
import { PhastCompareService } from '../../phast-compare.service';
import { PhastResultsService } from '../../phast-results.service';
import { ExecutiveSummaryService } from '../executive-summary.service';
import { buildSwitchedPhast, EAF_SETTINGS, ELECTRIC_ARC_FURNACE, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../switched-scenarios.fixture';
import { ExecutiveSummaryComponent } from './executive-summary.component';

describe('ExecutiveSummaryComponent', () => {
  let fixture: ComponentFixture<ExecutiveSummaryComponent>;
  let component: ExecutiveSummaryComponent;
  let phastResultsService: jasmine.SpyObj<PhastResultsService>;
  let executiveSummaryService: jasmine.SpyObj<ExecutiveSummaryService>;

  beforeEach(() => {
    phastResultsService = jasmine.createSpyObj<PhastResultsService>('PhastResultsService', ['getResults']);
    phastResultsService.getResults.and.callFake(() => ({ co2EmissionsOutput: {} } as PhastResults));
    executiveSummaryService = jasmine.createSpyObj<ExecutiveSummaryService>('ExecutiveSummaryService', ['getSummary', 'buildSummaryNotes']);
    executiveSummaryService.getSummary.and.callFake(() => ({ co2EmissionsOutput: { totalEmissionOutput: 0 } } as ExecutiveSummary));
    executiveSummaryService.buildSummaryNotes.and.returnValue([]);
    TestBed.configureTestingModule({
      imports: [SharedPipesModule],
      declarations: [ExecutiveSummaryComponent],
      providers: [
        { provide: PhastResultsService, useValue: phastResultsService },
        { provide: ExecutiveSummaryService, useValue: executiveSummaryService },
        { provide: PhastReportRollupService, useValue: {} },
        { provide: PhastCompareService, useValue: { getBadges: () => [] } },
        { provide: FeatureFlagService, useValue: { showOperationalImpacts: signal(true) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ExecutiveSummaryComponent);
    component = fixture.componentInstance;
    component.inPhast = true;
  });

  function init(settings: Settings, phast: PHAST): void {
    component.settings = settings;
    component.phast = phast;
    component.ngOnInit();
  }

  const settingsUsedFor = (scenario: PHAST): Settings => phastResultsService.getResults.calls.allArgs().find(([phast]) => phast === scenario)[1];

  it('calculates each modification with its own energy source', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);

    init(FUEL_FIRED_SETTINGS, phast);

    const modificationSettings = settingsUsedFor(phast.modifications[0].phast);
    expect(settingsUsedFor(phast)).toBe(FUEL_FIRED_SETTINGS);
    expect(modificationSettings).toEqual(jasmine.objectContaining({ ...ELECTRIC_INFRARED, energyResultUnit: 'MMBtu' }));
    expect(executiveSummaryService.getSummary).toHaveBeenCalledWith(phast.modifications[0].phast, true, modificationSettings, phast,
      jasmine.anything(), jasmine.anything());
  });

  it('shows the electricity and EAF tables when only a modification uses them, without baseline values', () => {
    init(FUEL_FIRED_SETTINGS, buildSwitchedPhast(ELECTRIC_INFRARED, ELECTRIC_ARC_FURNACE));

    expect(component.showElectricityRows).toBeTrue();
    expect(component.showEafRows).toBeTrue();
    expect(component.showNonEafElectricityRows).toBeTrue();
    expect(component.baselineIsElectric).toBeFalse();
    expect(component.baselineIsEaf).toBeFalse();
    expect(component.modificationIsEaf).toEqual([false, true]);
  });

  it('keeps the EAF rows of an EAF baseline whose modification switched to another electrotechnology', () => {
    init(EAF_SETTINGS, buildSwitchedPhast(ELECTRIC_INFRARED));

    expect(component.showEafRows).toBeTrue();
    expect(component.baselineIsEaf).toBeTrue();
    expect(component.showNonEafElectricityRows).toBeTrue();
    expect(component.modificationIsEaf).toEqual([false]);
  });

  it('lists Fuel Switching only for a modification on another energy source', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);
    phast.modifications.push({ id: 'same', phast: { name: 'Same source', losses: {}, operatingHours: { hoursPerYear: 8000 } } } as Modification);
    init(FUEL_FIRED_SETTINGS, phast);

    expect(component.getModificationsMadeList(0)).toEqual(['Fuel Switching']);
    expect(component.getModificationsMadeList(1)).toEqual([]);
  });

  it('shows no electricity tables when no scenario uses electricity', () => {
    init(FUEL_FIRED_SETTINGS, buildSwitchedPhast());

    expect(component.showElectricityRows).toBeFalse();
    expect(component.showEafRows).toBeFalse();
  });

  it('renders a placeholder for the baseline\'s electricity cost when only a modification uses electricity', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);
    phast.valid = { isValid: true } as PhastValid;
    phast.modifications[0].phast.valid = { isValid: true } as PhastValid;
    executiveSummaryService.getSummary.and.callFake((scenario: PHAST) => ({
      co2EmissionsOutput: { totalEmissionOutput: 0 },
      annualElectricityCost: scenario === phast ? undefined : 1234,
    } as ExecutiveSummary));
    component.settings = FUEL_FIRED_SETTINGS;
    component.phast = phast;

    fixture.detectChanges();

    const electricalRow = Array.from<HTMLTableRowElement>(fixture.nativeElement.querySelectorAll('tr'))
      .find(row => row.cells[0]?.textContent.trim() === 'Electrical');
    expect(electricalRow.cells[1].textContent.trim()).toBe('\u2014 \u2014');
    expect(electricalRow.cells[2].textContent).toContain('1,234');
  });
});
