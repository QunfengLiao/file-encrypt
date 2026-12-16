"""Build deterministic, explicitly fictional consultation documents; never real patient data."""
import csv
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.local' / 'medical-demo'
OUT.mkdir(parents=True, exist_ok=True)
catalog = json.loads((ROOT / 'server/hospital-server/src/main/resources/demo/medical-demo.json').read_text('utf-8'))
users = {u['username']: u for u in catalog['users']}
font = Path('C:/Windows/Fonts/msyh.ttc')
pdfmetrics.registerFont(TTFont('Chinese', str(font), subfontIndex=0))
NOTICE = '虚构演示资料 · 非真实病历 · 不用于临床决策'
manifest = {'version': catalog['version'], 'notice': catalog['notice'], 'files': []}


def add(file, owner, folder='', case_id=None, kind=None):
    manifest['files'].append(dict(path=str(file), filename=file.name, owner=owner, folder=folder,
                                  caseId=case_id, kind=kind,
                                  sha256=hashlib.sha256(file.read_bytes()).hexdigest()))


def text_lines(c, text, x, y, width=480, size=10, leading=21, color='#425d57'):
    c.setFillColor(HexColor(color))
    c.setFont('Chinese', size)
    line = ''
    for char in text:
        if char == '\n' or pdfmetrics.stringWidth(line + char, 'Chinese', size) > width:
            c.drawString(x, y, line)
            y -= leading
            line = '' if char == '\n' else char
        else:
            line += char
    if line:
        c.drawString(x, y, line)
        y -= leading
    return y


def page(c, case, number, subtitle):
    c.setFillColor(HexColor('#f1f7f4'))
    c.rect(0, 722, 595, 120, fill=1, stroke=0)
    text_lines(c, '医联 MediLink / 跨机构远程会诊', 45, 798, size=16, color='#1d725d')
    text_lines(c, subtitle, 45, 761, size=23, color='#183c33')
    text_lines(c, NOTICE, 45, 699, size=10, color='#a56b31')
    c.setStrokeColor(HexColor('#d5e3dc'))
    c.line(45, 61, 550, 61)
    text_lines(c, f"{case['id']}  |  {case['date']}  |  {number} / 2", 45, 43, size=9)
    text_lines(c, '所有机构、人员和患者信息均为模拟；无真实患者标识。', 45, 28, size=8)


def section(c, title, body, y):
    y = text_lines(c, title, 45, y, size=12, color='#1d725d') - 5
    return text_lines(c, body, 45, y) - 21


for case in catalog['cases']:
    folder = f"{case['id']}_{case['topic']}_演示"
    dest = OUT / 'assets' / case['id']
    dest.mkdir(parents=True, exist_ok=True)
    owner, receiver = users[case['owner']], users[case['receiver']]
    name = f"{case['id']}_会诊申请与资料摘要_演示.pdf"
    file = dest / name
    c = canvas.Canvas(str(file), pagesize=(595, 842), invariant=1)
    c.setTitle(f"{case['id']} 会诊申请与资料摘要（虚构）")
    c.setAuthor('MediLink synthetic demonstration')
    page(c, case, 1, '跨机构远程会诊申请单')
    y = section(c, '01 / 会诊基本信息',
        f"会诊编号：{case['id']}\n讨论主题：{case['topic']}\n患者代号：{case['patient']}    性别：{case['sex']}    年龄：{case['age']} 岁\n申请日期：{case['date']}    讨论级别：{case['priority']}\n当前阶段：{case['phase']}", 655)
    y = section(c, '02 / 协作团队',
        f"发起机构：{case['sourceHospital']}\n申请医师：{owner['name']}    {case['department']}    {owner.get('title', '')}\n受邀机构：{case['targetHospital']}\n受邀医师：{receiver['name']}    {receiver.get('title', '')}", y)
    section(c, '03 / 本次资料讨论目标',
        '核对已提交资料的完整性、版本及采集时间；梳理需要补充的检查记录；通过远程协作记录各机构的资料反馈。\n本示例仅描述信息协作流程，不包含诊断结论、处方、药物剂量或治疗建议。', y)
    c.showPage()
    page(c, case, 2, '会诊资料摘要与交接清单')
    y = section(c, '01 / 模拟资料背景',
        f"主题：{case['topic']}。本案例模拟来自 {case['sourceHospital']} 的资料整理请求，由 {case['targetHospital']} 的同科室成员参与资料复核。\n代号 {case['patient']} 仅用于索引资料，不对应真实患者。", 655)
    y = section(c, '02 / 提交资料目录',
        'A. 会诊申请与资料摘要：当前 PDF，版本 v1.0。\nB. 联合讨论纪要：记录资料核验事项与责任分工。\nC. 资料核对清单：CSV 格式，便于核对材料完整性。\nD. 资料流转示意图：PNG 格式，非医学影像。', y)
    y = section(c, '03 / 访问与交接说明',
        '资料共享按医院、科室、医师职称及授权状态设置访问条件。示例共享中包含不同授权组合，便于验证满足策略与不满足策略的账号。\n分享对象以当前文件的实际访问策略为准。平台管理员身份不自动授予临床资料解密权限。', y)
    section(c, '04 / 讨论记录边界',
        '模拟结论：完成材料目录登记，后续意见由受邀成员记录。资料演示不模拟真实检查数值和诊断结果，不用于任何医疗决定。', y)
    c.save()
    add(file, case['owner'], folder, case['id'], 'pdf')

    file = dest / f"{case['id']}_联合讨论纪要_演示.txt"
    file.write_text(f"{NOTICE}\n\n{case['id']} / {case['topic']}\n日期：{case['date']}\n阶段：{case['phase']}\n\n发起：{case['sourceHospital']} {owner['name']}\n参与：{case['targetHospital']} {receiver['name']}\n科室：{case['department']}\n\n一、议题\n核验会诊资料目录、文件版本、资料提供机构及共享范围。\n\n二、模拟讨论记录\n1. 申请医师整理会诊申请单及资料摘要。\n2. 受邀医师核对文件可读性与材料完整性。\n3. 协调员汇总补充资料请求，登记共享有效期。\n\n三、待办事项\n申请方：补齐资料采集日期与来源说明。\n受邀方：反馈资料缺项，记录查阅情况。\n协调方：按会诊编号归档材料，确认参与成员授权状态。\n\n本纪要没有临床诊断、处方或治疗建议；签名均为模拟人物姓名。\n", encoding='utf-8')
    add(file, case['owner'], folder, case['id'], 'minutes')
    file = dest / f"{case['id']}_资料核对清单_演示.csv"
    with file.open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['会诊编号', '资料项目', '版本', '提供机构', '核对状态', '备注'])
        for index, item in enumerate(['申请单', '资料摘要', '讨论纪要', '流转示意图', '补充资料目录']):
            writer.writerow([case['id'], item, 'v1.0', case['sourceHospital'], '待补充' if index == 4 else '已登记', NOTICE])
    add(file, case['owner'], folder, case['id'], 'checklist')

    file = dest / f"{case['id']}_资料流转示意_非医学影像.png"
    im = Image.new('RGB', (1440, 900), '#f1f7f4')
    draw = ImageDraw.Draw(im)
    fonts = {size: ImageFont.truetype(str(font), size) for size in (22, 26, 32, 42)}
    def label(x, y, value, size=26, fill='#244c40'):
        draw.text((x, y), value, font=fonts[size], fill=fill)
    label(70, 65, '医联 MediLink / 会诊资料流转示意', 42)
    label(70, 135, f"{case['id']}  ·  {case['department']}", 26)
    label(70, 205, case['topic'], 32)
    for i, title in enumerate(['资料收集', '授权核验', '联合讨论', '资料归档']):
        x = 70 + i * 335
        draw.rounded_rectangle((x, 325, x + 280, 485), radius=22, fill='#ffffff', outline='#bfd8cd', width=2)
        label(x + 24, 347, f'0{i + 1}', 26, '#27836a')
        label(x + 24, 410, title, 32)
        if i < 3:
            draw.line((x + 290, 405, x + 320, 405), fill='#27836a', width=3)
            draw.polygon([(x + 320, 398), (x + 330, 405), (x + 320, 412)], fill='#27836a')
    label(70, 560, f"发起：{case['sourceHospital']} / {owner['name']}")
    label(70, 615, f"受邀：{case['targetHospital']} / {receiver['name']}")
    label(70, 725, '流程示意图，非医学影像。所有机构和人物均为虚构。', 26, '#9b682e')
    label(70, 780, NOTICE, 22, '#687b70')
    im.save(file)
    add(file, case['owner'], folder, case['id'], 'diagram')

for username, user in users.items():
    if user['role'] == 'admin':
        continue
    dest = OUT / 'assets' / username
    dest.mkdir(parents=True, exist_ok=True)
    file = dest / f"{user['name']}_会诊工作空间导览_演示.txt"
    owned = [case for case in catalog['cases'] if case['owner'] == username]
    invited = [case for case in catalog['cases'] if case['receiver'] == username]
    file.write_text(f"{NOTICE}\n\n姓名：{user['name']}\n账号：{username}\n机构：{user['hospital']}\n科室：{user['department']}\n职称：{user.get('title', '不适用')}\n\n本资料集：54 组模拟会诊，216 份病例配套文件。\n该账号发起案例：{len(owned)}\n该账号受邀案例：{len(invited)}（实际接收范围由文件策略决定）\n\n病例资料库：在“普通文件”页签按会诊编号打开文件夹。\n接收的共享：查看符合当前身份属性的资料。\n发起的共享：管理文件访问条件及有效期。\n访问控制：核对医院、科室、职称及授权状态。\n\n浏览器可管理和浏览文件；加密共享与解密下载请使用桌面客户端。\n资料中的患者、医院、医生和临床背景均为虚构。\n", encoding='utf-8')
    add(file, username, kind='guide')

(OUT / 'assets.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), 'utf-8')
print(json.dumps({'cases': len(catalog['cases']), 'files': len(manifest['files']), 'pdf': 54, 'pdfPages': 108}, ensure_ascii=False))
