import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PhastResultsService } from '../../phast-results.service';
import { buildSwitchedPhast, ELECTRIC_ARC_FURNACE, FUEL_FIRED_SETTINGS } from '../switched-scenarios.fixture';
import { PhastInputSummaryComponent } from './phast-input-summary.component';

describe('PhastInputSummaryComponent', () => {
  let component: PhastInputSummaryComponent;

  beforeEach(() => {
    // Result categories depend on settings only, so no injected service is used
    const phastResultsService = new (PhastResultsService as unknown as new () => PhastResultsService)();
    TestBed.configureTestingModule({
      declarations: [PhastInputSummaryComponent],
      providers: [{ provide: PhastResultsService, useValue: phastResultsService }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(PhastInputSummaryComponent).componentInstance;
  });

  it('shows the cards of every scenario\'s energy source', () => {
    component.settings = FUEL_FIRED_SETTINGS;
    component.phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE);

    component.ngOnInit();

    expect(component.lossCategories.showFlueGas).toBeTrue();
    expect(component.lossCategories.showEnInput1).toBeTrue();
    expect(component.lossCategories.showSlag).toBeTrue();
    expect(component.lossCategories.showSystemEff).toBeFalse();
  });
});
