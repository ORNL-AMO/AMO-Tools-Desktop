import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EnergyInputEAF } from '../../../../shared/models/phast/losses/energyInputEAF';
import { buildSwitchedPhast, ELECTRIC_ARC_FURNACE, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../../switched-scenarios.fixture';
import { EnergyInputSummaryComponent } from './energy-input-summary.component';

describe('EnergyInputSummaryComponent', () => {
  let component: EnergyInputSummaryComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [EnergyInputSummaryComponent], schemas: [NO_ERRORS_SCHEMA] });
    component = TestBed.createComponent(EnergyInputSummaryComponent).componentInstance;
    component.settings = FUEL_FIRED_SETTINGS;
  });

  it('lists the entries of a modification switched to EAF, with no baseline entry', () => {
    const phast = buildSwitchedPhast(ELECTRIC_ARC_FURNACE, ELECTRIC_INFRARED);
    const energyInput = { id: 'e1', naturalGasHeatInput: 5 } as EnergyInputEAF;
    phast.modifications[0].phast.losses.energyInputEAF = [energyInput];
    component.phast = phast;

    component.ngOnInit();

    expect(component.numLosses).toBe(1);
    expect(component.lossData).toEqual([{ baseline: {}, modifications: [energyInput, {}] }]);
  });

  it('lists nothing when no scenario has energy input', () => {
    component.phast = buildSwitchedPhast(ELECTRIC_INFRARED);

    component.ngOnInit();

    expect(component.numLosses).toBe(0);
    expect(component.lossData).toEqual([]);
  });
});
