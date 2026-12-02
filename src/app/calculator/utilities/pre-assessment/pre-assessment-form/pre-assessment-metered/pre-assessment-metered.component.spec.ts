import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PreAssessmentMeteredComponent } from './pre-assessment-metered.component';
import { PreAssessment } from '../../pre-assessment';
import { Settings } from '../../../../../shared/models/settings';

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeAssessment(electric: boolean, fuel: boolean, steam: boolean): PreAssessment {
  return { name: 'Unit 1', type: 'Metered', electric, fuel, steam };
}

describe('PreAssessmentMeteredComponent', () => {
  let component: PreAssessmentMeteredComponent;
  let fixture: ComponentFixture<PreAssessmentMeteredComponent>;

  async function setup(assessment: PreAssessment) {
    await TestBed.configureTestingModule({
      declarations: [PreAssessmentMeteredComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PreAssessmentMeteredComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('assessment', assessment);
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('creates default metered energy inputs when missing', async () => {
      const assessment = makeAssessment(true, false, false);
      await setup(assessment);
      expect(assessment.meteredEnergy.meteredEnergyFuel.fuelDescription).toBe('gas');
      expect(assessment.meteredEnergy.meteredEnergyElectricity.electricityUsed).toBe(0);
      expect(assessment.meteredEnergy.meteredEnergySteam.flowRate).toBe(0);
    });

    it('keeps existing metered energy inputs', async () => {
      const assessment = makeAssessment(true, false, false);
      const existing = { meteredEnergyFuel: {}, meteredEnergyElectricity: {}, meteredEnergySteam: {} } as any;
      assessment.meteredEnergy = existing;
      await setup(assessment);
      expect(assessment.meteredEnergy).toBe(existing);
    });
  });

  describe('template visibility', () => {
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
        const el = fixture.nativeElement;
        expect(!!el.querySelector('app-metered-electricity-form')).toBe(c.electric);
        expect(!!el.querySelector('app-metered-fuel-form')).toBe(c.fuel);
        expect(!!el.querySelector('app-metered-steam-form')).toBe(c.steam);
      });
    });

    it('binds each form to its metered inputs', async () => {
      const assessment = makeAssessment(true, true, true);
      await setup(assessment);
      const el = fixture.nativeElement;
      expect(el.querySelector('app-metered-electricity-form').inputs).toBe(assessment.meteredEnergy.meteredEnergyElectricity);
      expect(el.querySelector('app-metered-fuel-form').inputs).toBe(assessment.meteredEnergy.meteredEnergyFuel);
      expect(el.querySelector('app-metered-steam-form').inputs).toBe(assessment.meteredEnergy.meteredEnergySteam);
    });
  });

  describe('outputs', () => {
    let calcSpy: jasmine.Spy;
    let fieldSpy: jasmine.Spy;

    beforeEach(async () => {
      await setup(makeAssessment(true, false, false));
      calcSpy = jasmine.createSpy('emitCalculate');
      fieldSpy = jasmine.createSpy('emitChangeField');
      component.emitCalculate.subscribe(calcSpy);
      component.emitChangeField.subscribe(fieldSpy);
    });

    it('calculate emits emitCalculate', () => {
      component.calculate();
      expect(calcSpy).toHaveBeenCalledWith(true);
    });

    const fieldCases: Array<{ method: 'changeFuelField' | 'changeElectricField' | 'changeSteamField', energyType: string }> = [
      { method: 'changeFuelField', energyType: 'Fuel' },
      { method: 'changeElectricField', energyType: 'Electric' },
      { method: 'changeSteamField', energyType: 'Steam' },
    ];
    fieldCases.forEach(c => {
      it(`${c.method} emits the field with energyType ${c.energyType}`, () => {
        component[c.method]('operatingHours');
        expect(fieldSpy).toHaveBeenCalledWith({ inputField: 'operatingHours', energyType: c.energyType });
      });
    });
  });
});
