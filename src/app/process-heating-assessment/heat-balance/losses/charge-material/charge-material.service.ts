import { computed, inject, Injectable, Signal } from '@angular/core';
import { ChargeMaterial, ChargeMaterialResult, ChargeMaterialType } from '../../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../../shared/models/settings';
import { Losses } from '../../../models/phast';
import { AssessmentScenario } from '../../../services/scenario-settings.util';
import { ChargeMaterialResultsService } from './charge-material-results.service';
import { LossFormItem, LossFormListService } from '../loss-form-list.service';
import { GasMaterialForm, GasMaterialFormService } from './gas-form/gas-material-form.service';
import { LiquidMaterialForm, LiquidMaterialFormService } from './liquid-form/liquid-material-form.service';
import { SolidMaterialForm, SolidMaterialFormService } from './solid-form/solid-material-form.service';

export type ChargeMaterialForm = SolidMaterialForm | LiquidMaterialForm | GasMaterialForm;

export interface SolidChargeMaterialItem extends LossFormItem<SolidMaterialForm> {
  type: typeof ChargeMaterialType.Solid;
}

export interface LiquidChargeMaterialItem extends LossFormItem<LiquidMaterialForm> {
  type: typeof ChargeMaterialType.Liquid;
}

export interface GasChargeMaterialItem extends LossFormItem<GasMaterialForm> {
  type: typeof ChargeMaterialType.Gas;
}

export type ChargeMaterialItem = SolidChargeMaterialItem | LiquidChargeMaterialItem | GasChargeMaterialItem;

export interface ChargeMaterialTotals {
  heatRequired: number;
  netHeatLoss: number;
  endoExoHeat: number;
}

const EMPTY_TOTALS: ChargeMaterialTotals = { heatRequired: 0, netHeatLoss: 0, endoExoHeat: 0 };

function isLiquidMaterialForm(form: ChargeMaterialForm): form is LiquidMaterialForm {
  return form.controls.chargeMaterialType.value === ChargeMaterialType.Liquid;
}

function isGasMaterialForm(form: ChargeMaterialForm): form is GasMaterialForm {
  return form.controls.chargeMaterialType.value === ChargeMaterialType.Gas;
}

/**
 * @param item list entry holding one of the three material forms
 * @returns the entry with its material type, so templates can narrow `form` by `type`
 */
function toChargeMaterialItem(item: LossFormItem<ChargeMaterialForm>): ChargeMaterialItem {
  const form = item.form;
  if (isLiquidMaterialForm(form)) return { ...item, type: ChargeMaterialType.Liquid, form };
  if (isGasMaterialForm(form)) return { ...item, type: ChargeMaterialType.Gas, form };
  return { ...item, type: ChargeMaterialType.Solid, form };
}

@Injectable()
export class ChargeMaterialService extends LossFormListService<ChargeMaterial, ChargeMaterialForm> {
  private readonly chargeMaterialResultsService = inject(ChargeMaterialResultsService);
  private readonly solidFormService = inject(SolidMaterialFormService);
  private readonly liquidFormService = inject(LiquidMaterialFormService);
  private readonly gasFormService = inject(GasMaterialFormService);

  protected readonly lossKey: keyof Losses = 'chargeMaterials';
  protected override readonly savesCalculatedHeatLoss = false;

  // Caches a switched-away-from type's last known values per entry so switching back restores
  // them
  private readonly typeCache = new Map<string, Partial<Record<ChargeMaterialType, ChargeMaterial>>>();

  readonly materials: Signal<ChargeMaterialItem[]> = computed(() => this.items().map(toChargeMaterialItem));

  readonly isMaterialAdditionLocked = computed(() => (this.assessmentService.processHeatingSignal()?.modifications?.length ?? 0) > 0);

  readonly results = computed(() => {
    const items = this.items();
    const settings = this.assessmentService.settingsSignal();
    const chargeMaterialResults = this.chargeMaterialResultsService.getResults(
      items.map(item => ({ material: this.buildLoss(item.form), valid: item.form.valid })),
      settings,
    );
    const resultsMap = new Map<string, ChargeMaterialResult | undefined>();
    items.forEach((item, index) => resultsMap.set(item.id, chargeMaterialResults[index]));
    return resultsMap;
  });

  readonly materialResultTotals = computed<ChargeMaterialTotals>(() => {
    const results = this.results();
    let totals: ChargeMaterialTotals = { ...EMPTY_TOTALS };
    for (const result of results.values()) {
      if (result) {
        totals = {
          heatRequired: totals.heatRequired + (result.heatRequired ?? 0),
          netHeatLoss: totals.netHeatLoss + (result.netHeatLoss ?? 0),
          endoExoHeat: totals.endoExoHeat + (result.endoExoHeat ?? 0),
        };
      }
    }
    return totals;
  });

  override initialize(scenario: AssessmentScenario = 'baseline'): void {
    this.typeCache.clear();
    super.initialize(scenario);
  }

  override add(): void {
    if (this.isMaterialAdditionLocked()) return;
    super.add();
  }

  override remove(id: string): void {
    if (this.isMaterialAdditionLocked()) return;
    this.typeCache.delete(id);
    super.remove(id);
  }

  switchType(id: string, type: ChargeMaterialType): void {
    const current = this.items().find(item => item.id === id);
    if (!current) return;
    const currentType = current.form.controls.chargeMaterialType.value;
    if (currentType === type) return;

    const cacheForItem: Partial<Record<ChargeMaterialType, ChargeMaterial>> = this.typeCache.get(id) ?? {};
    cacheForItem[currentType] = this.buildLoss(current.form);
    this.typeCache.set(id, cacheForItem);

    this.replaceForm(id, this.buildForm(cacheForItem[type] ?? { chargeMaterialType: type }));
  }

  protected buildForm(chargeMaterial: ChargeMaterial): ChargeMaterialForm {
    switch (chargeMaterial.chargeMaterialType) {
      case ChargeMaterialType.Liquid: return this.liquidFormService.getLiquidChargeMaterialForm(chargeMaterial);
      case ChargeMaterialType.Gas: return this.gasFormService.getGasChargeMaterialForm(chargeMaterial);
      case ChargeMaterialType.Solid:
      default: return this.solidFormService.getSolidChargeMaterialForm(chargeMaterial);
    }
  }

  protected buildLoss(form: ChargeMaterialForm): ChargeMaterial {
    if (isLiquidMaterialForm(form)) return this.liquidFormService.buildLiquidChargeMaterial(form);
    if (isGasMaterialForm(form)) return this.gasFormService.buildGasChargeMaterial(form);
    return this.solidFormService.buildSolidChargeMaterial(form);
  }

  protected calculateResult(form: ChargeMaterialForm, settings: Settings): number | null {
    const [result] = this.chargeMaterialResultsService.getResults([{ material: this.buildLoss(form), valid: true }], settings);
    return result?.netHeatLoss ?? null;
  }

  protected override defaultName(index: number): string {
    return `Material #${index}`;
  }
}
