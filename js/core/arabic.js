/**
 * توحيد النص العربي للبحث (Arabic search normalization)
 * يجعل «أحمد» و«احمد» و«أحْمَد» متطابقة، و«ة/ه» و«ى/ي» كذلك.
 */
import { toLatinDigits } from './text.js';

export function normalizeArabic(input) {
  return toLatinDigits(String(input ?? ''))
    .replace(/[ً-ْٰـ]/g, '') // الحركات والتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
