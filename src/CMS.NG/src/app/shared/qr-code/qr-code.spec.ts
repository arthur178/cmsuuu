import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { QrCodeService } from '@core/services/qr-code.service';
import { QrCode } from './qr-code';

const DATA_URL = 'data:image/png;base64,QQ==';

describe('QrCode', () => {
  let fixture: ComponentFixture<QrCode>;
  let qrService: jasmine.SpyObj<QrCodeService>;

  async function setup(inputs: { value: string; title?: string; downloadName?: string }): Promise<void> {
    qrService = jasmine.createSpyObj<QrCodeService>('QrCodeService', ['toDataUrl']);
    qrService.toDataUrl.and.resolveTo(DATA_URL);

    await TestBed.configureTestingModule({
      imports: [QrCode],
      providers: [provideNoopAnimations(), { provide: QrCodeService, useValue: qrService }],
    }).compileComponents();

    fixture = TestBed.createComponent(QrCode);
    fixture.componentRef.setInput('value', inputs.value);
    if (inputs.title !== undefined) fixture.componentRef.setInput('title', inputs.title);
    if (inputs.downloadName !== undefined) fixture.componentRef.setInput('downloadName', inputs.downloadName);

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('encodes exactly the value it is given', async () => {
    const url = 'https://www.uuu.com.tw/Course/Show/1/AZ-104';
    await setup({ value: url });

    expect(qrService.toDataUrl).toHaveBeenCalledOnceWith(url);
  });

  it('shows the title as a caption', async () => {
    await setup({ value: 'x', title: 'AZ-104' });

    expect(el().querySelector('[data-testid="qr-title"]')?.textContent).toContain('AZ-104');
  });

  it('renders the generated image', async () => {
    await setup({ value: 'x', title: 'AZ-104' });

    const img = el().querySelector<HTMLImageElement>('[data-testid="qr-image"]')!;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe(DATA_URL);
    expect(img.getAttribute('alt')).toBe('AZ-104');
  });

  it('download produces a PNG image via a named anchor', async () => {
    await setup({ value: 'x', title: 'AZ-104', downloadName: 'AZ-104' });

    // Capture the transient anchor the component builds.
    const anchor = document.createElement('a');
    const clickSpy = spyOn(anchor, 'click');
    spyOn(document, 'createElement').and.returnValue(anchor);

    (fixture.componentInstance as unknown as { download: () => void }).download();

    expect(anchor.href).toContain('data:image/png');
    expect(anchor.download).toBe('AZ-104.png');
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('wires the download button to the download action', async () => {
    await setup({ value: 'x', downloadName: 'AZ-104' });
    const spy = spyOn(
      fixture.componentInstance as unknown as { download: () => void },
      'download',
    );

    el()
      .querySelector<HTMLButtonElement>('[data-testid="qr-download"] button')!
      .click();

    expect(spy).toHaveBeenCalled();
  });

  it('does not encode or render an image when the value is empty', async () => {
    await setup({ value: '' });

    expect(qrService.toDataUrl).not.toHaveBeenCalled();
    expect(el().querySelector('[data-testid="qr-image"]')).toBeNull();
  });

  it('shows an error message when encoding fails', async () => {
    qrService = jasmine.createSpyObj<QrCodeService>('QrCodeService', ['toDataUrl']);
    qrService.toDataUrl.and.rejectWith(new Error('boom'));

    await TestBed.configureTestingModule({
      imports: [QrCode],
      providers: [provideNoopAnimations(), { provide: QrCodeService, useValue: qrService }],
    }).compileComponents();

    fixture = TestBed.createComponent(QrCode);
    fixture.componentRef.setInput('value', 'x');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el().querySelector('[data-testid="qr-error"]')).not.toBeNull();
    expect(el().querySelector('[data-testid="qr-image"]')).toBeNull();
  });
});
