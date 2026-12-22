// The living background on a page of its own (the 404): halfway between Bitcoin and Solana.
import { startBg } from './bg.js';
try { const bg = startBg(document.getElementById('bg')); if (bg) bg.depth(1.2, 1.8); } catch (e) { /* no WebGL */ }
