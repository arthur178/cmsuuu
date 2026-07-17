import { TestBed } from '@angular/core/testing';
import { QrCodeService } from './qr-code.service';

describe('QrCodeService', () => {
  let service: QrCodeService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(QrCodeService);
  });

  it('encodes text into a PNG image data URL', async () => {
    const dataUrl = await service.toDataUrl('https://www.uuu.com.tw/Course/Show/1/AZ-104');

    expect(dataUrl.startsWith('data:image/png')).toBeTrue();
    // A real encoded PNG is far longer than the mime prefix.
    expect(dataUrl.length).toBeGreaterThan(200);
  });

  it('produces different images for different input', async () => {
    const [a, b] = await Promise.all([service.toDataUrl('AAA'), service.toDataUrl('BBB')]);

    expect(a).not.toEqual(b);
  });
});
