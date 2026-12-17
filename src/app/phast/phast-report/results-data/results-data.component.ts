import { Component, OnInit, Input, SimpleChanges, ViewChild, ElementRef, inject, Signal } from '@angular/core';
import { FeatureFlagService } from '../../../shared/feature-flag.service';
import { PHAST, PhastResults, ShowResultsCategories, Modification, ExecutiveSummary } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { PhastResultsService } from '../../phast-results.service';
import { Subscription } from 'rxjs';
import { PhastValidService } from '../../phast-valid.service';
import { PhastReportRollupService } from '../../../report-rollup/phast-report-rollup.service';
import { ExecutiveSummaryService } from '../executive-summary.service';
import { ConvertPhastService } from '../../convert-phast.service';
import { isElectricArcFurnace, withEnergySource } from '../../../process-heating-assessment/services/scenario-settings.util';

@Component({
    selector: 'app-results-data',
    templateUrl: './results-data.component.html',
    styleUrls: ['./results-data.component.css'],
    standalone: false
})
export class ResultsDataComponent implements OnInit {
  private featureFlagService = inject(FeatureFlagService);
  showOperationalImpacts: Signal<boolean> = this.featureFlagService.showOperationalImpacts;

  @Input()
  settings: Settings;
  @Input()
  phast: PHAST;
  @Input()
  inPhast: boolean;
  @Input()
  assessment: Assessment;
  @Input()
  toggleCalculate: boolean;
  @Input()
  inSetup: boolean;
  @Input()
  modification: Modification;
  @Input()
  inReport: boolean;
  @Input()
  modificationIndex: number;
  
  baseLineResults: PhastResults;
  modificationResults: Array<PhastResults>;
  phastMods: Array<Modification>;
  showResultsCats: ShowResultsCategories;
  baselineIsEaf: boolean;
  modificationIsEaf: Array<boolean> = [];
  showEafElectricalDelivered: boolean;
  showStandardElectricalDelivered: boolean;
  lossUnit: string;
  selectedModificationIndex: number;
  decimalCount: string;
  numMods: number = 0;
  selectedPhastsSub: Subscription;

  @ViewChild('copyTable', { static: false }) copyTable: ElementRef;  
  copyTableString: any;

  constructor(private phastResultsService: PhastResultsService, 
              private executiveSummaryService: ExecutiveSummaryService,
              private convertPhastService: ConvertPhastService,
              private phastReportRollupService: PhastReportRollupService,
              private phastValidService: PhastValidService) { }

  ngOnInit() {
    this.getResults();
    if (this.settings.energyResultUnit === 'kWh') {
      this.lossUnit = 'kWh/hr';
    } else {
      this.lossUnit = this.settings.energyResultUnit + '/hr';
    }

    if (this.inReport) {
      this.selectedPhastsSub = this.phastReportRollupService.selectedPhasts.subscribe(val => {
        if (val) {
          val.forEach(assessment => {
            if (assessment.assessmentId === this.assessment.id) {
              this.selectedModificationIndex = assessment.selectedIndex;
            }
          });
        }
      });
    }

    if (this.phast.modifications) {
      this.numMods = this.phast.modifications.length;
    }

    this.setSigFigsCount();
  }


  ngOnChanges(changes: SimpleChanges) {
    if (changes.toggleCalculate) {
      this.getResults();
    }
    if (changes.modificationIndex) {
      this.getResults();
    }
  }

  ngOnDestroy() {
    if (this.selectedPhastsSub) {this.selectedPhastsSub.unsubscribe(); }
  }

  useModification() {
    this.phastReportRollupService.updateSelectedPhasts({ assessment: this.assessment, settings: this.settings }, this.selectedModificationIndex);
  }

  getResults() {
    this.modificationResults = new Array<PhastResults>();
    const shownModifications = this.inReport ? (this.phast.modifications ?? []) : [this.modification].filter(Boolean);
    const reportedModificationSettings = shownModifications.map(mod => withEnergySource(this.settings, mod.energySource));
    this.setResultCategories(reportedModificationSettings);
    if (this.phast.losses) {
      this.baseLineResults = this.phastResultsService.getResults(this.phast, this.settings);
      if (this.settings.furnaceType == "Electric Arc Furnace (EAF)") {
        this.baseLineResults = this.convertPhastService.convertEAFEnergyUsed(this.baseLineResults, this.settings);
      }
      if (this.phast.modifications && this.inReport) {
        this.phastMods = this.phast.modifications;
        if (this.phast.modifications.length !== 0) {
          this.phast.modifications.forEach((mod, index) => {
            const modSettings = reportedModificationSettings[index];
            mod.phast.valid = this.phastValidService.checkValid(mod.phast, modSettings);
            let modResults: PhastResults = this.phastResultsService.getResults(mod.phast, modSettings);
            if (modSettings.furnaceType == "Electric Arc Furnace (EAF)") {
              modResults = this.convertPhastService.convertEAFEnergyUsed(modResults, modSettings);
            }
            modResults.co2EmissionsOutput.emissionsSavings = this.baseLineResults.co2EmissionsOutput.hourlyTotalEmissionOutput - modResults.co2EmissionsOutput.hourlyTotalEmissionOutput;
            this.modificationResults.push(modResults);
          });
        }
      } else if (this.modification && !this.inSetup && !this.inReport) {
        this.modification.phast.valid = this.phastValidService.checkValid(this.modification.phast, reportedModificationSettings[0]);
        let modificationResults: PhastResults = this.phastResultsService.getResults(this.modification.phast, reportedModificationSettings[0]);
        modificationResults.co2EmissionsOutput.emissionsSavings = this.baseLineResults.co2EmissionsOutput.hourlyTotalEmissionOutput - modificationResults.co2EmissionsOutput.hourlyTotalEmissionOutput;
        this.modificationResults.push(modificationResults);
      }
    } else {
      this.baseLineResults = this.phastResultsService.initResults();
    }
  }

  /**
   * @param modificationSettings settings of each modification shown, with its own energy source applied
   */
  private setResultCategories(modificationSettings: Array<Settings>): void {
    this.showResultsCats = this.phastResultsService.getAnyScenarioResultCategories([this.settings, ...modificationSettings]);
    this.baselineIsEaf = isElectricArcFurnace(this.settings);
    this.modificationIsEaf = modificationSettings.map(isElectricArcFurnace);
    const isElectric = (settings: Settings) => settings.energySourceType === 'Electricity';
    const scenarioSettings = [this.settings, ...modificationSettings];
    this.showEafElectricalDelivered = scenarioSettings.some(isElectricArcFurnace);
    this.showStandardElectricalDelivered = scenarioSettings.some(settings => isElectric(settings) && !isElectricArcFurnace(settings));
  }

  setSigFigsCount() {
    if (this.settings.energyResultUnit !== undefined) {
      if (this.settings.energyResultUnit.trim() === 'MMBtu' || this.settings.energyResultUnit.trim() === 'GJ' || this.settings.energyResultUnit.trim() === 'kWh') {
        this.decimalCount = '1.2-2';
      }
      else {
        this.decimalCount = '1.0-0';
      }
    }
  }
  updateCopyTableString() {
    this.copyTableString = this.copyTable.nativeElement.innerText;
  }
}
