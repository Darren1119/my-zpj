import { build } from './staging.mjs';
import { verifyCandidate } from './output.mjs';
const [mode = 'preview'] = process.argv.slice(2);
if (mode === 'verify') console.log('Verified release', verifyCandidate().revision);
else if (mode === 'candidate' || mode === 'preview') await build(mode === 'candidate');
else throw Error('Choose preview, candidate or verify');
