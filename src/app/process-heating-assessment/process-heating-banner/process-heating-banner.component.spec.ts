import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DashboardService } from '../../dashboard/dashboard.service';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { MainView, ViewLink } from '../models/views';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { TabNavHelper } from '../services/tab-nav-helper.service';
import { ProcessHeatingBannerComponent } from './process-heating-banner.component';
import { AssessmentService } from '../../dashboard/assessment.service';
import { ClassicViewChoiceService } from '../services/classic-view-choice.service';
import { PHAST } from '../models/phast';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { Assessment } from '../../shared/models/assessment';
import { withLegacyCopies } from '../services/legacy-phast-copy.util';
import { ExportItemComponent } from '../../shared/import-export/export-item/export-item.component';
import { ShareDataDialogComponent } from '../../shared/share-data-dialog/share-data-dialog.component';

describe('ProcessHeatingBannerComponent', () => {
  const ASSESSMENT_LINK: ViewLink = { view: MainView.ASSESSMENT, label: 'Assessment' };
  const REPORT_LINK: ViewLink = { view: MainView.REPORT, label: 'Report' };
  let component: ProcessHeatingBannerComponent;
  const mainView = signal<string>(MainView.ASSESSMENT);
  const processHeating = signal<PHAST>({ name: 'Baseline', modifications: [] });
  let dashboardAssessmentService: jasmine.SpyObj<AssessmentService>;
  let classicViewChoiceService: jasmine.SpyObj<ClassicViewChoiceService>;
  let modalDialogService: jasmine.SpyObj<ModalDialogService>;

  function createComponent(): ProcessHeatingBannerComponent {
    return TestBed.runInInjectionContext(() => new ProcessHeatingBannerComponent());
  }

  beforeEach(() => {
    processHeating.set({ name: 'Baseline', modifications: [] });
    dashboardAssessmentService = jasmine.createSpyObj<AssessmentService>('AssessmentService', ['goToAssessment']);
    modalDialogService = jasmine.createSpyObj<ModalDialogService>('ModalDialogService', ['openModal']);
    classicViewChoiceService = jasmine.createSpyObj<ClassicViewChoiceService>('ClassicViewChoiceService', ['rememberModule', 'isNoticeDismissed', 'dismissNotice']);
    TestBed.configureTestingModule({
      providers: [
        { provide: ProcessHeatingUiService, useValue: { mainView, canContinue: signal(true), canGoBack: signal(true), blockedReason: signal('Fix invalid inputs in: Wall'), canVisitView: () => false } },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            assessment$: null,
            settingsSignal: signal(undefined),
            processHeatingSignal: processHeating,
            scenarioSettings: () => ({ energySourceType: 'Fuel' }),
            getModifications: (phast: PHAST) => (phast?.modifications ?? []) as ProcessHeatingModification[],
            get assessmentValue(): Assessment {
              return { id: 7, phast: processHeating() } as unknown as Assessment;
            },
          },
        },
        { provide: AssessmentService, useValue: dashboardAssessmentService },
        { provide: ClassicViewChoiceService, useValue: classicViewChoiceService },
        { provide: TabNavHelper, useValue: { isLinkDisabled: () => true } },
        { provide: DashboardService, useValue: {} },
        { provide: ModalDialogService, useValue: modalDialogService },
      ],
    });
    component = createComponent();
  });

  it('keeps the shown view enabled while the baseline is invalid', () => {
    expect(component.isLinkDisabled(ASSESSMENT_LINK)).toBeFalse();
  });

  it('disables the other blocked views', () => {
    expect(component.isLinkDisabled(REPORT_LINK)).toBeTrue();
  });

  it('offers Classic View unless a modification is on another energy source', () => {
    processHeating.set({ name: 'Baseline', modifications: [{ id: 'm1', scenarioOverrides: { name: 'Mod 1' } }] as never });
    expect(component.canOpenInClassicView()).toBeTrue();

    processHeating.set({ name: 'Baseline', modifications: [{ id: 'm1', scenarioOverrides: {}, energySource: { energySourceType: 'Steam' } }] as never });
    expect(component.canOpenInClassicView()).toBeFalse();
  });

  it('names the modifications on another energy source that keep the assessment out of Classic View', () => {
    processHeating.set({
      name: 'Baseline',
      modifications: [
        { id: 'm1', scenarioOverrides: { name: 'Steam boiler' }, energySource: { energySourceType: 'Steam' } },
        { id: 'm2', scenarioOverrides: { name: 'Same fuel' } },
      ],
    } as never);
    expect(component.otherEnergySourceNoticeMessage()).toMatch(/^Steam boiler uses a different energy source than the baseline\./);

    processHeating.set({
      name: 'Baseline',
      modifications: [
        { id: 'm1', scenarioOverrides: { name: 'Steam boiler' }, energySource: { energySourceType: 'Steam' } },
        { id: 'm2', scenarioOverrides: { name: 'Induction' }, energySource: { energySourceType: 'Electricity' } },
      ],
    } as never);
    expect(component.otherEnergySourceNoticeMessage()).toMatch(/^Steam boiler, Induction use a different energy source than the baseline\./);
  });

  it('says Classic View is available until it is removed in a future release', () => {
    expect(component.classicViewNoticeMessage).toContain('until it is removed in a future release');
  });

  it('shows the Classic View notice until the user dismisses it', () => {
    processHeating.set({ name: 'Baseline', modifications: [{ id: 'm1', scenarioOverrides: { name: 'Mod 1' } }] as never });
    expect(component.showClassicViewNotice()).toBeTrue();

    component.dismissClassicViewNotice();

    expect(classicViewChoiceService.dismissNotice).toHaveBeenCalled();
    expect(component.showClassicViewNotice()).toBeFalse();
  });

  it('hides the Classic View notice the user dismissed before', () => {
    classicViewChoiceService.isNoticeDismissed.and.returnValue(true);

    expect(createComponent().showClassicViewNotice()).toBeFalse();
  });

  it('hides the Classic View notice when Classic View cannot open the assessment', () => {
    processHeating.set({ name: 'Baseline', modifications: [{ id: 'm1', scenarioOverrides: {}, energySource: { energySourceType: 'Steam' } }] as never });

    expect(component.showClassicViewNotice()).toBeFalse();
  });

  describe('export and share', () => {
    beforeEach(() => {
      processHeating.set({ name: 'Baseline', modifications: [{ id: 'm1', scenarioOverrides: { name: 'Edited here' } }] as never });
    });

    function savedModification(): LegacyModification {
      return withLegacyCopies(processHeating()).modifications[0] as unknown as LegacyModification;
    }

    it('exports the legacy copies a save writes, not the in-memory ones', () => {
      component.openExportModal();

      const [dialog, config] = modalDialogService.openModal.calls.mostRecent().args;
      const exported = (config.data as { assessment: Assessment }).assessment;
      expect(dialog).toBe(ExportItemComponent as never);
      expect(exported.phast.modifications[0] as unknown as LegacyModification).toEqual(savedModification());
    });

    it('attaches the legacy copies a save writes when sharing', () => {
      component.openShareDataModal();

      const [dialog, config] = modalDialogService.openModal.calls.mostRecent().args;
      const attached = (config.data as { measurItemAttachment: { itemData: Assessment } }).measurItemAttachment.itemData;
      expect(dialog).toBe(ShareDataDialogComponent as never);
      expect(attached.phast.modifications[0] as unknown as LegacyModification).toEqual(savedModification());
    });
  });

  it('remembers Classic View and opens it with the legacy copies leaving will save', () => {
    processHeating.set({ name: 'Baseline', modifications: [{ id: 'created', scenarioOverrides: { name: 'Created here' } }] as never });

    component.openInClassicView();

    expect(classicViewChoiceService.rememberModule).toHaveBeenCalledWith(7, 'phast');
    const [opened, , , phastModule] = dashboardAssessmentService.goToAssessment.calls.mostRecent().args;
    expect(phastModule).toBe('phast');
    expect((opened.phast.modifications[0] as unknown as LegacyModification).phast.name).toBe('Created here');
  });
});
