import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { FlueGas } from '../../../../shared/models/phast/losses/flueGas';
import { Settings } from '../../../../shared/models/settings';
import { ProcessHeatingAssessmentService } from '../../../services/process-heating-assessment.service';
import { FlueGasCalculationService } from './flue-gas-calculation.service';
import { FlueGasFormService, FlueGasType, OxygenCalculationMethod } from './flue-gas-form.service';
import { FlueGasService } from './flue-gas.service';
import { ExpertViewTabStateService } from '../../../services/expert-view-tab-state.service';
import { LossView } from '../../../models/views';

const BY_VOLUME: FlueGas = {
  name: 'Primary',
  flueGasType: FlueGasType.ByVolume,
  flueGasByVolume: { gasTypeId: 1, flueGasTemperature: 400, oxygenCalculationMethod: OxygenCalculationMethod.ExcessAir, excessAirPercentage: 10, o2InFlueGas: 0,
    combustionAirTemperature: 70, fuelTemperature: 60, ambientAirTemp: 65, moistureInAirCombustion: 1, CH4: 90, C2H6: 5, N2: 5, H2: 0, C3H8: 0,
    C4H10_CnH2n: 0, H2O: 0, CO: 0, CO2: 0, SO2: 0, O2: 0 },
};
const EXTRA: FlueGas = { name: 'Extra', flueGasType: FlueGasType.ByVolume, flueGasByVolume: { gasTypeId: 2 } };

describe('FlueGasService', () => {
  let service: FlueGasService;
  let calculationSpy: jasmine.SpyObj<FlueGasCalculationService>;
  let existing: FlueGas[];
  let modification: FlueGas[];
  let savedLosses: FlueGas[];

  beforeEach(() => {
    calculationSpy = jasmine.createSpyObj('FlueGasCalculationService', ['calculateByVolume', 'calculateByMass', 'deriveOxygenAndExcessAir']);
    calculationSpy.calculateByVolume.and.returnValue({ calculatedFlueGasO2: 2, calculatedExcessAir: 10, availableHeat: 75 });
    calculationSpy.calculateByMass.and.returnValue({ calculatedFlueGasO2: 3, calculatedExcessAir: 15, availableHeat: 70 });
    calculationSpy.deriveOxygenAndExcessAir.and.returnValue({ o2InFlueGas: 3, excessAirPercentage: 15 });
    existing = [BY_VOLUME, EXTRA];
    modification = existing;
    savedLosses = [];

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        FlueGasService,
        FlueGasFormService,
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        { provide: FlueGasCalculationService, useValue: calculationSpy },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: signal(undefined),
            lossSignal: (scenario: string) => (scenario === 'baseline' ? existing : modification),
            updateLossesProperty: (_scenario: string, _key: string, losses: FlueGas[]) => savedLosses = losses,
          },
        },
      ],
    });
    service = TestBed.inject(FlueGasService);
  });

  it('builds a form and result from the first saved entry', () => {
    service.initialize('baseline');

    expect(service.form().controls.flueGasTemperature.value).toBe(400);
    expect(service.result()).toEqual({ calculatedFlueGasO2: 2, calculatedExcessAir: 10, availableHeat: 75 });
    expect(service.flueGasType()).toBe(FlueGasType.ByVolume);
  });

  it('leaves the form blank and result empty when the form is invalid', () => {
    existing = [];
    service.initialize('baseline');

    expect(service.form().valid).toBeFalse();
    expect(service.result()).toBeNull();
  });

  it('saves edits to entry 0 and preserves the extra entries', () => {
    service.initialize('baseline');
    service.form().patchValue({ flueGasTemperature: 450 });

    expect(savedLosses.length).toBe(2);
    expect(savedLosses[0].flueGasByVolume.flueGasTemperature).toBe(450);
    expect(savedLosses[0].name).toBe('Primary');
    expect(savedLosses[1]).toBe(EXTRA);
  });

  it('recalculates when an input changes', () => {
    service.initialize('baseline');
    calculationSpy.calculateByVolume.calls.reset();
    service.form().patchValue({ excessAirPercentage: 20 });

    expect(calculationSpy.calculateByVolume).toHaveBeenCalledTimes(1);
  });

  it('exposes warnings for out-of-range values', () => {
    service.initialize('baseline');
    service.form().patchValue({ flueGasTemperature: 150, combustionAirTemperature: 60 });

    expect(service.warnings().flueGasTemp).toContain('condensing');
  });

  it('builds a By Mass form when the saved entry is By Mass', () => {
    existing = [{ name: 'Coal', flueGasType: FlueGasType.ByMass, flueGasByMass: {
      gasTypeId: 2, carbon: 70, hydrogen: 5, sulphur: 1, inertAsh: 10, o2: 8, moisture: 4, nitrogen: 2,
      flueGasTemperature: 700, oxygenCalculationMethod: 'Excess Air', excessAirPercentage: 10, o2InFlueGas: 2, combustionAirTemperature: 80,
      moistureInAirCombustion: 0.0077, fuelTemperature: 65, ambientAirTemp: 65, ashDischargeTemperature: 100, unburnedCarbonInAsh: 1,
    } }];
    service.initialize('baseline');

    expect(service.flueGasType()).toBe(FlueGasType.ByMass);
    expect(service.form().controls['carbon'].value).toBe(70);
    expect(calculationSpy.calculateByMass).toHaveBeenCalled();
  });

  it('writes the derived O2 / excess air from the calculation service into a By Mass form', () => {
    existing = [{ flueGasType: FlueGasType.ByMass, flueGasByMass: { carbon: 70 } }];
    service.initialize('baseline');

    expect(service.form().controls['o2InFlueGas'].value).toBe(3);
    expect(service.form().controls['excessAirPercentage'].value).toBe(15);
  });

  it('switches type, discarding the other type values, and saves entry 0 while preserving extras', () => {
    service.initialize('baseline');
    service.switchType(FlueGasType.ByMass);

    expect(service.flueGasType()).toBe(FlueGasType.ByMass);
    expect(savedLosses[0].flueGasType).toBe(FlueGasType.ByMass);
    expect(savedLosses[0].flueGasByVolume).toBeUndefined();
    expect(savedLosses[0].name).toBe('Primary');
    expect(savedLosses[1]).toBe(EXTRA);
  });

  it('does nothing when switching to the current type', () => {
    service.initialize('baseline');
    service.switchType(FlueGasType.ByVolume);

    expect(savedLosses).toEqual([]);
  });

  it('saves By Mass edits to entry 0', () => {
    existing = [{ flueGasType: FlueGasType.ByMass, flueGasByMass: { carbon: 70 } }, EXTRA];
    service.initialize('baseline');
    service.form().patchValue({ flueGasTemperature: 650 });

    expect(savedLosses[0].flueGasByMass.flueGasTemperature).toBe(650);
    expect(savedLosses[1]).toBe(EXTRA);
  });

  describe('differingFields', () => {
    it('flags only the edited field when the modification saved form defaults baseline omits', () => {
      const sparse: FlueGas = { id: 'fg-1', flueGasType: FlueGasType.ByVolume, flueGasByVolume: { gasTypeId: 1, flueGasTemperature: 400, CH4: 100 } };
      existing = [sparse];
      const formService = TestBed.inject(FlueGasFormService);
      const form = formService.getFlueGasVolumeForm(sparse, { unitsOfMeasure: 'Imperial' } as Settings);
      form.patchValue({ flueGasTemperature: 450 });
      modification = [{ ...formService.buildFlueGasLoss(form), id: 'fg-1' }];

      service.initialize('mod-1');

      expect([...service.differingFields()!] as string[]).toEqual(['flueGasByVolume.flueGasTemperature']);
    });

    it('is undefined for the baseline scenario', () => {
      existing = [{ ...BY_VOLUME, id: 'fg-1' }];

      service.initialize('baseline');

      expect(service.differingFields()).toBeUndefined();
    });
  });
});

describe('FlueGasService entry created by another view', () => {
  let service: FlueGasService;
  let saved: WritableSignal<FlueGas[]>;
  let written: FlueGas[];

  beforeEach(() => {
    saved = signal([]);
    const calculationSpy = jasmine.createSpyObj('FlueGasCalculationService', ['calculateByVolume', 'calculateByMass', 'deriveOxygenAndExcessAir']);
    calculationSpy.calculateByVolume.and.returnValue({ calculatedFlueGasO2: 2, calculatedExcessAir: 10, availableHeat: 75 });

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        FlueGasService,
        FlueGasFormService,
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        { provide: FlueGasCalculationService, useValue: calculationSpy },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: signal(undefined),
            lossSignal: () => saved(),
            updateLossesProperty: (_scenario: string, _key: string, losses: FlueGas[]) => { written = losses; saved.set(losses); },
          },
        },
      ],
    });
    service = TestBed.inject(FlueGasService);
    service.initialize('mod-1');
    TestBed.tick();
  });

  it('edits the saved entry instead of replacing it with its own unsaved one', () => {
    saved.set([{ ...BY_VOLUME, id: 'flue-1' }]);
    TestBed.tick();

    expect(service.form().controls.flueGasTemperature.value).toBe(400);
    service.form().controls.flueGasTemperature.setValue(500);

    expect(written.map(loss => loss.id)).toEqual(['flue-1']);
  });

  it('keeps its own entry after saving it', () => {
    service.form().controls.flueGasTemperature.setValue(450);
    const ownId = written[0].id;
    TestBed.tick();

    service.form().controls.flueGasTemperature.setValue(460);

    expect(written.map(loss => loss.id)).toEqual([ownId]);
  });
});

describe('FlueGasService marking modifications that receive a copy', () => {
  let service: FlueGasService;
  let tabStateService: jasmine.SpyObj<ExpertViewTabStateService>;
  let lists: WritableSignal<Record<string, FlueGas[]>>;

  beforeEach(() => {
    lists = signal({ 'baseline': [], 'mod-1': [], 'mod-2': [] });
    tabStateService = jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']);
    const calculationSpy = jasmine.createSpyObj('FlueGasCalculationService', ['calculateByVolume', 'calculateByMass', 'deriveOxygenAndExcessAir']);
    calculationSpy.calculateByVolume.and.returnValue({ calculatedFlueGasO2: 2, calculatedExcessAir: 10, availableHeat: 75 });

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        FlueGasService,
        FlueGasFormService,
        { provide: ExpertViewTabStateService, useValue: tabStateService },
        { provide: FlueGasCalculationService, useValue: calculationSpy },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: signal({ modifications: [{ id: 'mod-1' }, { id: 'mod-2' }] }),
            lossSignal: (scenario: string) => lists()[scenario],
            // Stands in for the pairing: a scenario's first entry is copied to every scenario without one.
            updateLossesProperty: (scenario: string, _key: string, losses: FlueGas[]) => lists.update(current => {
              const paired: Record<string, FlueGas[]> = {};
              Object.entries(current).forEach(([id, list]) => paired[id] = id === scenario ? losses : (list.length ? list : losses));
              return paired;
            }),
          },
        },
      ],
    });
    service = TestBed.inject(FlueGasService);
    service.initialize('baseline');
  });

  it('marks the Flue Gas tab on every modification that receives the entry the baseline creates', () => {
    service.form().controls.flueGasTemperature.setValue(500);

    expect(tabStateService.addTabToVisit).toHaveBeenCalledWith(['mod-1', 'mod-2'], LossView.FLUE_GAS);
  });

  it('marks nothing on later edits, which stay in the baseline', () => {
    service.form().controls.flueGasTemperature.setValue(500);
    tabStateService.addTabToVisit.calls.reset();

    service.form().controls.flueGasTemperature.setValue(600);

    expect(tabStateService.addTabToVisit).toHaveBeenCalledWith([], LossView.FLUE_GAS);
  });
});
