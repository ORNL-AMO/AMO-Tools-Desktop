import { Component, OnInit, Input, ViewChild } from '@angular/core';
import { Assessment } from '../../../../../shared/models/assessment';
import { ExecutiveSummary } from '../../../../../shared/models/phast/phast';
import { ExecutiveSummaryService } from '../../../../../phast/phast-report/executive-summary.service';
import { Settings } from '../../../../../shared/models/settings';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { SettingsDbService } from '../../../../../indexedDb/settings-db.service';
import { AssessmentService } from '../../../../assessment.service';
import { canOpenInLegacyPhast, PhastModuleChoice, phastModuleFor, toLegacyPhastAssessment } from '../../../../../process-heating-assessment/services/legacy-phast-assessment.util';
import { ClassicViewChoiceService } from '../../../../../process-heating-assessment/services/classic-view-choice.service';
import { withEnergySource } from '../../../../../process-heating-assessment/services/scenario-settings.util';


@Component({
    selector: 'app-phast-summary-card',
    templateUrl: './phast-summary-card.component.html',
    styleUrls: ['./phast-summary-card.component.css'],
    standalone: false
})
export class PhastSummaryCardComponent implements OnInit {
    @Input()
    assessment: Assessment;

    @ViewChild('reportModal', { static: false }) public reportModal: ModalDirective;

    legacyAssessment: Assessment;
    phastResults: ExecutiveSummary;
    modResults: ExecutiveSummary;
    settings: Settings;
    numMods: number = 0;
    setupDone: boolean;
    showReport: boolean = false;
    canOpenInClassicView: boolean;
    opensInClassicView: boolean;
    constructor(private executiveSummaryService: ExecutiveSummaryService, private settingsDbService: SettingsDbService, private assessmentService: AssessmentService,
        private classicViewChoiceService: ClassicViewChoiceService) { }

    ngOnInit() {
        this.canOpenInClassicView = canOpenInLegacyPhast(this.assessment.phast);
        this.opensInClassicView = phastModuleFor(this.assessment.phast, this.classicViewChoiceService.rememberedModule(this.assessment.id)) === 'phast';
        this.settings = this.settingsDbService.getByAssessmentId(this.assessment);
        this.legacyAssessment = toLegacyPhastAssessment(this.assessment, this.settings);
        this.setupDone = this.legacyAssessment.phast.setupDone;
        if (this.setupDone) {
            this.phastResults = this.executiveSummaryService.getSummary(this.legacyAssessment.phast, false, this.settings, this.legacyAssessment.phast);
            let tmpSavings = 0;
            if (this.legacyAssessment.phast.modifications) {
                this.numMods = this.legacyAssessment.phast.modifications.length;
                this.legacyAssessment.phast.modifications.forEach(mod => {
                    let tempVal = this.executiveSummaryService.getSummary(mod.phast, true, withEnergySource(this.settings, mod.energySource), this.legacyAssessment.phast, this.phastResults);
                    if (tempVal.annualCostSavings > tmpSavings) {
                        tmpSavings = tempVal.annualCostSavings;
                        this.modResults = tempVal;
                    }
                });
            }
        }
    }

    goToAssessment(assessment: Assessment, str?: string, str2?: string) {
        this.assessmentService.goToAssessment(assessment, str, str2);
    }

    /** The choice is remembered, so the sidebar, card, rollup and Treasure Hunt open the assessment in the same module. */
    openInModule(phastModule: PhastModuleChoice) {
        this.classicViewChoiceService.rememberModule(this.assessment.id, phastModule);
        this.assessmentService.goToAssessment(this.assessment, 'baseline', undefined, phastModule);
    }

    showReportModal() {
        this.showReport = true;
        this.reportModal.show();
    }

    hideReportModal() {
        this.reportModal.hide();
        this.showReport = false;
    }
}
