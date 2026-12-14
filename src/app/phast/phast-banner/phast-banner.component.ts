import { Component, OnInit, Input } from '@angular/core';
import { Assessment } from '../../shared/models/assessment';
import { PhastService } from '../phast.service';
import { Settings } from '../../shared/models/settings';
import { Subscription } from 'rxjs';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { SecurityAndPrivacyItemComponent } from '../../shared/security-and-privacy/security-and-privacy-item/security-and-privacy-item.component';
import { DashboardService } from '../../dashboard/dashboard.service';
import { EmailMeasurDataService } from '../../shared/email-measur-data/email-measur-data.service';
import { CoreService } from '../../core/core.service';
import { AssessmentService } from '../../dashboard/assessment.service';
import { ClassicViewChoiceService } from '../../process-heating-assessment/services/classic-view-choice.service';
import { CLASSIC_VIEW_AVAILABLE_UNTIL } from '../../process-heating-assessment/services/legacy-phast-assessment.util';
@Component({
  selector: 'app-phast-banner',
  templateUrl: './phast-banner.component.html',
  styleUrls: ['./phast-banner.component.css'],
  standalone: false
})
export class PhastBannerComponent implements OnInit {
  @Input()
  assessment: Assessment;
  @Input()
  settings: Settings;

  mainTab: string;
  mainTabSub: Subscription;
  bannerCollapsed: boolean = true;
  readonly processHeatingNoticeMessage = `Classic View, the previous version of Process Heating, is available until ${CLASSIC_VIEW_AVAILABLE_UNTIL}. The new Process Heating includes minor calculation upgrades and new features.`;
  constructor(private phastService: PhastService,
    private emailMeasurDataService: EmailMeasurDataService,
    private dashboardService: DashboardService, private modalDialogService: ModalDialogService,
    private coreService: CoreService, private assessmentService: AssessmentService,
    private classicViewChoiceService: ClassicViewChoiceService) { }

  ngOnInit() {
    this.mainTabSub = this.phastService.mainTab.subscribe(val => {
      this.mainTab = val;
    });
  }

  ngOnDestroy() {
    this.mainTabSub.unsubscribe();
  }

  /** Clears the remembered Classic View choice, so the sidebar, card, rollup and Treasure Hunt open Process Heating too. */
  openInProcessHeating(): void {
    this.classicViewChoiceService.rememberModule(this.assessment.id, 'process-heating');
    this.assessmentService.goToAssessment(this.assessment, undefined, undefined, 'process-heating');
  }

  navigateHome() {
    this.dashboardService.navigateWithSidebarOptions('/landing-screen', { shouldCollapse: false });
  }

  showSecurityAndPrivacyModal() {
    // Collapse banner to prevent it from reopening the modal on mobile when dismissed
    this.bannerCollapsed = true;
    this.modalDialogService.openModal(
      SecurityAndPrivacyItemComponent,
      SecurityAndPrivacyItemComponent.getDialogConfig()
    );
  }

  changeTab(str: string) {
    if (str === 'baseline' || str === 'calculators') {
      this.phastService.mainTab.next(str);
    } else if (this.assessment.phast.setupDone) {
      this.phastService.mainTab.next(str);
    }
    this.collapseBanner();
  }

  collapseBanner() {
    this.bannerCollapsed = !this.bannerCollapsed;
    window.dispatchEvent(new Event("resize"));
  }

  back() {
    if (this.mainTab == 'calculators') {
      this.phastService.mainTab.next('sankey');
    } else if (this.mainTab == 'sankey') {
      this.phastService.mainTab.next('report');
    } else if (this.mainTab == 'report') {
      this.phastService.mainTab.next('diagram');
    } else if (this.mainTab == 'diagram') {
      this.phastService.mainTab.next('assessment');
    } else if (this.mainTab == 'assessment') {
      this.phastService.mainTab.next('baseline');
    }
  }

  continue() {
    if (this.mainTab == 'baseline') {
      this.phastService.mainTab.next('assessment');
    } else if (this.mainTab == 'assessment') {
      this.phastService.mainTab.next('diagram');
    } else if (this.mainTab == 'diagram') {
      this.phastService.mainTab.next('report');
    } else if (this.mainTab == 'report') {
      this.phastService.mainTab.next('sankey');
    } else if (this.mainTab == 'sankey') {
      this.phastService.mainTab.next('calculators');
    }
  }

  openExportModal() {
    this.phastService.showExportModal.next(true);
  }
  
  openShareDataModal() {
    this.emailMeasurDataService.measurItemAttachment = {
      itemType: 'assessment',
      itemName: this.assessment.name,
      itemData: this.assessment
    }
    this.emailMeasurDataService.emailItemType.next('PHAST');
    this.coreService.showShareDataModal.next(true);
  }
}
