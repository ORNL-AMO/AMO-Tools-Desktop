import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PhastResults } from '../../../shared/models/phast/phast';
import { PhastResultsService } from '../../phast-results.service';
import { buildSwitchedPhast, ELECTRIC_ARC_FURNACE, FUEL_FIRED_SETTINGS } from '../switched-scenarios.fixture';
import { ReportGraphsComponent } from './report-graphs.component';

describe('ReportGraphsComponent', () => {
  let component: ReportGraphsComponent;
  let phastResultsService: jasmine.SpyObj<PhastResultsService>;

  beforeEach(() => {
    const realResultsService = new (PhastResultsService as unknown as new () => PhastResultsService)();
    phastResultsService = jasmine.createSpyObj<PhastResultsService>('PhastResultsService', ['getResults', 'getResultCategories']);
    phastResultsService.getResults.and.callFake(() => ({ totalFlueGas: 2, totalSlag: 3 } as PhastResults));
    phastResultsService.getResultCategories.and.callFake(settings => realResultsService.getResultCategories(settings));
    TestBed.configureTestingModule({
      declarations: [ReportGraphsComponent],
      providers: [{ provide: PhastResultsService, useValue: phastResultsService }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(ReportGraphsComponent).componentInstance;
  });

  it('charts each scenario with the losses of its own energy source', () => {
    component.settings = FUEL_FIRED_SETTINGS;
    component.phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);

    component.setAllChartData();

    const [baseline, modification] = component.allChartData;
    expect(baseline.barChartLabels).toContain('Flue Gas');
    expect(baseline.barChartLabels).not.toContain('Slag');
    expect(modification.barChartLabels).toContain('Slag');
    expect(modification.barChartLabels).not.toContain('Flue Gas');
    expect(phastResultsService.getResults.calls.argsFor(1)[1]).toEqual(jasmine.objectContaining(ELECTRIC_ARC_FURNACE));
  });
});
