import { computed, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmActionData } from '../../../../shared/confirm-action/confirm-action.component';
import { ModalDialogService } from '../../../../shared/modal-dialog.service';
import { WallLossesSurfaceDbService } from '../../../../indexedDb/wall-losses-surface-db.service';
import { Settings } from '../../../../shared/models/settings';
import { WallLoss } from '../../../../shared/models/phast/losses/wallLoss';
import { ProcessHeatingAssessmentService } from '../../../services/process-heating-assessment.service';
import { WallLossCalculationService } from './wall-loss-calculation.service';
import { WallLossesFormService } from './wall-losses-form.service';
import { WallLossesService } from './wall-losses.service';
import { ExpertViewTabStateService } from '../../../services/expert-view-tab-state.service';
import { LossView } from '../../../models/views';

describe('WallLossesService differingFields', () => {
  let service: WallLossesService;
  let formService: WallLossesFormService;
  let baseline: WallLoss[];
  let modification: WallLoss[];

  beforeEach(() => {
    baseline = [{ id: 'wall-1', surfaceArea: 100, surfaceTemperature: 300, ambientTemperature: 70, surfaceShape: 1 }];
    modification = baseline;

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        WallLossesService,
        WallLossesFormService,
        { provide: WallLossCalculationService, useValue: jasmine.createSpyObj('WallLossCalculationService', { calculate: 10 }) },
        { provide: WallLossesSurfaceDbService, useValue: { dbWallLossesSurfaceMaterials: new BehaviorSubject([]) } },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            lossSignal: (scenario: string) => (scenario === 'baseline' ? baseline : modification),
            updateLossesProperty: () => {},
          },
        },
      ],
    });
    service = TestBed.inject(WallLossesService);
    formService = TestBed.inject(WallLossesFormService);
  });

  it('flags only the edited field when the modification saved form defaults baseline omits', () => {
    const form = formService.getWallLossForm(baseline[0]);
    form.patchValue({ surfaceArea: 250 });
    modification = [{ ...formService.buildWallLoss(form), id: 'wall-1' }];

    service.initialize('mod-1');

    expect([...service.differingFields('wall-1')!]).toEqual(['surfaceArea']);
  });

  it('has no differences for an unedited modification', () => {
    service.initialize('mod-1');

    expect(service.differingFields('wall-1')?.size).toBe(0);
  });

  it('has no differences for the baseline scenario', () => {
    service.initialize('baseline');

    expect(service.differingFields('wall-1')).toBeUndefined();
  });
});

describe('WallLossesService remove', () => {
  let service: WallLossesService;
  let modifications: WritableSignal<{ id: string }[]>;
  let saved: WallLoss[] | undefined;
  let dialogClosed: Subject<string | undefined>;
  let modalDialogService: jasmine.SpyObj<ModalDialogService>;

  beforeEach(() => {
    saved = undefined;
    modifications = signal([]);
    dialogClosed = new Subject<string | undefined>();
    modalDialogService = jasmine.createSpyObj<ModalDialogService>('ModalDialogService', ['openModal']);
    modalDialogService.openModal.and.returnValue({ closed: dialogClosed } as never);

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        WallLossesService,
        WallLossesFormService,
        { provide: WallLossCalculationService, useValue: jasmine.createSpyObj('WallLossCalculationService', { calculate: 10 }) },
        { provide: WallLossesSurfaceDbService, useValue: { dbWallLossesSurfaceMaterials: new BehaviorSubject([]) } },
        { provide: ModalDialogService, useValue: modalDialogService },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: computed(() => ({ modifications: modifications() })),
            lossSignal: () => [{ id: 'wall-1', name: 'Wall #1' }, { id: 'wall-2', name: 'Wall #2' }],
            updateLossesProperty: (_scenario: string, _key: string, losses: WallLoss[]) => { saved = losses; },
          },
        },
      ],
    });
    service = TestBed.inject(WallLossesService);
    service.initialize('baseline');
  });

  it('removes straight away when there are no modifications', () => {
    service.remove('wall-2');

    expect(modalDialogService.openModal).not.toHaveBeenCalled();
    expect(saved.map(loss => loss.id)).toEqual(['wall-1']);
  });

  it('asks first when modifications exist, naming the other scenarios', () => {
    modifications.set([{ id: 'mod-1' }, { id: 'mod-2' }]);

    service.remove('wall-2');

    expect(saved).toBeUndefined();
    const config = modalDialogService.openModal.calls.mostRecent().args[1] as { data: ConfirmActionData };
    expect(config.data.confirmMessage).toBe(`Remove 'Wall #2'? It will also be removed from 2 modifications.`);
  });

  it('removes only when the dialog is confirmed', () => {
    modifications.set([{ id: 'mod-1' }]);

    service.remove('wall-2');
    dialogClosed.next(undefined);
    expect(saved).toBeUndefined();

    service.remove('wall-2');
    dialogClosed.next('wall-2');
    expect(saved.map(loss => loss.id)).toEqual(['wall-1']);
  });

  it('names the baseline and other modifications when removing from a modification', () => {
    modifications.set([{ id: 'mod-1' }, { id: 'mod-2' }]);
    service.initialize('mod-1');

    service.remove('wall-2');

    const config = modalDialogService.openModal.calls.mostRecent().args[1] as { data: ConfirmActionData };
    expect(config.data.confirmMessage).toBe(`Remove 'Wall #2'? It will also be removed from the baseline and 1 other modification.`);
  });
});

describe('WallLossesService add', () => {
  let service: WallLossesService;
  let tabStateService: jasmine.SpyObj<ExpertViewTabStateService>;
  let lists: WritableSignal<Record<string, WallLoss[]>>;
  let notCopiedTo: Set<string>;

  beforeEach(() => {
    lists = signal({ 'baseline': [], 'mod-1': [], 'mod-2': [] });
    notCopiedTo = new Set();
    tabStateService = jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']);

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ExpertViewTabStateService, useValue: tabStateService },
        WallLossesService,
        WallLossesFormService,
        { provide: WallLossCalculationService, useValue: jasmine.createSpyObj('WallLossCalculationService', { calculate: 10 }) },
        { provide: WallLossesSurfaceDbService, useValue: { dbWallLossesSurfaceMaterials: new BehaviorSubject([]) } },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: signal({ modifications: [{ id: 'mod-1' }, { id: 'mod-2' }] }),
            lossSignal: (scenario: string) => lists()[scenario],
            // Stands in for the pairing: the written entry is copied to every other scenario, except those in `notCopiedTo`.
            updateLossesProperty: (scenario: string, _key: string, losses: WallLoss[]) => lists.update(current => {
              const paired: Record<string, WallLoss[]> = {};
              Object.entries(current).forEach(([id, list]) => {
                const copies = notCopiedTo.has(id) ? [] : losses.filter(loss => !list.some(own => own.id === loss.id));
                paired[id] = id === scenario ? losses : [...list, ...copies];
              });
              return paired;
            }),
          },
        },
      ],
    });
    service = TestBed.inject(WallLossesService);
  });

  it('marks the Wall Losses tab to visit on every modification that receives a copy of a baseline entry', () => {
    service.initialize('baseline');

    service.add();

    expect(tabStateService.addTabToVisit).toHaveBeenCalledWith(['mod-1', 'mod-2'], LossView.WALL_LOSSES);
  });

  it('marks only the other modifications when a modification adds the entry', () => {
    service.initialize('mod-1');

    service.add();

    expect(tabStateService.addTabToVisit).toHaveBeenCalledWith(['mod-2'], LossView.WALL_LOSSES);
  });

  it('leaves out a modification whose list did not gain an entry', () => {
    service.initialize('baseline');
    notCopiedTo.add('mod-2');

    service.add();

    expect(tabStateService.addTabToVisit).toHaveBeenCalledWith(['mod-1'], LossView.WALL_LOSSES);
  });
});

describe('WallLossesService entries changed by another view', () => {
  let service: WallLossesService;
  let saved: WritableSignal<WallLoss[]>;

  beforeEach(() => {
    saved = signal([{ id: 'wall-1', name: 'Wall #1', surfaceArea: 100 }]);

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        { provide: ExpertViewTabStateService, useValue: jasmine.createSpyObj<ExpertViewTabStateService>('ExpertViewTabStateService', ['addTabToVisit']) },
        WallLossesService,
        WallLossesFormService,
        { provide: WallLossCalculationService, useValue: jasmine.createSpyObj('WallLossCalculationService', { calculate: 10 }) },
        { provide: WallLossesSurfaceDbService, useValue: { dbWallLossesSurfaceMaterials: new BehaviorSubject([]) } },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            settingsSignal: signal({ unitsOfMeasure: 'Imperial', energyResultUnit: 'Btu' } as Settings),
            processHeatingSignal: signal(undefined),
            lossSignal: () => saved(),
            updateLossesProperty: (_scenario: string, _key: string, losses: WallLoss[]) => saved.set(losses),
          },
        },
      ],
    });
    service = TestBed.inject(WallLossesService);
    service.initialize('mod-1');
    TestBed.tick();
  });

  it('shows an entry another view added, with its saved values', () => {
    saved.set([...saved(), { id: 'wall-2', name: 'Wall #2', surfaceArea: 250 }]);
    TestBed.tick();

    expect(service.items().map(item => item.id)).toEqual(['wall-1', 'wall-2']);
    expect(service.items()[1].form.controls.surfaceArea.value).toBe(250);
  });

  it('drops an entry another view removed', () => {
    saved.set([]);
    TestBed.tick();

    expect(service.items()).toEqual([]);
  });

  it('keeps its own forms when it saves an edit', () => {
    const form = service.items()[0].form;

    form.controls.surfaceArea.setValue(300);
    TestBed.tick();

    expect(service.items()[0].form).toBe(form);
  });
});
