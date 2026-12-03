import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PumpCurveHelpComponent } from './pump-curve-help.component';

const PANEL_DESCRIPTION = 'Use pump curve calculator to develop a pump curve';

const FIELD_CASES: Array<{ field: string, text: string }> = [
  { field: 'maxFlow', text: 'The max flow rate in the pump curve graph.' },
  { field: 'equationOrder', text: 'Order of the polynomial used to find head as a function of flow rate' },
  { field: 'constant', text: 'Coefficient (constant) associated with flow to the zeroth power.' },
  { field: 'flow', text: 'Coefficient associated with flow to the first power.' },
  { field: 'flowTwo', text: 'Coefficient associated with flow to the second power.' },
  { field: 'flowThree', text: 'Coefficient associated with flow to the third power.' },
  { field: 'flowFour', text: 'Coefficient associated with flow to the fourth power.' },
  { field: 'flowFive', text: 'Coefficient associated with flow to the fifth power.' },
  { field: 'flowSix', text: 'Coefficient associated with flow to the sixth power.' },
  { field: 'baselineMeasurement', text: 'The impeller diameter/speed of the system in the original pump curve.' },
  { field: 'measurementOption', text: 'simulating a change in pipe diameter or pump speed.' },
];

const FIELD_TEXTS = Array.from(new Set(FIELD_CASES.map(fieldCase => fieldCase.text)));

const ALERT_FIELDS: string[] = ['baselineMeasurement', 'measurementOption'];

// Fields with no live help section (some only exist in commented-out HTML).
const HIDDEN_FIELDS: Array<string | undefined> = [undefined, 'default', 'exploreFlow', 'exploreHead', 'head'];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('PumpCurveHelpComponent', () => {
  let component: PumpCurveHelpComponent;
  let fixture: ComponentFixture<PumpCurveHelpComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PumpCurveHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PumpCurveHelpComponent);
    component = fixture.componentInstance;
  });

  function render(currentField: string | undefined): string {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
    return normalize(fixture.nativeElement.textContent);
  }

  function visibleFieldTexts(pageText: string): string[] {
    return FIELD_TEXTS.filter(text => pageText.includes(text));
  }

  describe('initialization', () => {
    it('creates the component', () => {
      fixture.detectChanges();
      expect(component).toBeTruthy();
    });
  });

  describe('template visibility', () => {
    HIDDEN_FIELDS.forEach(field => {
      it(`renders only the panel description when currentField is '${field}'`, () => {
        const pageText = render(field);
        expect(pageText).toContain(PANEL_DESCRIPTION);
        expect(visibleFieldTexts(pageText)).toEqual([]);
        expect(fixture.nativeElement.querySelector('.alert-warning')).toBeNull();
      });
    });

    FIELD_CASES.forEach(({ field, text }) => {
      it(`renders only the '${field}' help when currentField is '${field}'`, () => {
        const pageText = render(field);
        expect(pageText).toContain(PANEL_DESCRIPTION);
        expect(visibleFieldTexts(pageText)).toEqual([text]);
      });

      const showsAlert = ALERT_FIELDS.includes(field);
      it(`${showsAlert ? 'renders' : 'does not render'} the speed warning when currentField is '${field}'`, () => {
        render(field);
        expect(fixture.nativeElement.querySelectorAll('.alert-warning').length).toBe(showsAlert ? 1 : 0);
      });
    });

    it('replaces the field help when currentField changes', () => {
      const first = FIELD_CASES[0];
      const last = FIELD_CASES[FIELD_CASES.length - 1];
      render(first.field);
      const pageText = render(last.field);
      expect(visibleFieldTexts(pageText)).toEqual([last.text]);
    });
  });
});
