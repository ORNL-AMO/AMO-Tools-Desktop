import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Assessment } from '../../../shared/models/assessment';
import { ExecutiveSummary } from '../../../shared/models/phast/phast';
import { ExecutiveSummaryService } from '../executive-summary.service';
import { buildSwitchedPhast, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../switched-scenarios.fixture';
import { ReportSankeyComponent } from './report-sankey.component';

describe('ReportSankeyComponent', () => {
  let component: ReportSankeyComponent;
  let executiveSummaryService: jasmine.SpyObj<ExecutiveSummaryService>;

  beforeEach(() => {
    executiveSummaryService = jasmine.createSpyObj<ExecutiveSummaryService>('ExecutiveSummaryService', ['getSummary']);
    executiveSummaryService.getSummary.and.returnValue({ annualCostSavings: 10, annualEnergySavings: 20 } as ExecutiveSummary);
    TestBed.configureTestingModule({
      declarations: [ReportSankeyComponent],
      providers: [{ provide: ExecutiveSummaryService, useValue: executiveSummaryService }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(ReportSankeyComponent).componentInstance;
    component.settings = FUEL_FIRED_SETTINGS;
    component.assessment = { name: 'Furnace' } as Assessment;
  });

  it('draws and prices each scenario with its own energy source, also after picking another scenario', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);
    component.phast = phast;

    component.ngOnInit();

    const [baselineScenario, modificationScenario] = component.sankeyScenarios;
    expect(baselineScenario.settings).toBe(FUEL_FIRED_SETTINGS);
    expect(modificationScenario.settings).toEqual(jasmine.objectContaining(ELECTRIC_INFRARED));
    expect(executiveSummaryService.getSummary).toHaveBeenCalledWith(phast.modifications[0].phast, true, modificationScenario.settings, phast, jasmine.anything());

    component.setPhast(baselineScenario, phast.modifications[0].phast);

    expect(baselineScenario.settings).toBe(modificationScenario.settings);
  });
});
