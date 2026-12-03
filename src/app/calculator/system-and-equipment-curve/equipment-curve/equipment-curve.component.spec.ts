import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { BehaviorSubject } from 'rxjs';
import { EquipmentCurveComponent } from './equipment-curve.component';
import { SystemAndEquipmentCurveService } from '../system-and-equipment-curve.service';
import { Settings } from '../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeCurveServiceMock(collapsed: string, formView: string) {
  return {
    selectedEquipmentCurveFormView: new BehaviorSubject<string>(formView),
    equipmentCurveCollapsed: new BehaviorSubject<string>(collapsed),
    focusedCalculator: new BehaviorSubject<string>(undefined),
  };
}

describe('EquipmentCurveComponent', () => {
  let component: EquipmentCurveComponent;
  let fixture: ComponentFixture<EquipmentCurveComponent>;
  let curveService: ReturnType<typeof makeCurveServiceMock>;

  function setup(options: { collapsed?: string, formView?: string, isPrimaryCalculator?: boolean, equipmentType?: string } = {}): void {
    curveService = makeCurveServiceMock(options.collapsed ?? 'closed', options.formView ?? 'Equation');
    TestBed.overrideProvider(SystemAndEquipmentCurveService, { useValue: curveService });
    fixture = TestBed.createComponent(EquipmentCurveComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('equipmentType', options.equipmentType ?? 'pump');
    fixture.componentRef.setInput('isPrimaryCalculator', options.isPrimaryCalculator ?? false);
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NoopAnimationsModule],
      declarations: [EquipmentCurveComponent],
      providers: [{ provide: SystemAndEquipmentCurveService, useValue: {} }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('creates the component', () => {
      setup();
      expect(component).toBeTruthy();
    });

    it('sets the title to Pump for pump equipment', () => {
      setup({ equipmentType: 'pump' });
      expect(component.title).toBe('Pump');
      expect(query('h5.group-label').textContent).toContain('Pump Curve Data');
    });

    it('sets the title to Fan for fan equipment', () => {
      setup({ equipmentType: 'fan' });
      expect(component.title).toBe('Fan');
      expect(query('h5.group-label').textContent).toContain('Fan Curve Data');
    });

    it('reads the collapsed state and form view from the service', () => {
      setup({ collapsed: 'open', formView: 'Data' });
      expect(component.equipmentCurveCollapsed).toBe('open');
      expect(component.selectedFormView).toBe('Data');
    });
  });

  describe('collapse icons', () => {
    const cases = [
      { collapsed: 'open', isPrimaryCalculator: false, remove: true, add: false },
      { collapsed: 'closed', isPrimaryCalculator: false, remove: false, add: true },
      { collapsed: 'open', isPrimaryCalculator: true, remove: false, add: false },
      { collapsed: 'closed', isPrimaryCalculator: true, remove: false, add: false },
    ];
    cases.forEach(c => {
      it(`collapsed=${c.collapsed}, primary=${c.isPrimaryCalculator}: minus ${c.remove ? 'shown' : 'hidden'}, plus ${c.add ? 'shown' : 'hidden'}`, () => {
        setup({ collapsed: c.collapsed, isPrimaryCalculator: c.isPrimaryCalculator });
        expect(!!query('.remove-curve')).toBe(c.remove);
        expect(!!query('.add-curve')).toBe(c.add);
      });
    });
  });

  describe('form body visibility', () => {
    it('hides the form body and all forms when closed', () => {
      setup({ collapsed: 'closed', formView: 'Equation' });
      expect(query('.btn-group')).toBeNull();
      expect(query('app-by-equation-form')).toBeNull();
      expect(query('app-by-data-form')).toBeNull();
      expect(query('app-equipment-curve-form')).toBeNull();
    });

    it('hides the data form when closed even if the Data view is selected', () => {
      setup({ collapsed: 'closed', formView: 'Data' });
      expect(query('app-by-data-form')).toBeNull();
    });

    it('shows the view toggle and equipment curve form when open', () => {
      setup({ collapsed: 'open' });
      expect(query('.btn-group')).not.toBeNull();
      expect(query('app-equipment-curve-form')).not.toBeNull();
    });

    it('shows only the equation form when open with the Equation view', () => {
      setup({ collapsed: 'open', formView: 'Equation' });
      expect(query('app-by-equation-form')).not.toBeNull();
      expect(query('app-by-data-form')).toBeNull();
    });

    it('shows only the data form when open with the Data view', () => {
      setup({ collapsed: 'open', formView: 'Data' });
      expect(query('app-by-data-form')).not.toBeNull();
      expect(query('app-by-equation-form')).toBeNull();
    });

    it('marks the active view button', () => {
      setup({ collapsed: 'open', formView: 'Data' });
      const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('.btn-group button');
      expect(buttons[0].classList).not.toContain('active');
      expect(buttons[1].classList).toContain('active');
    });
  });

  describe('toggleCollapse', () => {
    it('does nothing for the primary calculator', () => {
      setup({ collapsed: 'closed', isPrimaryCalculator: true });
      component.toggleCollapse();
      expect(curveService.equipmentCurveCollapsed.getValue()).toBe('closed');
      expect(curveService.focusedCalculator.getValue()).toBeUndefined();
    });

    it('opens and focuses the curve calculator when closed', () => {
      setup({ collapsed: 'closed', equipmentType: 'fan' });
      component.toggleCollapse();
      expect(curveService.equipmentCurveCollapsed.getValue()).toBe('open');
      expect(curveService.focusedCalculator.getValue()).toBe('fan-curve');
      fixture.detectChanges();
      expect(query('app-equipment-curve-form')).not.toBeNull();
    });

    it('closes when open', () => {
      setup({ collapsed: 'open' });
      component.toggleCollapse();
      expect(curveService.equipmentCurveCollapsed.getValue()).toBe('closed');
      fixture.detectChanges();
      expect(query('app-equipment-curve-form')).toBeNull();
    });
  });

  describe('setFormView', () => {
    it('pushes the view to the service and swaps the rendered form', () => {
      setup({ collapsed: 'open', formView: 'Equation' });
      component.setFormView('Data');
      fixture.detectChanges();
      expect(curveService.selectedEquipmentCurveFormView.getValue()).toBe('Data');
      expect(query('app-by-data-form')).not.toBeNull();
      expect(query('app-by-equation-form')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops reacting to service changes after destroy', () => {
      setup({ collapsed: 'closed', formView: 'Equation' });
      fixture.destroy();
      curveService.equipmentCurveCollapsed.next('open');
      curveService.selectedEquipmentCurveFormView.next('Data');
      expect(component.equipmentCurveCollapsed).toBe('closed');
      expect(component.selectedFormView).toBe('Equation');
    });
  });
});
