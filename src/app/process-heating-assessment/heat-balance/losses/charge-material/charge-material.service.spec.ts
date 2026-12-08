import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ChargeMaterial, ChargeMaterialType, ThermicReactionType } from '../../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../../shared/models/settings';
import { ProcessHeatingAssessmentService } from '../../../services/process-heating-assessment.service';
import { ChargeMaterialResultsService } from './charge-material-results.service';
import { ChargeMaterialService } from './charge-material.service';
import { GasMaterialFormService } from './gas-form/gas-material-form.service';
import { LiquidMaterialFormService } from './liquid-form/liquid-material-form.service';
import { SolidMaterialFormService } from './solid-form/solid-material-form.service';
import { ExpertViewTabStateService } from '../../../services/expert-view-tab-state.service';

describe('ChargeMaterialService differingFields', () => {
  let service: ChargeMaterialService;
  let solidFormService: SolidMaterialFormService;
  let baseline: ChargeMaterial[];
  let modification: ChargeMaterial[];

  beforeEach(() => {
    baseline = [{ id: 'mat-1', name: 'Steel', chargeMaterialType: ChargeMaterialType.Solid, solidChargeMaterial: { materialId: 1, chargeFeedRate: 100 } }];
    modification = baseline;

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        ChargeMaterialService,
        SolidMaterialFormService,
        LiquidMaterialFormService,
        GasMaterialFormService,
        { provide: ChargeMaterialResultsService, useValue: jasmine.createSpyObj('ChargeMaterialResultsService', ['getResults']) },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: signal(undefined),
            lossSignal: (scenario: string) => (scenario === 'baseline' ? baseline : modification),
            updateLossesProperty: () => {},
          },
        },
      ],
    });
    service = TestBed.inject(ChargeMaterialService);
    solidFormService = TestBed.inject(SolidMaterialFormService);
  });

  it('flags only the edited field when the modification saved form defaults baseline omits', () => {
    const form = solidFormService.getSolidChargeMaterialForm(baseline[0]);
    form.patchValue({ feedRate: 200 });
    modification = [{ ...solidFormService.buildSolidChargeMaterial(form), id: 'mat-1', name: 'Steel' }];

    service.initialize('mod-1');

    expect([...service.differingFields('mat-1')!] as string[]).toEqual(['solidChargeMaterial.chargeFeedRate']);
  });

  it('is undefined for the baseline scenario', () => {
    service.initialize('baseline');

    expect(service.differingFields('mat-1')).toBeUndefined();
  });
});

describe('ChargeMaterialService results', () => {
  const VALID_SOLID: ChargeMaterial = {
    id: 'mat-1',
    name: 'Steel',
    chargeMaterialType: ChargeMaterialType.Solid,
    solidChargeMaterial: {
      materialId: 1, specificHeatSolid: 0.1, latentHeat: 10, specificHeatLiquid: 0.2, meltingPoint: 2000, chargeFeedRate: 100,
      waterContentCharged: 0, waterContentDischarged: 0, initialTemperature: 70, dischargeTemperature: 1000, waterVaporDischargeTemperature: 0,
      chargeMelted: 0, chargeReacted: 0, reactionHeat: 0, thermicReactionType: ThermicReactionType.Endothermic, additionalHeat: 0,
    },
  };

  let service: ChargeMaterialService;
  let saved: ChargeMaterial[] | undefined;
  let processHeatingSignal: WritableSignal<{ modifications?: unknown[] } | undefined>;

  beforeEach(() => {
    saved = undefined;
    processHeatingSignal = signal(undefined);
    const resultsService = jasmine.createSpyObj<ChargeMaterialResultsService>('ChargeMaterialResultsService', ['getResults']);
    resultsService.getResults.and.callFake(entries => entries.map(entry => entry.valid
      ? { netHeatLoss: entry.material.solidChargeMaterial.chargeFeedRate, heatRequired: 0, endoExoHeat: 0 }
      : {}));

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        ChargeMaterialService,
        SolidMaterialFormService,
        LiquidMaterialFormService,
        GasMaterialFormService,
        { provide: ChargeMaterialResultsService, useValue: resultsService },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal,
            lossSignal: () => [VALID_SOLID],
            updateLossesProperty: (_scenario: string, _key: string, materials: ChargeMaterial[]) => { saved = materials; },
          },
        },
      ],
    });
    service = TestBed.inject(ChargeMaterialService);
    service.initialize('baseline');
  });

  it('recalculates the material result and totals when a field is edited', () => {
    expect(service.results().get('mat-1')?.netHeatLoss).toBe(100);

    service.materials()[0].form.patchValue({ feedRate: 200 });

    expect(service.results().get('mat-1')?.netHeatLoss).toBe(200);
    expect(service.materialResultTotals().netHeatLoss).toBe(200);
  });

  it('clears the material result and totals when an edit makes the material invalid', () => {
    expect(service.materialResultTotals().netHeatLoss).toBe(100);

    service.materials()[0].form.patchValue({ feedRate: null });

    expect(service.results().get('mat-1')?.netHeatLoss).toBeUndefined();
    expect(service.materialResultTotals().netHeatLoss).toBe(0);
  });

  it('saves the material with its calculated net heat loss', () => {
    service.materials()[0].form.patchValue({ feedRate: 200 });

    expect(Object.keys(saved[0]).sort()).toEqual(['chargeMaterialType', 'heatLoss', 'id', 'name', 'solidChargeMaterial']);
    expect(saved[0].solidChargeMaterial.chargeFeedRate).toBe(200);
    expect(saved[0].heatLoss).toBe(200);
  });

  it('restores a type\'s previous values when switching back to it', () => {
    service.materials()[0].form.patchValue({ feedRate: 250 });

    service.switchType('mat-1', ChargeMaterialType.Liquid);
    expect(service.materials()[0].type).toBe(ChargeMaterialType.Liquid);
    expect(saved[0].chargeMaterialType).toBe(ChargeMaterialType.Liquid);

    service.switchType('mat-1', ChargeMaterialType.Solid);
    const item = service.materials()[0];
    expect(item.type).toBe(ChargeMaterialType.Solid);
    expect(item.form.getRawValue()).toEqual(jasmine.objectContaining({ feedRate: 250 }));
  });

  it('names a new material by its position', () => {
    service.add();

    expect(service.materials().map(item => item.name)).toEqual(['Steel', 'Material #2']);
    expect(service.materials()[1].type).toBe(ChargeMaterialType.Solid);
  });

  it('adds a material while a modification exists', () => {
    processHeatingSignal.set({ modifications: [{}] });

    service.add();

    expect(saved.map(material => material.name)).toEqual(['Steel', 'Material #2']);
  });
});
