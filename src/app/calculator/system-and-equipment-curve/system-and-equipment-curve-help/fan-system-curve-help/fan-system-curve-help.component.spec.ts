import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FanSystemCurveHelpComponent } from './fan-system-curve-help.component';

const PANEL_DESCRIPTION = 'A system resistance curve is a graphical representation';

const FIELD_CASES: Array<{ field: string, text: string }> = [
  { field: 'compressibilityFactor', text: 'The compressibility factor is the measure of how non-ideal the gas is.' },
  { field: 'systemLossExponent', text: 'The system loss exponent, or system friction loss exponent' },
  { field: 'pointOneFlowRate', text: 'Point 1 Flow Rate' },
  { field: 'pointOnePressure', text: 'Point 1 Pressure' },
  { field: 'pointTwoFlowRate', text: 'Point 2 Flow Rate' },
  { field: 'pointTwoPressure', text: 'Point 2 Pressure' },
  { field: 'modifiedPressure', text: 'Modified Condition: Pressure / Flow Rate' },
  { field: 'modifiedFlow', text: 'Modified Condition: Pressure / Flow Rate' },
];

const FIELD_TEXTS = Array.from(new Set(FIELD_CASES.map(fieldCase => fieldCase.text)));

const ALERT_FIELDS: string[] = [];

// Fields with no live help section (some only exist in commented-out HTML).
const HIDDEN_FIELDS: Array<string | undefined> = [undefined, 'default', 'specificGravity', 'modifiedHead'];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('FanSystemCurveHelpComponent', () => {
  let component: FanSystemCurveHelpComponent;
  let fixture: ComponentFixture<FanSystemCurveHelpComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [FanSystemCurveHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(FanSystemCurveHelpComponent);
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
