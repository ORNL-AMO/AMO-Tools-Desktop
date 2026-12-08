import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DashboardService } from '../../dashboard/dashboard.service';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { MainView, ViewLink } from '../models/views';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { TabNavHelper } from '../services/tab-nav-helper.service';
import { ProcessHeatingBannerComponent } from './process-heating-banner.component';

describe('ProcessHeatingBannerComponent', () => {
  const ASSESSMENT_LINK: ViewLink = { view: MainView.ASSESSMENT, label: 'Assessment' };
  const REPORT_LINK: ViewLink = { view: MainView.REPORT, label: 'Report' };
  let component: ProcessHeatingBannerComponent;
  const mainView = signal<string>(MainView.ASSESSMENT);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ProcessHeatingUiService, useValue: { mainView, canContinue: signal(true), canGoBack: signal(true), blockedReason: signal('Fix invalid inputs in: Wall') } },
        { provide: ProcessHeatingAssessmentService, useValue: { assessment$: null, settingsSignal: signal(undefined) } },
        { provide: TabNavHelper, useValue: { isLinkDisabled: () => true } },
        { provide: DashboardService, useValue: {} },
        { provide: ModalDialogService, useValue: {} },
      ],
    });
    component = TestBed.runInInjectionContext(() => new ProcessHeatingBannerComponent());
  });

  it('keeps the shown view enabled while the baseline is invalid', () => {
    expect(component.isLinkDisabled(ASSESSMENT_LINK)).toBeFalse();
  });

  it('disables the other blocked views', () => {
    expect(component.isLinkDisabled(REPORT_LINK)).toBeTrue();
  });
});
