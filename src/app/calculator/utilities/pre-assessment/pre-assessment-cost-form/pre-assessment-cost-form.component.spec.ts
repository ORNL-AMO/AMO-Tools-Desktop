import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PreAssessmentCostFormComponent } from './pre-assessment-cost-form.component';
import { PreAssessment } from '../pre-assessment';
import { Settings } from '../../../../shared/models/settings';

function makeSettings(unitsOfMeasure: string): Settings {
  return { unitsOfMeasure, fuelCost: 3.99, steamCost: 4.69, electricityCost: 0.066 } as Settings;
}

function unitTexts(fixture: ComponentFixture<PreAssessmentCostFormComponent>): string[] {
  return Array.from(fixture.nativeElement.querySelectorAll('.input-group-addon'))
    .map((el: HTMLElement) => el.textContent.trim());
}

describe('PreAssessmentCostFormComponent', () => {
  let component: PreAssessmentCostFormComponent;
  let fixture: ComponentFixture<PreAssessmentCostFormComponent>;

  async function setup(settings: Settings, preAssessment: PreAssessment) {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [PreAssessmentCostFormComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PreAssessmentCostFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('preAssessment', preAssessment);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('defaults empty costs from settings', async () => {
      const preAssessment: PreAssessment = {};
      await setup(makeSettings('Imperial'), preAssessment);
      expect(preAssessment.fuelCost).toBe(3.99);
      expect(preAssessment.steamCost).toBe(4.69);
      expect(preAssessment.electricityCost).toBe(0.066);
    });

    it('keeps existing costs', async () => {
      const preAssessment: PreAssessment = { fuelCost: 1, steamCost: 2, electricityCost: 3 };
      await setup(makeSettings('Imperial'), preAssessment);
      expect(preAssessment.fuelCost).toBe(1);
      expect(preAssessment.steamCost).toBe(2);
      expect(preAssessment.electricityCost).toBe(3);
    });
  });

  describe('template visibility: units', () => {
    it('shows $/MMBtu for Imperial', async () => {
      await setup(makeSettings('Imperial'), {});
      expect(unitTexts(fixture)).toEqual(['$/MMBtu', '$/MMBtu', '$/kWh']);
    });

    it('shows $/GJ for Metric', async () => {
      await setup(makeSettings('Metric'), {});
      expect(unitTexts(fixture)).toEqual(['$/GJ', '$/GJ', '$/kWh']);
    });

    it('shows neither fuel/steam unit for other unit systems', async () => {
      await setup(makeSettings('Custom'), {});
      expect(unitTexts(fixture)).toEqual(['$/kWh']);
    });
  });

  describe('user actions', () => {
    it('calculate emits emitCalculate', async () => {
      await setup(makeSettings('Imperial'), {});
      const spy = jasmine.createSpy('emitCalculate');
      component.emitCalculate.subscribe(spy);
      component.calculate();
      expect(spy).toHaveBeenCalledWith(true);
    });
  });
});
