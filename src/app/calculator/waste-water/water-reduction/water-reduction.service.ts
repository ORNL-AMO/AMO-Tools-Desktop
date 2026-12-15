import { Injectable } from '@angular/core';
import { WaterReductionData, WaterReductionCalculatorType, VolumeMeterMethodData, MeteredFlowMethodData, BucketMethodData, WaterOtherMethodData, WaterReductionResult, WaterReductionInput, WaterReductionResults } from '../../../shared/models/standalone';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { StandaloneService } from '../../standalone.service';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { GreaterThanValidator } from '../../../shared/validators/greater-than';

@Injectable()
export class WaterReductionService {

  baselineData: Array<WaterReductionData>;
  modificationData: Array<WaterReductionData>;
  operatingHours: OperatingHours;
  constructor(private formBuilder: UntypedFormBuilder, private convertUnitsService: ConvertUnitsService, private standaloneService: StandaloneService) { }

  initObject(index: number, settings: Settings, calculatorType: WaterReductionCalculatorType, operatingHours: OperatingHours): WaterReductionData {
    let defaultVolumeMeterMethodData: VolumeMeterMethodData = {
      finalMeterReading: 5842,
      initialMeterReading: 4235,
      elapsedTime: 15
    };
    let defaultMeteredFlowMethod: MeteredFlowMethodData = {
      meterReading: 100
    };
    let defaultBucketMethodData: BucketMethodData = {
      bucketVolume: 10,
      bucketFillTime: 20
    };
    let defaultOtherMethodData: WaterOtherMethodData = {
      consumption: 15000
    };

    let hoursPerYear: number = 8760;
    if (operatingHours) {
      hoursPerYear = operatingHours.hoursPerYear;
    }
    let waterCost: number = this.getDefaultWaterCostForForm(settings, calculatorType);
    let obj: WaterReductionData = {
      name: 'Equipment #' + (index + 1),
      hoursPerYear: hoursPerYear,
      waterCost: waterCost,
      measurementMethod: 0,
      meteredFlowMethodData: defaultMeteredFlowMethod,
      volumeMeterMethodData: defaultVolumeMeterMethodData,
      bucketMethodData: defaultBucketMethodData,
      otherMethodData: defaultOtherMethodData,
      calculatorType: calculatorType
    };
    if (calculatorType == 'both') {
      obj.wastewaterCost = this.getDefaultWaterCostForForm(settings, 'wastewater');
    }
    if (settings.unitsOfMeasure != 'Imperial') {
      obj = this.convertInitData(obj);
    }
    return obj;
  }

  getDefaultWaterCost(settings: Settings, calculatorType: WaterReductionCalculatorType): number {
    let waterCost: number = 0.005;
    if (settings) {
      if (calculatorType == 'wastewater' && settings.waterWasteCost) {
        waterCost = settings.waterWasteCost;
      }
      // "Both" uses the water unit cost here; its wastewater cost is a separate field
      else if (calculatorType != 'wastewater' && settings.waterCost) {
        waterCost = settings.waterCost;
      }
    }
    return waterCost;
  }

  // default cost in the units the form displays: Imperial $/gal, Metric $/L (settings already store $/L in Metric)
  getDefaultWaterCostForForm(settings: Settings, calculatorType: WaterReductionCalculatorType): number {
    let waterCost: number = this.getDefaultWaterCost(settings, calculatorType);
    if (settings.unitsOfMeasure != 'Imperial') {
      let settingsWaterCost: number = calculatorType == 'wastewater' ? settings.waterWasteCost : settings.waterCost;
      waterCost = settingsWaterCost ? settingsWaterCost : this.convertInitWaterCost(waterCost);
    }
    return waterCost;
  }

  // "Both" opportunities saved before the field existed fall back to the settings rate
  getWastewaterCost(inputObj: WaterReductionData, settings: Settings): number {
    return inputObj.wastewaterCost ?? this.getDefaultWaterCostForForm(settings, 'wastewater');
  }

  // $/gal -> $/L
  convertInitWaterCost(waterCost: number): number {
    let litersPerGallon = this.convertUnitsService.value(1).from('gal').to('L');
    return Number((waterCost / litersPerGallon).toFixed(6));
  }

  // Imperial defaults -> Metric form units: gpm -> L/min, gal -> L, gal/yr -> m3/yr
  convertInitData(inputData: WaterReductionData): WaterReductionData {
    inputData.meteredFlowMethodData.meterReading = this.convertUnitsService.value(inputData.meteredFlowMethodData.meterReading).from('gal').to('L');
    inputData.meteredFlowMethodData.meterReading = Number(inputData.meteredFlowMethodData.meterReading.toFixed(3));
    inputData.volumeMeterMethodData.finalMeterReading = this.convertUnitsService.value(inputData.volumeMeterMethodData.finalMeterReading).from('gal').to('L');
    inputData.volumeMeterMethodData.finalMeterReading = Number(inputData.volumeMeterMethodData.finalMeterReading.toFixed(3));
    inputData.volumeMeterMethodData.initialMeterReading = this.convertUnitsService.value(inputData.volumeMeterMethodData.initialMeterReading).from('gal').to('L');
    inputData.volumeMeterMethodData.initialMeterReading = Number(inputData.volumeMeterMethodData.initialMeterReading.toFixed(3));
    inputData.bucketMethodData.bucketVolume = this.convertUnitsService.value(inputData.bucketMethodData.bucketVolume).from('gal').to('L');
    inputData.bucketMethodData.bucketVolume = Number(inputData.bucketMethodData.bucketVolume.toFixed(3));
    inputData.otherMethodData.consumption = this.convertUnitsService.value(inputData.otherMethodData.consumption).from('gal').to('m3');
    inputData.otherMethodData.consumption = Number(inputData.otherMethodData.consumption.toFixed(3));
    return inputData;
  }

  getFormFromObj(inputObj: WaterReductionData, index: number, isBaseline: boolean, settings: Settings): UntypedFormGroup {
    let form: UntypedFormGroup = this.formBuilder.group({
      name: [inputObj.name, [Validators.required]],
      hoursPerYear: [inputObj.hoursPerYear, [Validators.required, Validators.min(0), Validators.max(8760)]],
      calculatorType: [{ value: inputObj.calculatorType ?? 'water', disabled: (index != 0 || !isBaseline) }],
      waterCost: [inputObj.waterCost, [Validators.required, Validators.min(0)]],
      wastewaterCost: [this.getWastewaterCost(inputObj, settings)],
      measurementMethod: [inputObj.measurementMethod],

      //volume meter method data
      initialMeterReading: [inputObj.volumeMeterMethodData.initialMeterReading],
      finalMeterReading: [inputObj.volumeMeterMethodData.finalMeterReading],
      elapsedTime: [inputObj.volumeMeterMethodData.elapsedTime],

      //metered flow method data
      meterReading: [inputObj.meteredFlowMethodData.meterReading],

      //bucket method data
      bucketVolume: [inputObj.bucketMethodData.bucketVolume],
      bucketFillTime: [inputObj.bucketMethodData.bucketFillTime],

      //water other method data
      consumption: [inputObj.otherMethodData.consumption],
    });
    form = this.setValidators(form);

    return form;
  }

  setValidators(form: UntypedFormGroup): UntypedFormGroup {
    switch (form.controls.measurementMethod.value) {
      case 0:
        form.controls.initialMeterReading.setValidators([Validators.required, Validators.min(0)]);
        form.controls.finalMeterReading.setValidators([Validators.required, Validators.min(0)]);
        form.controls.elapsedTime.setValidators([Validators.required, Validators.min(0)]);
        break;
      case 1:
        form.controls.meterReading.setValidators([Validators.required, Validators.min(0)]);
        break;
      case 2:
        form.controls.bucketVolume.setValidators([Validators.required, Validators.min(0)]);
        form.controls.bucketFillTime.setValidators([Validators.required, Validators.min(0)]);
        break;
      case 3:
        form.controls.consumption.setValidators([Validators.required, Validators.min(0)]);
        break;
    }
    if (form.controls.calculatorType.value == 'both') {
      form.controls.wastewaterCost.setValidators([Validators.required, Validators.min(0)]);
    } else {
      form.controls.wastewaterCost.clearValidators();
    }
    form.controls.wastewaterCost.updateValueAndValidity();
    return form;
  }

  getObjFromForm(form: UntypedFormGroup): WaterReductionData {
    let volumeMeterMethodData: VolumeMeterMethodData = {
      initialMeterReading: form.controls.initialMeterReading.value,
      finalMeterReading: form.controls.finalMeterReading.value,
      elapsedTime: form.controls.elapsedTime.value
    };
    let meteredFlowMethodData: MeteredFlowMethodData = {
      meterReading: form.controls.meterReading.value
    };
    let bucketMethodData: BucketMethodData = {
      bucketVolume: form.controls.bucketVolume.value,
      bucketFillTime: form.controls.bucketFillTime.value
    };
    let otherMethodData: WaterOtherMethodData = {
      consumption: form.controls.consumption.value
    };
    let obj: WaterReductionData = {
      name: form.controls.name.value,
      hoursPerYear: form.controls.hoursPerYear.value,
      waterCost: form.controls.waterCost.value,
      measurementMethod: form.controls.measurementMethod.value,
      volumeMeterMethodData: volumeMeterMethodData,
      meteredFlowMethodData: meteredFlowMethodData,
      bucketMethodData: bucketMethodData,
      otherMethodData: otherMethodData,
      calculatorType: form.controls.calculatorType.value
    };
    if (obj.calculatorType == 'both') {
      obj.wastewaterCost = form.controls.wastewaterCost.value;
    }
    return obj;
  }

  getResults(settings: Settings, baseline: Array<WaterReductionData>, modification?: Array<WaterReductionData>) {
    let baselineInpCpy: Array<WaterReductionData> = JSON.parse(JSON.stringify(baseline));
    let baselineResults: WaterReductionResult = this.calculate(baselineInpCpy, settings);
    let modificationResults: WaterReductionResult = {
      waterUse: 0,
      waterCost: 0,
      annualWaterSavings: 0,
      costSavings: 0
    };
    if (modification) {
      let modificationInpCpy: Array<WaterReductionData> = JSON.parse(JSON.stringify(modification));
      modificationResults = this.calculate(modificationInpCpy, settings);
    } else {
      modificationResults = baselineResults;
    }

    let waterReductionResults: WaterReductionResults = {
      baselineResults: baselineResults,
      modificationResults: modificationResults,
      annualWaterSavings: 0,
      annualCostSavings: 0
    };

    if (modificationResults) {
      waterReductionResults.annualWaterSavings = baselineResults.waterUse - modificationResults.waterUse;
      waterReductionResults.annualCostSavings = baselineResults.waterCost - modificationResults.waterCost;
    }

    if (baseline[0]?.calculatorType == 'both') {
      this.setWastewaterResults(baselineResults, baseline, settings);
      if (modificationResults !== baselineResults) {
        this.setWastewaterResults(modificationResults, modification, settings);
      }
      waterReductionResults.annualWastewaterSavings = baselineResults.wastewaterDisposal - modificationResults.wastewaterDisposal;
      waterReductionResults.annualWastewaterCostSavings = baselineResults.wastewaterCost - modificationResults.wastewaterCost;
    }
    return waterReductionResults;
  }

  setWastewaterResults(results: WaterReductionResult, input: Array<WaterReductionData>, settings: Settings) {
    results.wastewaterDisposal = results.waterUse;
    // disposal equals water use, so rerun the same inputs priced at each row's wastewater cost
    let wastewaterInput: Array<WaterReductionData> = JSON.parse(JSON.stringify(input));
    wastewaterInput.forEach(data => data.waterCost = this.getWastewaterCost(data, settings));
    results.wastewaterCost = this.calculate(wastewaterInput, settings).waterCost;
  }

  calculate(input: Array<WaterReductionData>, settings: Settings): WaterReductionResult {
    let inputArray = this.convertInputs(input, settings);
    let inputObj: WaterReductionInput = {
      waterReductionInputVec: inputArray
    };
    let results: WaterReductionResult = this.standaloneService.waterReduction(inputObj);
    results = this.convertResults(results, settings);
    return results;
  }

  calculateIndividualEquipment(input: WaterReductionData, settings: Settings) {
    let inputArray: Array<WaterReductionData> = JSON.parse(JSON.stringify([input]));
    inputArray = this.convertInputs(inputArray, settings);
    let inputObj: WaterReductionInput = {
      waterReductionInputVec: inputArray
    };
    let results: WaterReductionResult = this.standaloneService.waterReduction(inputObj);
    results = this.convertResults(results, settings);
    return results;
  }

  convertInputs(inputArray: Array<WaterReductionData>, settings: Settings): Array<WaterReductionData> {
    if (settings.unitsOfMeasure == 'Metric') {
      let gallonsPerLiter = this.convertUnitsService.value(1).from('L').to('gal');
      for (let i = 0; i < inputArray.length; i++) {
        inputArray[i].waterCost = inputArray[i].waterCost / gallonsPerLiter;
        inputArray[i].meteredFlowMethodData.meterReading = this.convertUnitsService.value(inputArray[i].meteredFlowMethodData.meterReading).from('L').to('gal');
        inputArray[i].volumeMeterMethodData.finalMeterReading = this.convertUnitsService.value(inputArray[i].volumeMeterMethodData.finalMeterReading).from('L').to('gal');
        inputArray[i].volumeMeterMethodData.initialMeterReading = this.convertUnitsService.value(inputArray[i].volumeMeterMethodData.initialMeterReading).from('L').to('gal');
        inputArray[i].bucketMethodData.bucketVolume = this.convertUnitsService.value(inputArray[i].bucketMethodData.bucketVolume).from('L').to('gal');
        inputArray[i].otherMethodData.consumption = this.convertUnitsService.value(inputArray[i].otherMethodData.consumption).from('m3').to('gal');
      }
    }
    return inputArray;
  }

  convertResults(results: WaterReductionResult, settings: Settings): WaterReductionResult {
    if (settings.unitsOfMeasure == 'Metric') {
      results.waterUse = this.convertUnitsService.value(results.waterUse).from('gal').to('m3');
    } else if (settings.unitsOfMeasure == 'Imperial') {
      results.waterUse = results.waterUse / 1000;
    }
    return results;
  }


  getBaselineExample(settings: Settings, operatingHours: OperatingHours): WaterReductionData {
    let baselineData: WaterReductionData = this.initObject(0, settings, 'water', operatingHours);
    baselineData.measurementMethod = 2;
    baselineData.bucketMethodData.bucketFillTime = 20;
    baselineData.bucketMethodData.bucketVolume = 10;
    if (settings.unitsOfMeasure != 'Imperial') {
      baselineData.bucketMethodData.bucketVolume = this.convertUnitsService.value(baselineData.bucketMethodData.bucketVolume).from('gal').to('L');
      baselineData.bucketMethodData.bucketVolume = Number(baselineData.bucketMethodData.bucketVolume.toFixed(3));
    }
    return baselineData;
  }

}
