import spawn from 'cross-spawn';

export function runGenerator(command, cwd) {
  const [executable, ...args] = command;
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd, stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(
            `Generator failed${signal ? ` with signal ${signal}` : ` with exit code ${code}`}.`,
          ),
        );
    });
  });
}
