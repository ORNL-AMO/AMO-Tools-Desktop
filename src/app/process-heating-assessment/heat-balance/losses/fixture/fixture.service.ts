import { inject, Injectable, Signal } from '@angular/core';
import { Settings } from '../../../../shared/models/settings';
import { FixtureLoss } from '../../../../shared/models/phast/losses/fixtureLoss';
import { LossFormItem, LossFormListService } from '../loss-form-list.service';
import { FixtureCalculationService } from './fixture-calculation.service';
import { FixtureForm, FixtureFormService, NEW_FIXTURE_LOSS } from './fixture-form.service';

export type FixtureItem = LossFormItem<FixtureForm>;

@Injectable()
export class FixtureService extends LossFormListService<'fixtureLosses', FixtureForm> {
  private readonly calculationService = inject(FixtureCalculationService);
  private readonly formService = inject(FixtureFormService);

  protected readonly lossKey = 'fixtureLosses';

  readonly losses: Signal<FixtureItem[]> = this.items;

  protected override newLoss(): FixtureLoss {
    return NEW_FIXTURE_LOSS;
  }

  protected buildForm(loss: FixtureLoss): FixtureForm {
    return this.formService.getFixtureForm(loss);
  }

  protected buildLoss(form: FixtureForm): FixtureLoss {
    return this.formService.buildFixtureLoss(form);
  }

  protected calculateResult(form: FixtureForm, settings: Settings): number {
    return this.calculationService.calculate(this.formService.buildFixtureLoss(form), settings);
  }
}
