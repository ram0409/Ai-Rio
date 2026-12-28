/** The assistant's name, and how to recognise someone calling it. Used by the browser and the server. */
export const ASSISTANT_NAME = 'Rio';

// Speech recognition also spells the name "Ryo" or "Reo". The name must open the sentence,
// so "book a trip to Rio" is not a call.
const WAKE = /^\s*(?:(?:hey|hay|ok|okay|hi|hello|ஹே|ஹாய்)[\s,]+)?(?:(?:rio|ryo|reo)\b|ரியோ(?![\u0B80-\u0BFF]))[\s,!.:?]*/i;

// Other things the recogniser writes for a short "Rio". Only trusted when that is all that was
// said, or after "hey", so ordinary sentences starting with these words are left alone.
const MISHEARD = /^\s*(?:(?:hey|hay|hi|hello)[\s,]+(?:real|leo|ria|rhea|riya|video|radio)\b|(?:leo|ria|rhea|riya)\s*[.!?]*$)[\s,!.:?]*/i;

export const hasWakeWord = (text: string) => WAKE.test(text) || MISHEARD.test(text);
export const stripWakeWord = (text: string) => text.replace(WAKE, '').replace(MISHEARD, '').trim();
