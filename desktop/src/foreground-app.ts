/** Reports the process name of the focused application. Never window titles or contents. */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const WINDOWS_SCRIPT = (parent: number) => `
Add-Type -Namespace HM -Name Win -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint id);'
while (Get-Process -Id ${parent} -ErrorAction SilentlyContinue) {
  $id = 0
  [void][HM.Win]::GetWindowThreadProcessId([HM.Win]::GetForegroundWindow(), [ref]$id)
  try { [Console]::Out.WriteLine((Get-Process -Id $id -ErrorAction Stop).ProcessName) } catch { [Console]::Out.WriteLine('') }
  Start-Sleep -Seconds 4
}`;

const run = (command: string, args: string[]) =>
  new Promise<string>((resolve) => execFile(command, args, { timeout: 3000 }, (error, out) => resolve(error ? '' : out.trim())));

export class ForegroundApp {
  current = '';
  private child: ChildProcess | null = null;
  private timer: NodeJS.Timeout | null = null;

  start() {
    if (this.child || this.timer) return;
    if (process.platform === 'win32') {
      this.child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_SCRIPT(process.pid)], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      this.child.stdout!.on('data', (chunk: Buffer) => {
        const lines = chunk.toString().trim().split(/\r?\n/);
        this.current = lines.at(-1)?.trim() ?? '';
      });
      this.child.on('error', () => (this.current = ''));
      return;
    }
    this.timer = setInterval(async () => {
      if (process.platform === 'darwin') {
        // macOS asks the user for Accessibility permission the first time.
        this.current = await run('osascript', ['-e', 'tell application "System Events" to get name of first application process whose frontmost is true']);
      } else {
        const pid = await run('xdotool', ['getactivewindow', 'getwindowpid']);
        this.current = /^\d+$/.test(pid) ? (await readFile(`/proc/${pid}/comm`, 'utf8').catch(() => '')).trim() : '';
      }
    }, 4000);
  }

  stop() {
    this.child?.kill();
    this.child = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.current = '';
  }
}
