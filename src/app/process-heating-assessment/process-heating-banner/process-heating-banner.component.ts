import { ChangeDetectionStrategy, Component, computed, inject, Signal, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { AssessmentService } from '../../dashboard/assessment.service';
import { DashboardService } from '../../dashboard/dashboard.service';
import { MAIN_VIEW_LINKS, MainView, ViewLink } from '../models/views';
import { getModificationName } from '../models/modification';
import { ClassicViewChoiceService } from '../services/classic-view-choice.service';
import { assessmentWithLegacyCopies } from '../services/legacy-phast-copy.util';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { TabNavHelper } from '../services/tab-nav-helper.service';
import { toLegacyJustifiAssessment } from '../services/legacy-justifi-assessment.util';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { SecurityAndPrivacyItemComponent } from '../../shared/security-and-privacy/security-and-privacy-item/security-and-privacy-item.component';
import { ExportItemComponent } from '../../shared/import-export/export-item/export-item.component';
import { ShareDataDialogComponent } from '../../shared/share-data-dialog/share-data-dialog.component';

@Component({
  selector: 'app-process-heating-banner',
  standalone: false,
  templateUrl: './process-heating-banner.component.html',
  styleUrl: './process-heating-banner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProcessHeatingBannerComponent {
  private readonly uiService = inject(ProcessHeatingUiService);
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly dashboardService = inject(DashboardService);
  private readonly tabNavHelper = inject(TabNavHelper);
  private readonly modalDialogService = inject(ModalDialogService);
  private readonly dashboardAssessmentService = inject(AssessmentService);
  private readonly classicViewChoiceService = inject(ClassicViewChoiceService);

  readonly MAIN_VIEW_LINKS = MAIN_VIEW_LINKS;
  readonly assessment$: Observable<Assessment> = this.assessmentService.assessment$;
  readonly mainView: Signal<string> = this.uiService.mainView;
  readonly canContinue: Signal<boolean> = this.uiService.canContinue;
  readonly canGoBack: Signal<boolean> = this.uiService.canGoBack;
  readonly blockedReason: Signal<string | undefined> = this.uiService.blockedReason;
  bannerCollapsed = true;

  private readonly otherEnergySourceModificationNames: Signal<string[]> = computed(() =>
    this.assessmentService.getModifications(this.assessmentService.processHeatingSignal())
      .filter(modification => modification.energySource)
      .map(modification => getModificationName(modification)));
  /** Every save writes a current Classic View copy, so only a modification on another energy source keeps the assessment out of Classic View. */
  readonly canOpenInClassicView: Signal<boolean> = computed(() => this.otherEnergySourceModificationNames().length === 0);
  readonly otherEnergySourceNoticeMessage: Signal<string> = computed(() => {
    const names = this.otherEnergySourceModificationNames();
    const verb = names.length === 1 ? 'uses' : 'use';
    return `${names.join(', ')} ${verb} a different energy source than the baseline. Classic View can't open this assessment, and it may not show correctly in older versions of MEASUR.`;
  });
  private readonly classicViewNoticeDismissed = signal(this.classicViewChoiceService.isNoticeDismissed());
  readonly showClassicViewNotice: Signal<boolean> = computed(() => this.canOpenInClassicView() && !this.classicViewNoticeDismissed());
  readonly classicViewNoticeMessage = 'The new Process Heating module has an enhanced workflow with refined calculations. You can switch back to the previous version, Classic View, until it is removed in a future release.';

  readonly furnaceSubtitle: Signal<string> = computed(() => {
    const settings = this.assessmentService.settingsSignal();
    if (!settings) {
      return '';
    }
    if (settings.energySourceType === 'Fuel') {
      return 'Fuel-fired';
    }
    if (settings.energySourceType === 'Steam') {
      return 'Steam-based';
    }
    return settings.furnaceType === 'Custom Electrotechnology' ? `${settings.furnaceType}: ${settings.customFurnaceName}` : settings.furnaceType;
  });

  navigateHome() {
    this.dashboardService.navigateWithSidebarOptions('/landing-screen', { shouldCollapse: false });
  }

  /**
   * Remembers the choice, then opens the assessment as leaving will save it: a modification created here has its
   * Classic View copy only once saved.
   */
  openInClassicView(): void {
    const assessment = this.assessmentService.assessmentValue;
    this.classicViewChoiceService.rememberModule(assessment.id, 'phast');
    this.dashboardAssessmentService.goToAssessment(assessmentWithLegacyCopies(assessment), undefined, undefined, 'phast');
  }

  dismissClassicViewNotice(): void {
    this.classicViewChoiceService.dismissNotice();
    this.classicViewNoticeDismissed.set(true);
  }

  collapseBanner() {
    this.bannerCollapsed = !this.bannerCollapsed;
    window.dispatchEvent(new Event('resize'));
  }

  showSecurityAndPrivacyModal(): void {
    this.bannerCollapsed = true;
    this.modalDialogService.openModal(SecurityAndPrivacyItemComponent, SecurityAndPrivacyItemComponent.getDialogConfig());
  }

  /** Exports the copies a save writes: the in-memory ones can be stale, and reopening a stale copy would undo later edits. */
  openExportModal(): void {
    this.bannerCollapsed = true;
    this.modalDialogService.openModal(ExportItemComponent, {
      width: '600px',
      data: { inAssessment: true, assessment: assessmentWithLegacyCopies(this.assessmentService.assessmentValue) },
    });
  }

  /** Attaches the copies a save writes, as `openExportModal` does. */
  openShareDataModal(): void {
    this.bannerCollapsed = true;
    const assessment = this.assessmentService.assessmentValue;
    this.modalDialogService.openModal(ShareDataDialogComponent, {
      width: '600px',
      data: {
        measurItemAttachment: { itemType: 'assessment', itemName: assessment.name, itemData: assessmentWithLegacyCopies(assessment) },
        justifiAssessment: toLegacyJustifiAssessment(assessment, this.uiService.canVisitView(MainView.REPORT), scenario => this.assessmentService.scenarioSettings(scenario)),
      },
    });
  }

  /** The current view's tab stays enabled: Expert View edits the baseline from Assessment, so it can turn invalid while shown. */
  isLinkDisabled(link: ViewLink): boolean {
    return link.view !== this.mainView() && this.tabNavHelper.isLinkDisabled(link);
  }

  handleCanNavigate(event: MouseEvent, link: ViewLink): boolean {
    return this.tabNavHelper.handleCanNavigate(event, link);
  }

  next() { this.uiService.continue(); }
  back() { this.uiService.back(); }
}
