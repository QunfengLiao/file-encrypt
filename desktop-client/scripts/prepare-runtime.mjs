import { execFileSync } from 'node:child_process'
import { accessSync, existsSync } from 'node:fs'
import path from 'node:path'

// 与方案一 JAR 一起放在 Maven 的构建目录，每个系统用本机 JDK 生成对应架构的运行时。
const target = path.resolve('../crypto-cli/scheme-one/target')
for (const file of ['electron/res/CPABE.jar', 'electron/res/pairingParameters.properties', path.join(target, 'medilink-cpabe-s1.jar')]) {
    accessSync(file)
}
const runtime = path.join(target, 'desktop-runtime')
const java = path.join(runtime, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
if (!existsSync(java)) {
    execFileSync('jlink', [
        '--add-modules', 'java.sql,jdk.crypto.ec,jdk.charsets,jdk.unsupported',
        '--strip-debug', '--no-header-files', '--no-man-pages', '--compress=2', '--output', runtime
    ], { stdio: 'inherit' })
}
execFileSync(java, ['-version'], { stdio: 'inherit' })
