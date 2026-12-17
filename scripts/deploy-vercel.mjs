#!/usr/bin/env node
/**
 * Vercel CLI launcher with IPv4 forced — see ipv4-run.mjs for why.
 *
 * Usage mirrors vercel:
 *   node scripts/deploy-vercel.mjs login     # one-time browser/email login
 *   node scripts/deploy-vercel.mjs --prod    # production deploy
 *   node scripts/deploy-vercel.mjs           # preview deploy
 */
import { runWithIpv4 } from './ipv4-run.mjs';

runWithIpv4('vercel@latest', process.argv.slice(2));
