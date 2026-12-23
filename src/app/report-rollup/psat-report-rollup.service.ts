import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { PsatService } from '../psat/psat.service';
import { PSAT, PsatInputs, PsatOutputs } from '../shared/models/psat';
import { AllPsatResultsData, PsatCompare, PsatResultsData, ReportItem, ReportUtilityTotal } from './report-rollup-models';
import * as _ from 'lodash';
import { Settings } from '../shared/models/settings';
import { ConvertUnitsService } from '../shared/convert-units/convert-units.service';
import { usablePumpEfficiency } from '../shared/pump-efficiency';

@Injectable()
export class PsatReportRollupService {
  psatAssessments: BehaviorSubject<Array<ReportItem>>;
  selectedPsats: BehaviorSubject<Array<PsatCompare>>;
  selectedPsatResults: Array<PsatResultsData>;
  allPsatResults: Array<AllPsatResultsData>;
  totals: ReportUtilityTotal;
  constructor(private psatService: PsatService, private convertUnitsService: ConvertUnitsService) {
    this.initSummary();
  }

  initSummary() {
    this.psatAssessments = new BehaviorSubject<Array<ReportItem>>(new Array<ReportItem>());
    this.selectedPsats = new BehaviorSubject<Array<PsatCompare>>(new Array<PsatCompare>());
    this.selectedPsatResults = new Array<PsatResultsData>();
    this.allPsatResults = new Array<AllPsatResultsData>();
    this.totals = {
      totalEnergy: 0,
      totalCost: 0,
      savingPotential: 0,
      energySavingsPotential: 0,
      fuelEnergy: 0,
      electricityEnergy: 0,
      carbonEmissions: 0,
      carbonSavings: 0
    }
  }

  //USED FOR PSAT SUMMARY
  initPsatCompare() {
    let tmpResults: Array<PsatCompare> = new Array<PsatCompare>();
    this.allPsatResults.forEach(result => {
      let minCost = _.minBy(result.modificationResults, modification => modification?.annual_cost);
      let modIndex = minCost ? result.modificationResults.indexOf(minCost) : -1;
      let psatAssessments = this.psatAssessments.value;
      let assessmentIndex = _.findIndex(psatAssessments, (val) => { return val.assessment.id === result.assessmentId; });
      let item = psatAssessments[assessmentIndex];
      if (result.isBaseline || modIndex === -1) {
        tmpResults.push({ baseline: item.assessment.psat, modification: item.assessment.psat, assessmentId: result.assessmentId, selectedIndex: -1, name: item.assessment.name, assessment: item.assessment, settings: item.settings });
      } else {
        tmpResults.push({ baseline: item.assessment.psat, modification: item.assessment.psat.modifications[modIndex].psat, assessmentId: result.assessmentId, selectedIndex: modIndex, name: item.assessment.name, assessment: item.assessment, settings: item.settings });
      }
    });
    this.selectedPsats.next(tmpResults);
  }

  updateSelectedPsats(item: ReportItem, modIndex: number) {
    let tmpSelected = this.selectedPsats.value;
    if (modIndex !== -1) {
      let selectedIndex = _.findIndex(tmpSelected, { assessmentId: item.assessment.id });
      tmpSelected.splice(selectedIndex, 1, { baseline: item.assessment.psat, modification: item.assessment.psat.modifications[modIndex].psat, assessmentId: item.assessment.id, selectedIndex: modIndex, name: item.assessment.name, assessment: item.assessment, settings: item.settings });
    } else {
      let selectedIndex = _.findIndex(tmpSelected, { assessmentId: item.assessment.id });
      tmpSelected.splice(selectedIndex, 1, { baseline: item.assessment.psat, modification: item.assessment.psat, assessmentId: item.assessment.id, selectedIndex: modIndex, name: item.assessment.name, assessment: item.assessment, settings: item.settings });
    }
    this.selectedPsats.next(tmpSelected);
  }

  setAllPsatResults(psatArr: Array<ReportItem>) {
    this.allPsatResults = new Array<AllPsatResultsData>();
    psatArr.forEach(val => {
      if (val.assessment.psat.setupDone) {
        let baselineResults = this.psatService.resultsExisting(JSON.parse(JSON.stringify(val.assessment.psat.inputs)), val.settings);
        if (val.assessment.psat.modifications) {
          if (val.assessment.psat.modifications.length !== 0) {
            let modResultsArr = new Array<PsatOutputs>();
            val.assessment.psat.modifications.forEach(mod => {
              modResultsArr.push(this.getModificationResults(mod.psat, val.settings));
            });
            this.allPsatResults.push({ baselineResults: baselineResults, modificationResults: modResultsArr, assessmentId: val.assessment.id });
          } else {
            let modResultsArr = new Array<PsatOutputs>();
            modResultsArr.push(baselineResults);
            this.allPsatResults.push({ baselineResults: baselineResults, modificationResults: modResultsArr, assessmentId: val.assessment.id, isBaseline: true });
          }
        } else {
          let modResultsArr = new Array<PsatOutputs>();
          modResultsArr.push(baselineResults);
          this.allPsatResults.push({ baselineResults: baselineResults, modificationResults: modResultsArr, assessmentId: val.assessment.id, isBaseline: true });
        }
      }
    });
  }

  setResultsFromSelected(selectedPsats: Array<PsatCompare>) {
    this.selectedPsatResults = new Array<PsatResultsData>();
    selectedPsats.forEach(val => {
      let baselineResults: PsatOutputs = this.psatService.resultsExisting(JSON.parse(JSON.stringify(val.baseline.inputs)), val.settings);
      const modificationResults = val.selectedIndex === -1 ? baselineResults : this.getModificationResults(val.modification, val.settings);
      if (!modificationResults) { return; }
      this.selectedPsatResults.push({ baselineResults: baselineResults, modificationResults: modificationResults, assessmentId: val.assessmentId, name: val.name, modName: val.modification.name, baseline: val.baseline, modification: val.modification, settings: val.settings });
    });
  }

  private getModificationResults(psat: PSAT, settings: Settings): PsatOutputs | undefined {
    const input: PsatInputs = JSON.parse(JSON.stringify(psat.inputs));
    if (input.whatIfScenario === false) { return this.psatService.resultsExisting(input, settings); }
    if (this.psatService.usesHiEstimate(input) && !usablePumpEfficiency(this.psatService.getEfficiencyForDuty(input, settings))) {
      return undefined;
    }
    return this.psatService.resultsModified(input, settings);
  }

  setTotals(settings: Settings) {
    let sumSavings = 0;
    let sumEnergy = 0;
    let sumCost = 0;
    let sumEnergySavings = 0;
    let sumCo2Emissions = 0;
    let sumCo2Savings = 0;
    this.selectedPsatResults.forEach(result => {
      let diffCost = result.baselineResults.annual_cost - result.modificationResults.annual_cost;
      sumSavings += diffCost;
      sumCost += result.modificationResults.annual_cost;
      let diffEnergy = result.baselineResults.annual_energy - result.modificationResults.annual_energy;
      sumEnergySavings += diffEnergy;
      sumEnergy += result.modificationResults.annual_energy;
      let diffCO2 = result.baselineResults.co2EmissionsOutput - result.modificationResults.co2EmissionsOutput;
      sumCo2Savings += diffCO2;
      sumCo2Emissions += result.modificationResults.co2EmissionsOutput;
    });
    sumEnergySavings = this.convertUnitsService.value(sumEnergySavings).from('MWh').to(settings.pumpsRollupUnit);
    sumEnergy = this.convertUnitsService.value(sumEnergy).from('MWh').to(settings.pumpsRollupUnit);
    this.totals = {
      totalEnergy: sumEnergy,
      totalCost: sumCost,
      energySavingsPotential: sumEnergySavings,
      savingPotential: sumSavings,
      electricityEnergy: sumEnergy + sumEnergySavings,
      fuelEnergy: 0,
      carbonEmissions: sumCo2Emissions,
      carbonSavings: sumCo2Savings
    }
  }
}

