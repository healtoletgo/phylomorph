// @ts-check
// The paper itself, painted once (paper-tooth.js). A worker, as it takes a few tenths of a second on a phone.
import { toothed } from './paper-tooth.js';

self.onmessage = () => self.postMessage(toothed());
