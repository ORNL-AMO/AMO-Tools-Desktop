import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProcessHeatingModuleNoticeComponent } from './process-heating-module-notice.component';

describe('ProcessHeatingModuleNoticeComponent', () => {
  let fixture: ComponentFixture<ProcessHeatingModuleNoticeComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ProcessHeatingModuleNoticeComponent] });
    fixture = TestBed.createComponent(ProcessHeatingModuleNoticeComponent);
    fixture.componentRef.setInput('heading', 'Process Heating has been upgraded');
    fixture.componentRef.setInput('message', 'Classic View will be removed in a future release.');
    fixture.componentRef.setInput('linkText', 'Open in Classic View');
    element = fixture.nativeElement;
  });

  describe('rendering', () => {
    it('shows the heading, message and link', () => {
      fixture.detectChanges();

      expect(element.querySelector('.module-notice-heading').textContent.trim()).toBe('Process Heating has been upgraded');
      expect(element.querySelector('.module-notice-text').textContent).toContain('Classic View will be removed in a future release.');
      expect(element.querySelector('.module-notice-link').textContent.trim()).toBe('Open in Classic View');
    });

    it('has no link without link text', () => {
      fixture.componentRef.setInput('linkText', undefined);
      fixture.detectChanges();

      expect(element.querySelector('.module-notice-link')).toBeNull();
    });

    it('shows the megaphone icon unless given another', () => {
      fixture.detectChanges();
      expect(element.querySelector('.module-notice-icon').classList).toContain('fa-bullhorn');

      fixture.componentRef.setInput('icon', 'fa-exclamation');
      fixture.detectChanges();
      expect(element.querySelector('.module-notice-icon').classList).toContain('fa-exclamation');
    });

    it('has no dismiss button unless dismissible', () => {
      fixture.detectChanges();

      expect(element.querySelector('.module-notice-close')).toBeNull();
    });

    it('has a dismiss button when dismissible', () => {
      fixture.componentRef.setInput('dismissible', true);
      fixture.detectChanges();

      expect(element.querySelector('.module-notice-close')).not.toBeNull();
    });
  });

  describe('outputs', () => {
    it('reports a click on the link', () => {
      const linkClicked = jasmine.createSpy('linkClicked');
      fixture.componentInstance.linkClicked.subscribe(linkClicked);
      fixture.detectChanges();

      (element.querySelector('.module-notice-link') as HTMLButtonElement).click();

      expect(linkClicked).toHaveBeenCalledTimes(1);
    });

    it('reports a dismissal', () => {
      const dismissed = jasmine.createSpy('dismissed');
      fixture.componentInstance.dismissed.subscribe(dismissed);
      fixture.componentRef.setInput('dismissible', true);
      fixture.detectChanges();

      (element.querySelector('.module-notice-close') as HTMLButtonElement).click();

      expect(dismissed).toHaveBeenCalledTimes(1);
    });
  });
});
