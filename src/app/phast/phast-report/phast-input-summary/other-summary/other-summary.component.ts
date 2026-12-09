import { Component, OnInit, Input, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { PHAST } from '../../../../shared/models/phast/phast';
import { Settings } from '../../../../shared/models/settings';
import { pairScenarioLosses } from '../../scenario-loss-pairing.util';
@Component({
    selector: 'app-other-summary',
    templateUrl: './other-summary.component.html',
    styleUrls: ['./other-summary.component.css'],
    standalone: false
})
export class OtherSummaryComponent implements OnInit {
  @Input()
  phast: PHAST;
  @Input()
  settings: Settings;
  @Input()
  printView: boolean;

  numLosses: number = 0;
  collapse: boolean = true;
  lossData: Array<any>;

  openingTypeDiff: Array<boolean>;
  heatLossDiff: Array<boolean>;
  numMods: number = 0;
  
  @ViewChild('copyTable', { static: false }) copyTable: ElementRef;  
  copyTableString: any;

  constructor(private cd: ChangeDetectorRef) { }

  ngOnInit() {
    this.openingTypeDiff = new Array();
    this.heatLossDiff = new Array();

    this.lossData = new Array();
    if (this.phast.losses) {
      if (this.phast.modifications) {
        this.numMods = this.phast.modifications.length;
      }
      const scenarioLosses = pairScenarioLosses(this.phast.losses.otherLosses, (this.phast.modifications ?? []).map(mod => mod.phast.losses.otherLosses));
      if (scenarioLosses.length) {
        this.numLosses = scenarioLosses.length;
        scenarioLosses.forEach(({ baseline: loss, modifications }) => {
          let modificationData = modifications.map(modLoss => modLoss ?? {});
          this.lossData.push({
            baseline: loss ?? {},
            modifications: modificationData
          });
          //initialize array values for every defined loss
          this.openingTypeDiff.push(false);
          this.heatLossDiff.push(false);
        });
      }
    }
  }

  //function used to check if baseline and modification values are different
  //called from html
  //diffBool is name of corresponding input boolean to indicate different
  checkDiff(baselineVal: any, modificationVal: any, diffBool: string, modIndex: number) {
    if (baselineVal !== modificationVal) {
      //this[diffBool] gets corresponding variable
      //only set true once
      if (this[diffBool][modIndex] !== true) {
        //set true/different
        this[diffBool][modIndex] = true;
        //tell html to detect change
        this.cd.detectChanges();
      }
      return true;
    } else {
      return false;
    }
  }

  toggleCollapse() {
    this.collapse = !this.collapse;
  }
  
  updateCopyTableString() {
    this.copyTableString = this.copyTable.nativeElement.innerText;
  }
  
}
