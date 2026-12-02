import { inject, Injectable } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { GreaterThanValidator } from '../../../../../shared/validators/greater-than';
import {
  ChargeMaterial,
  ChargeMaterialType,
  LiquidChargeMaterial,
  ThermicReactionType,
} from '../../../../../shared/models/phast/losses/chargeMaterial';
import { applyInitialTempMaxValidator } from '../charge-material-form.util';

export type LiquidMaterialForm = FormGroup<{
  chargeMaterialType: FormControl<typeof ChargeMaterialType.Liquid>;
  materialId: FormControl<number | null>;
  specificHeatOfLiquid: FormControl<number | null>;
  vaporizingTemperature: FormControl<number | null>;
  latentHeatOfVaporization: FormControl<number | null>;
  specificHeatOfVapor: FormControl<number | null>;
  feedRate: FormControl<number | null>;
  initialTemperature: FormControl<number | null>;
  chargeMaterialDischargeTemperature: FormControl<number | null>;
  percentChargeVaporized: FormControl<number | null>;
  percentChargeReacted: FormControl<number | null>;
  heatOfReaction: FormControl<number | null>;
  endothermicOrExothermic: FormControl<ThermicReactionType | null>;
  additionalHeatRequired: FormControl<number | null>;
}>;

export interface LiquidMaterialWarnings {
  dischargeAboveVaporizingNoVaporPercent: string | null;
  dischargeBelowVaporizingWithVaporPercent: string | null;
  initialAboveVaporizingNoVaporPercent: string | null;
  dischargeAboveVaporizingNoVaporPercentAlt: string | null;
}

export const EMPTY_WARNINGS: LiquidMaterialWarnings = {
  dischargeAboveVaporizingNoVaporPercent: null,
  dischargeBelowVaporizingWithVaporPercent: null,
  initialAboveVaporizingNoVaporPercent: null,
  dischargeAboveVaporizingNoVaporPercentAlt: null,
};

/** Starting values for a new material; a saved one rebuilds from exactly what was saved so a cleared field stays invalid. */
const NEW_LIQUID_MATERIAL: LiquidChargeMaterial = { materialId: 1, percentVaporized: 0, percentReacted: 0, reactionHeat: 0, thermicReactionType: ThermicReactionType.Endothermic, additionalHeat: 0 };

@Injectable()
export class LiquidMaterialFormService {
  private readonly formBuilder = inject(FormBuilder);

  getLiquidChargeMaterialForm(chargeMaterial: ChargeMaterial): LiquidMaterialForm {
    const liquid = chargeMaterial.liquidChargeMaterial ?? NEW_LIQUID_MATERIAL;
    const form: LiquidMaterialForm = this.formBuilder.group({
      chargeMaterialType: this.formBuilder.nonNullable.control<typeof ChargeMaterialType.Liquid>(ChargeMaterialType.Liquid),
      materialId: [liquid.materialId ?? null, Validators.required],
      specificHeatOfLiquid: [liquid.specificHeatLiquid ?? null, [Validators.required, Validators.min(0)]],
      vaporizingTemperature: [liquid.vaporizingTemperature ?? null, Validators.required],
      latentHeatOfVaporization: [liquid.latentHeat ?? null, [Validators.required, Validators.min(0)]],
      specificHeatOfVapor: [liquid.specificHeatVapor ?? null, [Validators.required, Validators.min(0)]],
      feedRate: [liquid.chargeFeedRate ?? null, [Validators.required, GreaterThanValidator.greaterThan(0)]],
      initialTemperature: [liquid.initialTemperature ?? null, Validators.required],
      chargeMaterialDischargeTemperature: [liquid.dischargeTemperature ?? null, Validators.required],
      percentChargeVaporized: [liquid.percentVaporized ?? null, [Validators.required, Validators.min(0), Validators.max(100)]],
      percentChargeReacted: [liquid.percentReacted ?? null, [Validators.required, Validators.min(0), Validators.max(100)]],
      heatOfReaction: [liquid.reactionHeat ?? null, [Validators.required, Validators.min(0)]],
      endothermicOrExothermic: [liquid.thermicReactionType ?? null, Validators.required],
      additionalHeatRequired: [liquid.additionalHeat ?? null, Validators.required],
    });
    return this.setInitialTempValidator(form);
  }

  setInitialTempValidator(form: LiquidMaterialForm): LiquidMaterialForm {
    applyInitialTempMaxValidator(form.controls.initialTemperature, form.controls.chargeMaterialDischargeTemperature.value);
    return form;
  }

  buildLiquidChargeMaterial(form: LiquidMaterialForm): ChargeMaterial {
    const v = form.getRawValue();
    const liquidChargeMaterial: LiquidChargeMaterial = {
      materialId: v.materialId,
      specificHeatLiquid: v.specificHeatOfLiquid,
      vaporizingTemperature: v.vaporizingTemperature,
      latentHeat: v.latentHeatOfVaporization,
      specificHeatVapor: v.specificHeatOfVapor,
      chargeFeedRate: v.feedRate,
      initialTemperature: v.initialTemperature,
      dischargeTemperature: v.chargeMaterialDischargeTemperature,
      percentVaporized: v.percentChargeVaporized,
      percentReacted: v.percentChargeReacted,
      reactionHeat: v.heatOfReaction,
      thermicReactionType: v.endothermicOrExothermic,
      additionalHeat: v.additionalHeatRequired,
    };
    return { chargeMaterialType: ChargeMaterialType.Liquid, liquidChargeMaterial };
  }

  checkLiquidWarnings(liquid: LiquidChargeMaterial): LiquidMaterialWarnings {
    if (!liquid || liquid.vaporizingTemperature == null) return EMPTY_WARNINGS;
    const { dischargeTemperature, initialTemperature, vaporizingTemperature, percentVaporized } = liquid;
    return {
      dischargeAboveVaporizingNoVaporPercent: (dischargeTemperature > vaporizingTemperature && percentVaporized === 0)
        ? `The Charge Outlet Temperature is higher than the Vaporizing Temperature, please enter proper percentage for charge vaporized.`
        : null,
      dischargeBelowVaporizingWithVaporPercent: (dischargeTemperature < vaporizingTemperature && percentVaporized > 0)
        ? `The Charge Outlet Temperature is lower than the vaporizing temperature, the percentage for charge liquid vaporized should be 0%.`
        : null,
      initialAboveVaporizingNoVaporPercent: (initialTemperature > vaporizingTemperature && percentVaporized <= 0)
        ? `The Charge Inlet Temperature is higher than the vaporization point, please enter proper percentage for charge vaporized.`
        : null,
      dischargeAboveVaporizingNoVaporPercentAlt: (dischargeTemperature > vaporizingTemperature && percentVaporized <= 0)
        ? `The Charge Outlet Temperature is higher than the vaporization point, please enter proper percentage for charge vaporized.`
        : null,
    };
  }
}
