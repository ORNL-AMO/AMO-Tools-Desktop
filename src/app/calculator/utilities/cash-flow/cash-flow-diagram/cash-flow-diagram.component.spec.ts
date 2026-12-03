import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PlotlyService } from 'angular-plotly.js';
import { CashFlowDiagramComponent } from './cash-flow-diagram.component';
import { CashFlowService } from '../cash-flow.service';
import { CashFlowForm } from '../cash-flow';

function makeCashFlowForm(): CashFlowForm {
  return {
    lifeYears: 2,
    energySavings: 1000,
    salvageInput: 300,
    installationCost: 5000,
    operationCost: 100,
    otherCost: 0,
    junkCost: 200,
    otherSavings: 0,
    discountRate: 10,
    includeTaxes: 0,
    taxRate: 30,
    depreciationMethod: 0,
    advancedCashflows: [10, 20],
  };
}

describe('CashFlowDiagramComponent', () => {
  let component: CashFlowDiagramComponent;
  let fixture: ComponentFixture<CashFlowDiagramComponent>;
  let plotlyServiceSpy: jasmine.SpyObj<PlotlyService>;

  function plottedTraces(): Array<any> {
    return plotlyServiceSpy.newPlot.calls.mostRecent().args[1] as Array<any>;
  }

  beforeEach(async () => {
    plotlyServiceSpy = jasmine.createSpyObj('PlotlyService', ['newPlot']);

    await TestBed.configureTestingModule({
      declarations: [CashFlowDiagramComponent],
      providers: [
        CashFlowService,
        { provide: PlotlyService, useValue: plotlyServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CashFlowDiagramComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cashFlowForm', makeCashFlowForm());
    fixture.componentRef.setInput('cashFlowResults', {});
    fixture.componentRef.setInput('toggleCalculate', true);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('plots into the panel chart div after view init', () => {
      expect(plotlyServiceSpy.newPlot).toHaveBeenCalledTimes(1);
      expect(plotlyServiceSpy.newPlot.calls.mostRecent().args[0]).toBe(fixture.nativeElement.querySelector('#tabPanelDiv'));
    });
  });

  describe('chart data', () => {
    it('passes one bar trace per expense category with years 0..lifeYears', () => {
      const traces = plottedTraces();
      expect(traces.map(trace => trace.name)).toEqual([
        'Salvage', 'Additional Cash Flow', 'Energy Savings', 'Operation Cost', 'Installation Cost', 'Disposal Cost'
      ]);
      traces.forEach(trace => {
        expect(trace.x).toEqual(['0', '1', '2']);
        expect(trace.type).toBe('bar');
      });
    });

    it('places installation cost in year 0 and salvage/disposal in the final year', () => {
      const traces = plottedTraces();
      const byName = (name: string) => traces.find(trace => trace.name === name).y;
      expect(byName('Salvage')).toEqual([0, 0, 300]);
      expect(byName('Additional Cash Flow')).toEqual([10, 20, undefined]);
      expect(byName('Energy Savings')).toEqual([1000, 1000, 1000]);
      expect(byName('Operation Cost')).toEqual([-100, -100, -100]);
      expect(byName('Installation Cost')).toEqual([-5000, 0, 0]);
      expect(byName('Disposal Cost')).toEqual([0, 0, -200]);
    });

    it('replots with new data when toggleCalculate changes', () => {
      const form = makeCashFlowForm();
      form.energySavings = 2000;
      fixture.componentRef.setInput('cashFlowForm', form);
      fixture.componentRef.setInput('toggleCalculate', false);
      fixture.detectChanges();
      expect(plotlyServiceSpy.newPlot).toHaveBeenCalledTimes(2);
      expect(plottedTraces().find(trace => trace.name === 'Energy Savings').y).toEqual([2000, 2000, 2000]);
    });
  });

  describe('template visibility', () => {
    it('shows the panel chart and expand button when not expanded', () => {
      expect(fixture.nativeElement.querySelector('#tabPanelDiv')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-expand')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('#expandedChartDiv')).toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-compress')).toBeNull();
    });

    it('shows the expanded chart and collapse button when expanded', fakeAsync(() => {
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      expect(fixture.nativeElement.querySelector('#expandedChartDiv')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-compress')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('#tabPanelDiv')).toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-expand')).toBeNull();
    }));
  });

  describe('expand / collapse', () => {
    it('replots into the expanded chart div after expanding', fakeAsync(() => {
      plotlyServiceSpy.newPlot.calls.reset();
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      expect(plotlyServiceSpy.newPlot).toHaveBeenCalledTimes(1);
      expect(plotlyServiceSpy.newPlot.calls.mostRecent().args[0]).toBe(fixture.nativeElement.querySelector('#expandedChartDiv'));
    }));

    it('collapses and replots into the panel div when Escape is pressed while expanded', fakeAsync(() => {
      component.expandChart();
      fixture.detectChanges();
      tick(100);
      plotlyServiceSpy.newPlot.calls.reset();
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      fixture.detectChanges();
      tick(100);
      expect(component.expanded).toBeFalse();
      expect(plotlyServiceSpy.newPlot.calls.mostRecent().args[0]).toBe(fixture.nativeElement.querySelector('#tabPanelDiv'));
    }));

    it('ignores Escape when not expanded', fakeAsync(() => {
      plotlyServiceSpy.newPlot.calls.reset();
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      tick(100);
      expect(plotlyServiceSpy.newPlot).not.toHaveBeenCalled();
    }));
  });

  describe('tooltips', () => {
    it('displays the expand tooltip after hovering for 200ms', fakeAsync(() => {
      component.initTooltip('btnExpandChart');
      tick(200);
      expect(component.displayExpandTooltip).toBeTrue();
    }));

    it('does not display the expand tooltip when hover ends before 200ms', fakeAsync(() => {
      component.initTooltip('btnExpandChart');
      component.hideTooltip('btnExpandChart');
      tick(200);
      expect(component.displayExpandTooltip).toBeFalse();
    }));
  });
});
