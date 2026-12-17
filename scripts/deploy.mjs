#!/usr/bin/env node
/**
 * Wrangler (Cloudflare Pages) launcher with IPv4 forced — see ipv4-run.mjs for
 * why. Kept as a thin wrapper so `node scripts/deploy.mjs ...` stays the entry
 * point used by the npm scripts and documented in the README.
 *
 * Usage mirrors wrangler:
 *   node scripts/deploy.mjs login
 *   node scripts/deploy.mjs pages deploy dist --project-name=dota-guesser
 */
import { runWithIpv4 } from './ipv4-run.mjs';

runWithIpv4('wrangler@latest', process.argv.slice(2));
