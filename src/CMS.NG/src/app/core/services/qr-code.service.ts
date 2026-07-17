import { Injectable } from '@angular/core';
import * as QRCode from 'qrcode';

/**
 * Thin wrapper around the `qrcode` library. Kept as an injectable seam so components can be tested
 * against a stub instead of driving a real canvas encode.
 */
@Injectable({ providedIn: 'root' })
export class QrCodeService {
  /** Encode `text` as a PNG data URL (`data:image/png;base64,...`). */
  toDataUrl(text: string): Promise<string> {
    return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
  }
}
