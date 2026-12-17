/**
 * Runs an npx package with Node forced to prefer IPv4.
 *
 * Why: on some networks the resolver returns IPv6 (AAAA) records that are not
 * routable. Node >= 20 resolves hostnames in `verbatim` order, so it dials the
 * AAAA address first; undici — the HTTP client inside modern CLIs — does not
 * fall back to IPv4 the way the core `https` module does, and the connection
 * dies with ECONNRESET. That is exactly what `wrangler login` reports as
 * "Could not reach the Cloudflare auth server ... (ECONNRESET)".
 *
 * Setting NODE_OPTIONS for the child process makes the CLI's Node start with
 * `--dns-result-order=ipv4first`, so it tries IPv4 before IPv6. On a healthy
 * network this changes nothing — both families get tried either way.
 */
import { spawn } from 'node:child_process';

/** Wrap an argument in quotes if it contains spaces, so cmd.exe keeps it whole. */
function quote(arg) {
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

/**
 * @param {string} pkg     npx package spec, e.g. 'wrangler@latest'
 * @param {string[]} args  arguments for the CLI
 */
export function runWithIpv4(pkg, args) {
  const env = { ...process.env };
  env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --dns-result-order=ipv4first`.trim();

  const argv = ['--yes', pkg, ...args];

  // On Windows npx is a .cmd shim, which spawn cannot execute directly — it has
  // to go through cmd.exe. Passing one pre-joined command string (instead of
  // shell:true with an args array) avoids Node's DEP0190 deprecation warning.
  const child =
    process.platform === 'win32'
      ? spawn('cmd.exe', ['/d', '/s', '/c', `npx ${argv.map(quote).join(' ')}`], { stdio: 'inherit', env })
      : spawn('npx', argv, { stdio: 'inherit', env });

  child.on('error', (err) => {
    console.error(`Не удалось запустить npx: ${err.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 0);
  });
}
