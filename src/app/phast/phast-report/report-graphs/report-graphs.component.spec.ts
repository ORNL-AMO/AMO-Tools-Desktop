import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PhastResults, PhastValid } from '../../../shared/models/phast/phast';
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

  it('charts energy input only for the scenarios that have it', () => {
    const fixture = TestBed.createComponent(ReportGraphsComponent);
    const phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);
    phast.valid = { isValid: true } as PhastValid;
    phast.modifications[0].phast.valid = { isValid: true } as PhastValid;
    fixture.componentInstance.settings = FUEL_FIRED_SETTINGS;
    fixture.componentInstance.phast = phast;
    phastResultsService.getResults.and.callFake(scenario => (scenario.name === 'Baseline'
      ? { totalFlueGas: 2 }
      : { totalSlag: 3, energyInputHeatDelivered: 5, energyInputTotalChemEnergy: 1 }) as PhastResults);

    fixture.detectChanges();

    const [baseline, modification] = fixture.componentInstance.allChartData;
    expect(baseline.deliverValuesLabels).toEqual([]);
    expect(modification.deliverValuesLabels.map(item => item.label)).toEqual(['Chemical Energy Input', 'Electrical Energy Input']);
    expect(fixture.nativeElement.querySelectorAll('.pie-chart-container').length).toBe(3);
  });

  it('labels heat delivered in the energy result unit', () => {
    component.phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);

    component.settings = FUEL_FIRED_SETTINGS;
    component.ngOnInit();
    expect(component.deliverUnit).toBe('MMBtu/hr');

    component.settings = { ...FUEL_FIRED_SETTINGS, energyResultUnit: 'kWh' };
    component.ngOnInit();
    expect(component.deliverUnit).toBe('kW');
  });
});
