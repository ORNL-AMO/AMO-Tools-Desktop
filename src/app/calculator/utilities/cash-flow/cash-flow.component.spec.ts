import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CashFlowComponent } from './cash-flow.component';
import { CashFlowService } from './cash-flow.service';
import { CashFlowForm } from './cash-flow';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';

function makeSavedForm(): CashFlowForm {
  return {
    lifeYears: 3,
    energySavings: 1000,
    salvageInput: 100,
    installationCost: 2000,
    operationCost: 50,
    otherCost: 0,
    junkCost: 10,
    otherSavings: 0,
    discountRate: 5,
    includeTaxes: 0,
    taxRate: 30,
    depreciationMethod: 0,
    advancedCashflows: [0, 0, 0],
  };
}

describe('CashFlowComponent', () => {
  let component: CashFlowComponent;
  let fixture: ComponentFixture<CashFlowComponent>;
  let cashFlowService: CashFlowService;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  async function setup(defaultPanelTab?: string, inputData?: CashFlowForm) {
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbServiceMock = { globalSettings: { defaultPanelTab: defaultPanelTab } as any };

    await TestBed.configureTestingModule({
      declarations: [CashFlowComponent],
      providers: [
        CashFlowService,
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    cashFlowService = TestBed.inject(CashFlowService);
    cashFlowService.inputData = inputData;
    fixture = TestBed.createComponent(CashFlowComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  describe('initialization', () => {
    it('creates the component and sends the analytics event', async () => {
      await setup();
      expect(component).toBeTruthy();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-cash-flow');
    });

    it('uses the example form when the service has no saved input', async () => {
      await setup();
      expect(component.cashFlowForm.lifeYears).toBe(15);
      expect(component.cashFlowForm.installationCost).toBe(250000);
      expect(component.cashFlowForm.advancedCashflows.length).toBe(15);
    });

    it('uses the saved service input when present', async () => {
      const saved = makeSavedForm();
      await setup(undefined, saved);
      expect(component.cashFlowForm).toBe(saved);
    });

    it('defaults to the results tab', async () => {
      await setup();
      expect(component.tabSelect).toBe('results');
    });

    it('uses the global default panel tab when set', async () => {
      await setup('help');
      expect(component.tabSelect).toBe('help');
    });

    it('calculates outputs and results on init', async () => {
      await setup();
      expect(component.cashFlowOutputsAndResults).toBeDefined();
      expect(component.cashFlowOutputsAndResults.yearlyCashFlowOutputs.cashFlowOutputs.length).toBe(16);
      expect(component.cashFlowResults.payback).toBe((250000 * 12) / 50000);
    });
  });

  describe('calculation triggers', () => {
    beforeEach(async () => {
      await setup();
    });

    it('calculate flips toggleCalculate and recomputes from the current form', () => {
      const toggleBefore = component.toggleCalculate;
      component.cashFlowForm.installationCost = 100000;
      component.calculate();
      expect(component.toggleCalculate).toBe(!toggleBefore);
      expect(component.cashFlowResults.payback).toBe((100000 * 12) / 50000);
      expect(component.cashFlowOutputsAndResults.yearlyCashFlowOutputs.cashFlowOutputs[0].capitalExpenditures).toBe(-100000);
    });

    it('btnResetData zeroes the form, saves it to the service and recalculates', () => {
      component.btnResetData();
      expect(component.cashFlowForm.lifeYears).toBe(0);
      expect(component.cashFlowForm.advancedCashflows).toEqual([]);
      expect(cashFlowService.inputData).toBe(component.cashFlowForm);
      expect(component.cashFlowOutputsAndResults.yearlyCashFlowOutputs.cashFlowOutputs.length).toBe(1);
    });

    it('btnGenerateExample restores the example form, saves it and recalculates', () => {
      component.btnResetData();
      component.btnGenerateExample();
      expect(component.cashFlowForm.lifeYears).toBe(15);
      expect(cashFlowService.inputData).toBe(component.cashFlowForm);
      expect(component.cashFlowOutputsAndResults.yearlyCashFlowOutputs.cashFlowOutputs.length).toBe(16);
    });
  });

  describe('user actions', () => {
    beforeEach(async () => {
      await setup();
    });

    it('setField updates currentField', () => {
      component.setField('discountRate');
      expect(component.currentField).toBe('discountRate');
    });

    it('setSmallScreenTab updates smallScreenTab', () => {
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('template visibility', () => {
    beforeEach(async () => {
      await setup();
    });

    it('always renders the form', () => {
      expect(query('app-cash-flow-form')).not.toBeNull();
    });

    const TABS: Array<{ tab: string, shown: string, hidden: Array<string> }> = [
      { tab: 'results', shown: 'app-cash-flow-results', hidden: ['app-cash-flow-help', 'app-cash-flow-diagram'] },
      { tab: 'diagram', shown: 'app-cash-flow-diagram', hidden: ['app-cash-flow-help', 'app-cash-flow-results'] },
      { tab: 'help', shown: 'app-cash-flow-help', hidden: ['app-cash-flow-diagram', 'app-cash-flow-results'] },
    ];

    TABS.forEach(({ tab, shown, hidden }) => {
      it(`shows only ${shown} when the ${tab} tab is selected`, () => {
        component.setTab(tab);
        fixture.detectChanges();
        expect(query(shown)).not.toBeNull();
        hidden.forEach(selector => expect(query(selector)).toBeNull());
      });
    });

    it('shows no panel content when the selected tab is unknown', () => {
      component.setTab('other');
      fixture.detectChanges();
      ['app-cash-flow-help', 'app-cash-flow-diagram', 'app-cash-flow-results'].forEach(selector => {
        expect(query(selector)).toBeNull();
      });
    });

    it('switches tabs when a tab link is clicked', () => {
      const links: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.panel-tab-item a'));
      links.find(link => link.textContent.trim() === 'Diagram').click();
      fixture.detectChanges();
      expect(query('app-cash-flow-diagram')).not.toBeNull();
      expect(query('app-cash-flow-results')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('saves the current form to the service on destroy', async () => {
      await setup();
      cashFlowService.inputData = undefined;
      const form = component.cashFlowForm;
      fixture.destroy();
      expect(cashFlowService.inputData).toBe(form);
    });
  });
});
