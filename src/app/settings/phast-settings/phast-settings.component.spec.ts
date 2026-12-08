import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { PhastSettingsComponent } from './phast-settings.component';

describe('PhastSettingsComponent', () => {
  let component: PhastSettingsComponent;

  beforeEach(() => {
    component = new PhastSettingsComponent({} as ConvertUnitsService);
  });

  it('offers every electric furnace type by default', () => {
    expect(component.electrotechOptions).toContain('Electric Arc Furnace (EAF)');
  });

  it('leaves Electric Arc Furnace out when asked to hide it', () => {
    component.hideElectricArcFurnace = true;

    expect(component.electrotechOptions).not.toContain('Electric Arc Furnace (EAF)');
    expect(component.electrotechOptions).toContain('Electrical Infrared');
  });
});
