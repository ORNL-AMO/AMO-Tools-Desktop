import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnergyInputExhaustGasLoss } from '../../../../shared/models/phast/losses/energyInputExhaustGasLosses';
import { PhastValid } from '../../../../shared/models/phast/phast';
import { buildSwitchedPhast, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../../switched-scenarios.fixture';
import { EnergyInputExhaustGasSummaryComponent } from './energy-input-exhaust-gas-summary.component';

describe('EnergyInputExhaustGasSummaryComponent', () => {
  let fixture: ComponentFixture<EnergyInputExhaustGasSummaryComponent>;
  let component: EnergyInputExhaustGasSummaryComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [EnergyInputExhaustGasSummaryComponent], schemas: [NO_ERRORS_SCHEMA] });
    fixture = TestBed.createComponent(EnergyInputExhaustGasSummaryComponent);
    component = fixture.componentInstance;
    component.settings = FUEL_FIRED_SETTINGS;
  });

  it('prints a modification-only entry and flags the invalid modification', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED, ELECTRIC_INFRARED);
    phast.modifications[0].phast.losses.energyInputExhaustGasLoss = [{ id: 'x1', name: 'Exhaust Gas 1', totalHeatInput: 5 } as EnergyInputExhaustGasLoss];
    phast.modifications[0].phast.valid = { inputExhaustValid: false } as PhastValid;
    phast.modifications[1].phast.valid = { inputExhaustValid: true } as PhastValid;
    component.phast = phast;
    component.printView = true;

    fixture.detectChanges();

    expect(component.lossData.length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(1);
  });
});
