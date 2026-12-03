import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PreAssessmentDesignedComponent } from './pre-assessment-designed.component';
import { PreAssessment } from '../../pre-assessment';
import { Settings } from '../../../../../shared/models/settings';

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeAssessment(electric: boolean, fuel: boolean, steam: boolean): PreAssessment {
  return { name: 'Unit 1', type: 'Designed', electric, fuel, steam };
}

function zoneRows(fixture: ComponentFixture<PreAssessmentDesignedComponent>): HTMLElement[] {
  const form = fixture.nativeElement.querySelector('form');
  return form ? Array.from(form.children) as HTMLElement[] : [];
}

describe('PreAssessmentDesignedComponent', () => {
  let component: PreAssessmentDesignedComponent;
  let fixture: ComponentFixture<PreAssessmentDesignedComponent>;
  let assessment: PreAssessment;
  let calcSpy: jasmine.Spy;

  async function setup(a: PreAssessment) {
    assessment = a;
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [PreAssessmentDesignedComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PreAssessmentDesignedComponent);
    component = fixture.componentInstance;
    calcSpy = jasmine.createSpy('emitCalculate');
    component.emitCalculate.subscribe(calcSpy);
    fixture.componentRef.setInput('assessment', assessment);
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('creates designedEnergy with one zone using the assessment energy flags', async () => {
      await setup(makeAssessment(true, false, true));
      expect(assessment.designedEnergy.electricity).toBeTrue();
      expect(assessment.designedEnergy.fuel).toBeFalse();
      expect(assessment.designedEnergy.steam).toBeTrue();
      expect(assessment.designedEnergy.zones.length).toBe(1);
      expect(assessment.designedEnergy.zones[0].name).toBe('Zone #1');
      expect(calcSpy).toHaveBeenCalledWith(true);
    });

    it('keeps an existing designedEnergy', async () => {
      const a = makeAssessment(true, false, false);
      const existing = { zones: [], electricity: true, fuel: false, steam: false } as any;
      a.designedEnergy = existing;
      await setup(a);
      expect(assessment.designedEnergy).toBe(existing);
      expect(existing.zones.length).toBe(0);
    });
  });

  describe('template: zone list', () => {
    beforeEach(async () => await setup(makeAssessment(true, false, false)));

    it('renders one row per zone with the zone name', async () => {
      component.addZone();
      fixture.detectChanges();
      await fixture.whenStable();
      const rows = zoneRows(fixture);
      expect(rows.length).toBe(2);
      const names = rows.map(r => (r.querySelector('input[type="text"]') as HTMLInputElement).value);
      expect(names).toEqual(['Zone #1', 'Zone #2']);
    });

    it('removeZone removes the zone and emits calculate', () => {
      component.addZone();
      fixture.detectChanges();
      calcSpy.calls.reset();
      component.removeZone(0);
      fixture.detectChanges();
      expect(zoneRows(fixture).length).toBe(1);
      expect(assessment.designedEnergy.zones[0].name).toBe('Zone #2');
      expect(calcSpy).toHaveBeenCalledWith(true);
    });

    it('keeps the remaining zone DOM node and inputs after deleting the first zone (identity tracking)', () => {
      component.addZone();
      fixture.detectChanges();
      const secondRow = zoneRows(fixture)[1];
      const secondZone = assessment.designedEnergy.zones[1];
      component.removeZone(0);
      fixture.detectChanges();
      const rows = zoneRows(fixture);
      expect(rows.length).toBe(1);
      expect(rows[0]).toBe(secondRow);
      expect((rows[0].querySelector('app-designed-energy-electricity-form') as any).inputs)
        .toBe(secondZone.designedEnergyElectricity);
    });

    it('renders no rows when there are no zones', () => {
      component.removeZone(0);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
      expect(zoneRows(fixture).length).toBe(0);
    });
  });

  describe('template visibility: energy forms per zone', () => {
    const cases = [
      { electric: true, fuel: false, steam: false },
      { electric: false, fuel: true, steam: false },
      { electric: false, fuel: false, steam: true },
      { electric: true, fuel: true, steam: true },
      { electric: false, fuel: false, steam: false },
    ];

    cases.forEach(c => {
      it(`electric=${c.electric} fuel=${c.fuel} steam=${c.steam}`, async () => {
        await setup(makeAssessment(c.electric, c.fuel, c.steam));
        const row = zoneRows(fixture)[0];
        expect(!!row.querySelector('app-designed-energy-electricity-form')).toBe(c.electric);
        expect(!!row.querySelector('app-designed-energy-fuel-form')).toBe(c.fuel);
        expect(!!row.querySelector('app-designed-energy-steam-form')).toBe(c.steam);
      });
    });

    it('hides the electricity form after setElectricity toggles it off and resets zone inputs', async () => {
      await setup(makeAssessment(true, false, false));
      assessment.designedEnergy.zones[0].designedEnergyElectricity.kwRating = 50;
      component.setElectricity();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-designed-energy-electricity-form')).toBeNull();
      expect(assessment.designedEnergy.zones[0].designedEnergyElectricity.kwRating).toBe(0);
    });

    it('shows the fuel form after setFuel toggles it on', async () => {
      await setup(makeAssessment(false, false, false));
      component.setFuel();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-designed-energy-fuel-form')).not.toBeNull();
    });

    it('shows the steam form after setSteam toggles it on', async () => {
      await setup(makeAssessment(false, false, false));
      component.setSteam();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-designed-energy-steam-form')).not.toBeNull();
    });
  });

  describe('outputs', () => {
    beforeEach(async () => await setup(makeAssessment(true, false, false)));

    const fieldCases: Array<{ method: 'changeFuelField' | 'changeElectricField' | 'changeSteamField', energyType: string }> = [
      { method: 'changeFuelField', energyType: 'Fuel' },
      { method: 'changeElectricField', energyType: 'Electric' },
      { method: 'changeSteamField', energyType: 'Steam' },
    ];
    fieldCases.forEach(c => {
      it(`${c.method} emits the field with energyType ${c.energyType}`, () => {
        const spy = jasmine.createSpy('emitChangeField');
        component.emitChangeField.subscribe(spy);
        component[c.method]('operatingHours');
        expect(spy).toHaveBeenCalledWith({ inputField: 'operatingHours', energyType: c.energyType });
      });
    });
  });
});
