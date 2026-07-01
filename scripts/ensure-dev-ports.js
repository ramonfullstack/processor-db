const { execSync } = require('child_process');

const ports = [3000, 3001, 3002];
const pidsToKill = new Set();

function readListeningPids() {
  const output = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
  const lines = output.split(/\r?\n/);

  for (const line of lines) {
    if (!line.includes('LISTENING')) continue;

    const hasTargetPort = ports.some((port) => line.includes(`:${port}`));
    if (!hasTargetPort) continue;

    const parts = line.trim().split(/\s+/);
    const pid = parts[parts.length - 1];

    if (/^\d+$/.test(pid)) {
      pidsToKill.add(pid);
    }
  }
}

function killPid(pid) {
  if (process.platform === 'win32') {
    execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
  } else {
    execSync(`kill -9 ${pid}`, { stdio: 'ignore' });
  }
}

readListeningPids();

if (pidsToKill.size === 0) {
  console.log('No stale development processes found on the monitored ports.');
  process.exit(0);
}

for (const pid of pidsToKill) {
  try {
    killPid(pid);
    console.log(`Stopped stale process ${pid}.`);
  } catch {
    // Ignore already-terminated processes.
  }
}
