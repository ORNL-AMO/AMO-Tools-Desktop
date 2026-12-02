import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PowerFactorCorrectionHelpComponent } from './power-factor-correction-help.component';
import { PowerFactorCorrectionService } from '../power-factor-correction.service';

const HELP_CASES = [
  { field: 'existingDemand', title: 'Existing Demand' },
  { field: 'currentPowerFactor', title: 'Existing Power Factor' },
  { field: 'proposedPowerFactor', title: 'Proposed Power Factor' },
  { field: 'billedForDemand', title: 'How are you billed for Demand?' },
  { field: 'minimumPowerFactor', title: 'Minimum Required Power Factor' },
  { field: 'targetPowerFactor', title: 'Target Power Factor' },
  { field: 'adjustedOrActual', title: 'PF Adjucsted or Actual Demand' },
  { field: 'marginalCostOfDemand', title: 'Marginal Cost Of Demand' },
  { field: 'costOfStaticCapacitance', title: 'Cost of Static Capacitance' },
  { field: 'costOfDynamicCapacitance', title: 'Cost of Dynamic Capacitance' },
];

describe('PowerFactorCorrectionHelpComponent', () => {
  let component: PowerFactorCorrectionHelpComponent;
  let fixture: ComponentFixture<PowerFactorCorrectionHelpComponent>;
  let service: PowerFactorCorrectionService;

  const fieldTitles = (): string[] =>
    Array.from(fixture.nativeElement.querySelectorAll('.my-2 h6'))
      .map((h: HTMLElement) => h.firstChild.textContent.trim());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PowerFactorCorrectionHelpComponent],
      providers: [PowerFactorCorrectionService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(PowerFactorCorrectionService);
    fixture = TestBed.createComponent(PowerFactorCorrectionHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('shows no field help when no field is focused', () => {
      expect(component.currentField).toBeUndefined();
      expect(fieldTitles()).toEqual([]);
    });
  });

  describe('template visibility', () => {
    HELP_CASES.forEach(({ field, title }) => {
      it(`shows only the ${field} help when ${field} is focused`, () => {
        service.currentField.next(field);
        fixture.detectChanges();
        expect(fieldTitles()).toEqual([title]);
      });
    });

    it('shows no field help for an unknown field', () => {
      service.currentField.next('startYear');
      fixture.detectChanges();
      expect(fieldTitles()).toEqual([]);
    });
  });

  describe('destroy', () => {
    it('stops tracking the current field after destroy', () => {
      fixture.destroy();
      service.currentField.next('existingDemand');
      expect(component.currentField).toBeUndefined();
    });
  });
});
