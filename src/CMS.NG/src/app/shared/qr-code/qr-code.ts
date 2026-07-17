import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';

import { QrCodeService } from '@core/services/qr-code.service';

/**
 * Renders a QR code for an arbitrary string, with an optional title and a download action.
 * The host owns what to encode — this component is agnostic about URLs.
 */
@Component({
  selector: 'app-qr-code',
  imports: [ButtonModule],
  templateUrl: './qr-code.html',
  styleUrl: './qr-code.scss',
})
export class QrCode implements OnChanges {
  private readonly qrService = inject(QrCodeService);

  /** The string encoded into the QR image (e.g. a URL). */
  @Input({ required: true }) value = '';

  /** Caption shown above the image. */
  @Input() title = '';

  /** Base filename (without extension) for the downloaded PNG. */
  @Input() downloadName = 'qrcode';

  /** The generated `data:image/png;base64,...` URL, or null before it resolves / on failure. */
  protected readonly imageSrc = signal<string | null>(null);
  protected readonly failed = signal(false);

  ngOnChanges(): void {
    this.generate();
  }

  private generate(): void {
    if (!this.value) {
      this.imageSrc.set(null);
      return;
    }

    this.qrService.toDataUrl(this.value).then(
      (src) => {
        this.imageSrc.set(src);
        this.failed.set(false);
      },
      () => {
        this.imageSrc.set(null);
        this.failed.set(true);
      },
    );
  }

  /** Download the generated image as a PNG via a transient anchor. */
  protected download(): void {
    const src = this.imageSrc();
    if (!src) return;

    const anchor = document.createElement('a');
    anchor.href = src;
    anchor.download = `${this.downloadName || 'qrcode'}.png`;
    anchor.click();
  }
}
