// Starts both apps together: register on :3000, dashboard on :3001.
// Usage: npm run dev     (Ctrl+C stops both)
import { spawn, spawnSync } from "node:child_process";

const apps = [
  { name: "register ", ws: "@nis-activity/register", color: "\x1b[32m" },
  { name: "dashboard", ws: "@nis-activity/dashboard", color: "\x1b[33m" },
];

const children = apps.map(({ name, ws, color }) => {
  const child = spawn(`npm run dev -w ${ws}`, { shell: true, env: process.env });
  const prefix = `${color}[${name}]\x1b[0m `;
  const pipe = (stream: NodeJS.ReadableStream, out: NodeJS.WriteStream) =>
    stream.on("data", (d: Buffer) => out.write(d.toString().replace(/^(?=.)/gm, prefix)));
  pipe(child.stdout!, process.stdout);
  pipe(child.stderr!, process.stderr);
  child.on("exit", (code) => console.log(`${prefix}exited (${code ?? "signal"})`));
  return child;
});

// On Windows, kill() only ends the cmd.exe wrapper and leaves the Next.js servers
// holding ports 3000/3001, so stop each child's whole process tree instead.
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (c.pid === undefined || c.exitCode !== null) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("SIGHUP", stop);
// If one app crashes (e.g. port busy), stop the other too instead of leaving it running.
children.forEach((c) => c.on("exit", (code) => { if (code) stop(); }));
