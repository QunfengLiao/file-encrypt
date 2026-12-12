const { app, BrowserWindow } = require('electron')
const { readFile, writeFile } = require('node:fs/promises')
const path = require('node:path')
const { Data } = require('resedit')

// 网页直接使用 SVG。窗口和安装包需要从同一原图导出的透明位图。
async function renderSeal(src) {
  const image = new Image()
  image.src = src
  await image.decode()
  const canvas = document.createElement('canvas')
  return [16, 20, 24, 32, 40, 48, 64, 96, 128, 256, 1024].map(size => {
    canvas.width = canvas.height = size
    canvas.getContext('2d').drawImage(image, 0, 0, size, size)
    return [size, canvas.toDataURL('image/png').split(',')[1]]
  })
}

app.setPath('userData', path.join(app.getPath('temp'), 'medilink-icon-renderer'))
app.whenReady().then(async () => {
  const root = path.join(__dirname, '..')
  const seal = await readFile(path.join(root, 'public', 'pkuhsc-seal.svg'))
  const window = new BrowserWindow({ show: false })
  await window.loadURL('about:blank')
  const src = 'data:image/svg+xml;base64,' + seal.toString('base64')
  const sizes = await window.webContents.executeJavaScript('(' + renderSeal + ')(' + JSON.stringify(src) + ')')
  const icon = new Data.IconFile()
  const target = path.join(root, 'electron', 'res')
  for (const [size, base64] of sizes) {
    const png = Buffer.from(base64, 'base64')
    if (size === 1024) await writeFile(path.join(target, 'medilink.png'), png)
    else icon.icons.push({ data: Data.RawIconItem.from(png, size, size, 32) })
  }
  await writeFile(path.join(target, 'medilink.ico'), Buffer.from(icon.generate()))
  app.quit()
}).catch(error => {
  console.error(error.message)
  app.exit(1)
})
