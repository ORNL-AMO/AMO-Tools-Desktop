import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GasLoadMaterialDbService } from '../../../../indexedDb/gas-load-material-db.service';
import { LiquidLoadMaterialDbService } from '../../../../indexedDb/liquid-load-material-db.service';
import { SolidLoadMaterialDbService } from '../../../../indexedDb/solid-load-material-db.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { ChargeMaterial } from '../../../../shared/models/phast/losses/chargeMaterial';
import { PhastValid } from '../../../../shared/models/phast/phast';
import { buildSwitchedPhast, ELECTRIC_INFRARED, FUEL_FIRED_SETTINGS } from '../../switched-scenarios.fixture';
import { ChargeMaterialSummaryComponent } from './charge-material-summary.component';

describe('ChargeMaterialSummaryComponent', () => {
  let fixture: ComponentFixture<ChargeMaterialSummaryComponent>;

  beforeEach(() => {
    const materials = { getAllWithObservable: () => of([]) };
    TestBed.configureTestingModule({
      declarations: [ChargeMaterialSummaryComponent],
      providers: [
        { provide: ConvertUnitsService, useValue: {} },
        { provide: SolidLoadMaterialDbService, useValue: materials },
        { provide: GasLoadMaterialDbService, useValue: materials },
        { provide: LiquidLoadMaterialDbService, useValue: materials },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ChargeMaterialSummaryComponent);
    fixture.componentInstance.settings = FUEL_FIRED_SETTINGS;
    fixture.componentInstance.printView = true;
  });

  /** Cell texts of the first row whose label matches, label excluded */
  function rowCells(label: string): string[] {
    const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    const row = rows.find(tableRow => tableRow.cells[0]?.textContent.trim() === label);
    return row ? Array.from(row.cells).slice(1).map(cell => cell.textContent.trim()) : undefined;
  }

  it('shows the rows of every scenario\'s material type, each value only under its own type', () => {
    const phast = buildSwitchedPhast(ELECTRIC_INFRARED);
    phast.losses.chargeMaterials = [{ id: 'c1', chargeMaterialType: 'Solid', solidChargeMaterial: { latentHeat: 11, meltingPoint: 900 } } as ChargeMaterial];
    phast.modifications[0].phast.losses.chargeMaterials = [{ id: 'c1', chargeMaterialType: 'Liquid', liquidChargeMaterial: { latentHeat: 22, vaporizingTemperature: 300 } } as ChargeMaterial];
    phast.modifications[0].phast.valid = { chargeMaterialValid: true } as PhastValid;
    fixture.componentInstance.phast = phast;

    fixture.detectChanges();

    expect(rowCells('Melting Point')).toEqual(['900', '']);
    expect(rowCells('Vaporizing Temperature')).toEqual(['', '300']);
    expect(rowCells('Latent Heat of Fusion')).toEqual(['11', '']);
    expect(rowCells('Latent Heat of Vaporization')).toEqual(['', '22']);
  });
});
