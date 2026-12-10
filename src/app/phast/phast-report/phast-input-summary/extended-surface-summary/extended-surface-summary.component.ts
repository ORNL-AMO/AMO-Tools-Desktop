import { Component, OnInit, Input, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { PHAST } from '../../../../shared/models/phast/phast';
import { Settings } from '../../../../shared/models/settings';
import { pairScenarioLosses } from '../../scenario-loss-pairing.util';
@Component({
    selector: 'app-extended-surface-summary',
    templateUrl: './extended-surface-summary.component.html',
    styleUrls: ['./extended-surface-summary.component.css'],
    standalone: false
})
export class ExtendedSurfaceSummaryComponent implements OnInit {
  @Input()
  phast: PHAST;
  @Input()
  settings: Settings;
  @Input()
  printView: boolean;

  lossData: Array<any>;
  numLosses: number = 0;
  collapse: boolean = true;

  surfaceAreaDiff: Array<boolean>;
  surfaceTemperatureDiff: Array<boolean>;
  ambientTemperatureDiff: Array<boolean>;
  surfaceEmissivityDiff: Array<boolean>;
  numMods: number = 0;
  
  @ViewChild('copyTable', { static: false }) copyTable: ElementRef;  
  copyTableString: any;

  constructor(private cd: ChangeDetectorRef) { }

  ngOnInit() {
    this.surfaceAreaDiff = new Array();
    this.surfaceTemperatureDiff = new Array();
    this.ambientTemperatureDiff = new Array();
    this.surfaceEmissivityDiff = new Array();

    this.lossData = new Array();
    if (this.phast.losses) {
      if (this.phast.modifications) {
        this.numMods = this.phast.modifications.length;
      }
      const scenarioLosses = pairScenarioLosses(this.phast.losses.extendedSurfaces, (this.phast.modifications ?? []).map(mod => mod.phast.losses.extendedSurfaces));
      if (scenarioLosses.length) {
        this.numLosses = scenarioLosses.length;
        scenarioLosses.forEach(({ baseline: loss, modifications }) => {
          let modificationData = modifications.map(modLoss => modLoss ?? {});
          this.lossData.push({
            baseline: loss ?? {},
            modifications: modificationData
          });
          //initialize array values for every defined loss
          this.surfaceAreaDiff.push(false);
          this.surfaceTemperatureDiff.push(false);
          this.ambientTemperatureDiff.push(false);
          this.surfaceEmissivityDiff.push(false);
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
