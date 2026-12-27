// Checks the hidden prompt: type or paste anything, it should show only stars. Prints only the length.
import { askSecret } from './secret.mjs';
const v = await askSecret('TL_PROMPT_TEST', 'Test: type or paste any word (hidden): ');
console.log(`Got ${v.length} characters. If you saw only stars, the hidden prompt works.`);
