import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import path from 'node:path'

export function javaPath(packaged, home) {
    const root = packaged ? path.join(process.resourcesPath, 'runtime') : home
    return root ? path.join(root, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java'
}

// 两种密码程序都使用逐行 JSON。一个请求号只接收启动它的进程的响应。
export function createJavaRpc(java, args, cwd) {
    let active, nextId = 0

    function stop(worker, error) {
        if (active === worker) active = null
        for (const request of worker.requests.values()) request.reject(error)
        worker.requests.clear()
        if (worker.child.exitCode === null && !worker.child.killed) worker.child.kill()
    }

    function start() {
        if (active) return active
        // Linux 未安装中文语言包时，zh_CN 会让 JVM 用 ASCII 解析文件路径。
        const locale = process.platform === 'linux' ? 'C.UTF-8' : 'zh_CN.UTF-8'
        const env = { ...process.env, LANG: locale, LC_ALL: locale }
        const child = spawn(java, args, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
        const worker = { child, requests: new Map() }
        active = worker
        const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
        lines.on('line', line => {
            // 旧 FAME 包也会向标准输出写入说明文字。
            let reply
            try { reply = JSON.parse(line) } catch { return }
            const request = worker.requests.get(reply?.id)
            if (!request) return
            worker.requests.delete(reply.id)
            if (reply.status === 'success') request.resolve(reply.result)
            else request.reject(new Error(reply.result || '密码运算失败'))
        })
        const failed = () => stop(worker, new Error('密码程序已断开，请重试'))
        child.once('error', failed)
        child.once('close', failed)
        child.stdin.on('error', failed)
        return worker
    }

    async function call(method, params) {
        const id = ++nextId
        const line = JSON.stringify({ id, method, params })
        const worker = start()
        return new Promise((resolve, reject) => {
            worker.requests.set(id, { resolve, reject })
            worker.child.stdin.write(line + '\n', error => {
                if (error) stop(worker, new Error('无法向密码程序提交请求'))
            })
        })
    }

    function close() {
        if (active) stop(active, new Error('密码程序已关闭'))
    }
    return { start, call, close }
}
