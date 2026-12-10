/** पहचानी गई file का type। */
export interface DetectedFileType {
  mimeType: string;
  extension: string;
}

/**
 * File के पहले bytes ("magic bytes") देखकर असली type पहचानो।
 * User का बताया type या file का नाम भरोसे लायक नहीं — कोई भी .exe को
 * .pdf नाम दे सकता है। सिर्फ PDF, PNG, JPEG चलते हैं; बाकी पर null।
 */
export function detectFileType(content: Buffer): DetectedFileType | null {
  // PDF: "%PDF-"
  if (startsWith(content, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { mimeType: 'application/pdf', extension: 'pdf' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWith(content, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  // JPEG: FF D8 FF
  if (startsWith(content, [0xff, 0xd8, 0xff])) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  return null;
}

/** क्या content इन bytes से शुरू होता है? */
function startsWith(content: Buffer, expected: number[]): boolean {
  if (content.length < expected.length) {
    return false;
  }
  for (let index = 0; index < expected.length; index++) {
    if (content[index] !== expected[index]) {
      return false;
    }
  }
  return true;
}
