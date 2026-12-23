"""Draws the GCSE paper tracker icon: an oxblood wax seal embossed with an owl,
a quill and ribbon tails, on a mahogany card in a gilt frame.

Writes icon.svg (the full tile) and icon-fg.svg (the adaptive-icon foreground),
which make_icons.js turns into the Android PNGs. app.js draws the same tile for
the desktop app (the ICON_SVG constant there is generated from icon.svg).
"""
import math, os
HERE = os.path.dirname(os.path.abspath(__file__))

A, B = (418, 96), (230, 330)
dx, dy = B[0] - A[0], B[1] - A[1]
L = math.hypot(dx, dy); d = (dx / L, dy / L); n = (-d[1], d[0])
M = (A[0] + .45 * dx, A[1] + .45 * dy)
f = lambda p: f'{p[0]:.1f} {p[1]:.1f}'
c1 = (M[0] + n[0] * 56, M[1] + n[1] * 56); c2 = (M[0] - n[0] * 44, M[1] - n[1] * 44)
barbs = ''
for i in range(2, 9):
    t = i / 10; P = (A[0] + t * dx, A[1] + t * dy); w = 1 - abs(t - .45) * 1.4
    barbs += f'M{f(P)} L{f((P[0] + n[0] * 30 * w - d[0] * 14, P[1] + n[1] * 30 * w - d[1] * 12))} '
    barbs += f'M{f(P)} L{f((P[0] - n[0] * 23 * w - d[0] * 12, P[1] - n[1] * 23 * w - d[1] * 10))} '
seal_pts = ' L'.join(f'{256 + (118 + 6 * math.cos(22 * a)) * math.cos(a):.1f} {262 + (118 + 6 * math.cos(22 * a)) * math.sin(a):.1f}' for a in [i / 264 * 2 * math.pi for i in range(265)])
beads = ''.join(f'<circle cx="{256 + 101 * math.cos(i / 26 * 2 * math.pi):.1f}" cy="{262 + 101 * math.sin(i / 26 * 2 * math.pi):.1f}" r="2.6"/>' for i in range(26))

defs = '''<defs>
<radialGradient id="pap" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#44261b"/><stop offset=".65" stop-color="#2a1711"/><stop offset="1" stop-color="#1a0d09"/></radialGradient>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a6a2c"/><stop offset=".3" stop-color="#e3c77c"/><stop offset=".55" stop-color="#a47c34"/><stop offset=".78" stop-color="#e8cf8a"/><stop offset="1" stop-color="#7a5a22"/></linearGradient>
<radialGradient id="wax" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#a8363f"/><stop offset=".55" stop-color="#7a1f24"/><stop offset="1" stop-color="#511317"/></radialGradient>
</defs>'''
art = f'''<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M{f(B)} L150 430" stroke="#dccba8" stroke-width="5"/><path d="M150 430 l-7 14 l14 -6 Z" fill="#c9a75a" stroke="#c9a75a" stroke-width="2"/>
<path d="M{f(A)} Q{f(c1)} {f(B)} Q{f(c2)} {f(A)}Z" fill="#f7f0df" stroke="#3a2c22" stroke-width="3"/>
<path d="{barbs}" stroke="#8b7558" stroke-width="1.8"/><path d="M{f(A)} L{f(B)}" stroke="#3a2c22" stroke-width="3"/></g>
<path d="M226 344 L262 356 L234 470 L216 450 L198 468Z" fill="#6b1a1f" stroke="#c9a75a" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M286 344 L250 356 L278 470 L296 450 L314 468Z" fill="#7a1f24" stroke="#c9a75a" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M232 380 L246 384 M270 384 L282 380" stroke="#3f0e11" stroke-width="1.5"/>
<path d="M{seal_pts}Z" fill="none" stroke="#c9a75a" stroke-width="7" stroke-opacity=".9"/><path d="M{seal_pts}Z" fill="url(#wax)" stroke="#3f0e11" stroke-width="2"/>
<g fill="#9a3540">{beads}</g>
<circle cx="256" cy="262" r="91" fill="none" stroke="#4c1013" stroke-width="3.5"/><circle cx="256" cy="262" r="87" fill="none" stroke="#b44a53" stroke-width="2"/>
<path d="M206 238 L196 194 L228 214 C246 206 266 206 284 214 L316 194 L306 238 C318 264 310 300 256 324 C202 300 194 264 206 238Z" fill="#8f2a31" stroke="#4c1013" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M214 228 C230 219 244 221 254 233 M298 228 C282 219 268 221 258 233" fill="none" stroke="#d29a90" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="232" cy="250" r="22" fill="#6a1a1f" stroke="#d29a90" stroke-width="3"/><circle cx="280" cy="250" r="22" fill="#6a1a1f" stroke="#d29a90" stroke-width="3"/>
<circle cx="232" cy="252" r="9.5" fill="#24090b"/><circle cx="280" cy="252" r="9.5" fill="#24090b"/><circle cx="236" cy="246" r="3.2" fill="#f0d2c8"/><circle cx="284" cy="246" r="3.2" fill="#f0d2c8"/>
<path d="M249 272 H263 L256 293Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M234 302 l8 6 l8 -6 M262 302 l8 6 l8 -6" fill="none" stroke="#4c1013" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="206" cy="188" rx="40" ry="13" transform="rotate(-32 206 188)" fill="#ffffff" fill-opacity=".15"/>'''
corner = '<g transform="translate({x} {y})"><path d="M0 -14 L14 0 L0 14 L-14 0Z" fill="url(#gold)" stroke="#5b4318" stroke-width="1.2"/><circle r="3.4" fill="#7a1f24"/></g>'
tile = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">{defs}
<rect x="16" y="16" width="480" height="480" rx="92" fill="url(#pap)" stroke="#5a3d22" stroke-width="2"/>
<rect x="44" y="44" width="424" height="424" rx="66" fill="none" stroke="#8a6a3a" stroke-width="3"/>
<rect x="58" y="58" width="396" height="396" rx="54" fill="none" stroke="url(#gold)" stroke-width="6"/>
<rect x="68" y="68" width="376" height="376" rx="46" fill="none" stroke="#a8803a" stroke-width="1.4" stroke-dasharray="2 6"/>
{''.join(corner.format(x=x, y=y) for x, y in [(98, 98), (414, 98), (98, 414), (414, 414)])}
{art}</svg>'''
fg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">{defs}
<g transform="translate(256 262) scale(.6) translate(-256 -262)"><circle cx="256" cy="262" r="232" fill="none" stroke="url(#gold)" stroke-width="7"/><circle cx="256" cy="262" r="219" fill="none" stroke="#a8803a" stroke-width="2" stroke-dasharray="2 7"/>{art}</g></svg>'''
open(os.path.join(HERE, 'icon.svg'), 'w').write(tile)
open(os.path.join(HERE, 'icon-fg.svg'), 'w').write(fg)
# keep the desktop app's icon in step with the Android one
app = os.path.join(HERE, '..', 'app.js')
s = open(app).read()
start = s.index('const ICON_SVG = ') if 'const ICON_SVG = ' in s else -1
line = 'const ICON_SVG = ' + repr(tile.replace('\n', '')).replace('\\\\', '\\') + ';\n'
if start >= 0:
    end = s.index('\n', start) + 1; s = s[:start] + line + s[end:]
else:
    s = s.replace('// ---------- desktop app ----------\n', '// ---------- desktop app ----------\n' + line)
open(app, 'w').write(s)
print('icon.svg, icon-fg.svg and app.js ICON_SVG written')
