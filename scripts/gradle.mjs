// Runs the Gradle wrapper in android/ on any OS (npm uses cmd.exe on Windows, which cannot run ./gradlew).
import { execFileSync } from 'node:child_process';
const cmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
execFileSync(cmd, process.argv.slice(2), { cwd: 'android', stdio: 'inherit', shell: process.platform === 'win32' });
