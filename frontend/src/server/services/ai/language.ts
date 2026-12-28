/** Works out how someone is talking: English, Tamil script, or Tanglish (Tamil typed in English letters). */
export type Style = 'en' | 'ta' | 'tanglish';

const TANGLISH =
  /\b(?:naan|nan|enaku|enakku|unga|ungaluku|enna|epdi|eppadi|evlo|evalo|evvalavu|thanni|thanneer|kudi(?:chen|chiten|kanum|kanu|kka|ngo)|sollu|sollunga|pannu|pannunga|panniten|pannanum|irukku|iruku|irukken|venum|venam|vendam|vendaam|nimisham|manikku|velai|thookam|thoongi?nen|saapt\w*|nyabagam|gnabagam|inniku|innaiku|naalaiku|romba|konjam|seri|aama|aamam|vanakkam|aachu|panren)\b/i;

export const detectStyle = (text: string): Style =>
  /[\u0B80-\u0BFF]/.test(text) ? 'ta' : TANGLISH.test(text) ? 'tanglish' : 'en';
