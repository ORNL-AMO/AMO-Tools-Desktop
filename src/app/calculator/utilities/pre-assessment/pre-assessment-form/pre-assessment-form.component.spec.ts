import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { PreAssessmentFormComponent } from './pre-assessment-form.component';
import { PreAssessmentService } from '../pre-assessment.service';
import { PreAssessment } from '../pre-assessment';
import { Settings } from '../../../../shared/models/settings';
import { SigFigsPipe } from '../../../../shared/shared-pipes/sig-figs.pipe';

function makeSettings(unitsOfMeasure: string): Settings {
  return { unitsOfMeasure } as Settings;
}

function makeAssessment(overrides: Partial<PreAssessment> = {}): PreAssessment {
  return {
    name: 'Unit 1',
    type: 'Metered',
    settings: makeSettings('Imperial'),
    collapsed: false,
    collapsedState: 'open',
    borderColor: '#000',
    electric: true,
    ...overrides,
  };
}

describe('PreAssessmentFormComponent', () => {
  let component: PreAssessmentFormComponent;
  let fixture: ComponentFixture<PreAssessmentFormComponent>;
  let serviceSpy: jasmine.SpyObj<PreAssessmentService>;
  let assessment: PreAssessment;

  async function setup(a: PreAssessment, settings: Settings = makeSettings('Imperial')) {
    assessment = a;
    serviceSpy = jasmine.createSpyObj('PreAssessmentService', ['calculateMetered', 'calculateDesigned']);
    serviceSpy.calculateMetered.and.returnValue({ name: 'm', percent: 0, value: 123, color: '', energyCost: 456, type: 'Metered' });
    serviceSpy.calculateDesigned.and.returnValue({ name: 'd', percent: 0, value: 789, color: '', energyCost: 1011, type: 'Designed' });

    await TestBed.configureTestingModule({
      imports: [FormsModule, NoopAnimationsModule],
      declarations: [PreAssessmentFormComponent, SigFigsPipe],
      providers: [{ provide: PreAssessmentService, useValue: serviceSpy }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PreAssessmentFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('assessment', assessment);
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  const q = (sel: string) => fixture.nativeElement.querySelector(sel);

  describe('template visibility: header', () => {
    beforeEach(async () => await setup(makeAssessment()));

    it('shows the name label and hides the name input when not editing', () => {
      expect(q('.furnace-name').textContent.trim()).toBe('Unit 1');
      expect(q('#assessmentName')).toBeNull();
    });

    it('shows the name input and hides the name label while editing', () => {
      component.editName();
      fixture.detectChanges();
      expect(q('#assessmentName')).not.toBeNull();
      expect(q('.furnace-name')).toBeNull();
    });

    it('shows the done check while editing when a name exists', () => {
      component.editName();
      fixture.detectChanges();
      expect(q('.fa-check')).not.toBeNull();
    });

    it('hides the done check while editing when the name is empty', () => {
      assessment.name = '';
      component.editName();
      fixture.detectChanges();
      expect(q('#assessmentName')).not.toBeNull();
      expect(q('.fa-check')).toBeNull();
    });

    it('doneEditingName returns to the label', () => {
      component.editName();
      fixture.detectChanges();
      component.doneEditingName();
      fixture.detectChanges();
      expect(q('.furnace-name')).not.toBeNull();
      expect(q('#assessmentName')).toBeNull();
    });

    it('shows caret-up when expanded', () => {
      expect(q('.fa-caret-up')).not.toBeNull();
      expect(q('.fa-caret-down')).toBeNull();
    });

    it('shows caret-down when collapsed', () => {
      assessment.collapsed = true;
      fixture.detectChanges();
      expect(q('.fa-caret-down')).not.toBeNull();
      expect(q('.fa-caret-up')).toBeNull();
    });
  });

  describe('template visibility: body', () => {
    it('shows the type toggles, energy toggles, hint and form body when open', async () => {
      await setup(makeAssessment());
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')).map((b: HTMLElement) => b.textContent.trim());
      expect(buttons).toEqual(['Metered', 'Designed', 'Electric', 'Fuel', 'Steam-based']);
      expect(fixture.nativeElement.textContent).toContain('Select multiple energy source types for hybrid units.');
      expect(q('app-pre-assessment-cost-form')).not.toBeNull();
      expect(q('table')).not.toBeNull();
      expect(q('app-exportable-results-table')).not.toBeNull();
    });

    it('hides the whole body when collapsedState is closed', async () => {
      await setup(makeAssessment({ collapsed: true, collapsedState: 'closed' }));
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);
      expect(fixture.nativeElement.textContent).not.toContain('Select multiple energy source types');
      expect(q('app-pre-assessment-cost-form')).toBeNull();
      expect(q('table')).toBeNull();
    });

    it('shows the metered form only for Metered', async () => {
      await setup(makeAssessment({ type: 'Metered' }));
      expect(q('app-pre-assessment-metered')).not.toBeNull();
      expect(q('app-pre-assessment-designed')).toBeNull();
    });

    it('shows the designed form only for Designed', async () => {
      await setup(makeAssessment({ type: 'Designed' }));
      expect(q('app-pre-assessment-designed')).not.toBeNull();
      expect(q('app-pre-assessment-metered')).toBeNull();
    });

    it('shows neither metered nor designed form for an unknown type', async () => {
      await setup(makeAssessment({ type: 'Other' }));
      expect(q('app-pre-assessment-designed')).toBeNull();
      expect(q('app-pre-assessment-metered')).toBeNull();
    });
  });

  describe('template: results table', () => {
    function usedCell(): string {
      return fixture.nativeElement.querySelectorAll('tbody tr')[0].querySelectorAll('td')[1].textContent;
    }
    function costCell(): string {
      return fixture.nativeElement.querySelectorAll('tbody tr')[1].querySelectorAll('td')[1].textContent.trim();
    }

    it('shows metered results with MMBtu/yr for Imperial', async () => {
      await setup(makeAssessment({ type: 'Metered' }), makeSettings('Imperial'));
      expect(usedCell()).toContain('123.000');
      expect(usedCell()).toContain('MMBtu/yr');
      expect(usedCell()).not.toContain('GJ/yr');
      expect(costCell()).toBe('$456.00');
    });

    it('shows designed results with GJ/yr for Metric', async () => {
      await setup(makeAssessment({ type: 'Designed' }), makeSettings('Metric'));
      expect(usedCell()).toContain('789.000');
      expect(usedCell()).toContain('GJ/yr');
      expect(usedCell()).not.toContain('MMBtu/yr');
      expect(costCell()).toBe('$1,011.00');
    });

    it('shows 0 when the service returns no result', async () => {
      await setup(makeAssessment({ type: 'Metered' }));
      serviceSpy.calculateMetered.and.returnValue(undefined);
      fixture.detectChanges();
      expect(usedCell()).toContain('0.00000');
      expect(costCell()).toBe('$0.00');
    });

    it('updates the results when the service output changes', async () => {
      await setup(makeAssessment({ type: 'Metered' }));
      serviceSpy.calculateMetered.and.returnValue({ name: 'm', percent: 0, value: 5, color: '', energyCost: 6, type: 'Metered' });
      fixture.detectChanges();
      expect(usedCell()).toContain('5.00000');
      expect(costCell()).toBe('$6.00');
    });
  });

  describe('user actions', () => {
    beforeEach(async () => await setup(makeAssessment({ designedEnergy: { zones: [], electricity: true, fuel: false, steam: false } })));

    it('setAssessmentType changes the type and emits it', () => {
      const spy = jasmine.createSpy('emitAssessmentType');
      component.emitAssessmentType.subscribe(spy);
      component.setAssessmentType('Designed');
      expect(assessment.type).toBe('Designed');
      expect(spy).toHaveBeenCalledWith('Designed');
    });

    it('setAssessmentType does nothing for the current type', () => {
      const spy = jasmine.createSpy('emitAssessmentType');
      component.emitAssessmentType.subscribe(spy);
      component.setAssessmentType('Metered');
      expect(spy).not.toHaveBeenCalled();
    });

    it('setFurnaceType toggles each energy source and syncs designedEnergy', () => {
      component.setFurnaceType('Electricity');
      component.setFurnaceType('Fuel');
      component.setFurnaceType('Steam');
      expect(assessment.electric).toBeFalse();
      expect(assessment.fuel).toBeTrue();
      expect(assessment.steam).toBeTrue();
      expect(assessment.designedEnergy.electricity).toBeFalse();
      expect(assessment.designedEnergy.fuel).toBeTrue();
      expect(assessment.designedEnergy.steam).toBeTrue();
    });

    it('changeField emits the field and the assessment type', () => {
      const fieldSpy = jasmine.createSpy('emitChangeField');
      const typeSpy = jasmine.createSpy('emitAssessmentType');
      component.emitChangeField.subscribe(fieldSpy);
      component.emitAssessmentType.subscribe(typeSpy);
      component.changeField({ inputField: 'kwRating', energyType: 'Electric' });
      expect(fieldSpy).toHaveBeenCalledWith('kwRating');
      expect(typeSpy).toHaveBeenCalledWith('Metered');
    });

    it('collapse, delete and calculate emit their outputs', () => {
      const collapse = jasmine.createSpy('collapse');
      const del = jasmine.createSpy('delete');
      const calc = jasmine.createSpy('calc');
      component.emitCollapse.subscribe(collapse);
      component.emitDelete.subscribe(del);
      component.emitCalculate.subscribe(calc);
      component.collapsePreAssessment();
      component.deletePreAssessment();
      component.calculate();
      expect(collapse).toHaveBeenCalledWith(true);
      expect(del).toHaveBeenCalledWith(true);
      expect(calc).toHaveBeenCalledWith(true);
    });
  });
});
