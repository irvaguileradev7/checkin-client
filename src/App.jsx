import React, { useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate, Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { QRCodeSVG } from 'qrcode.react';
import Shell, { Bell, Dashboard, Vacations, buildLinks, useOutside } from './ui.jsx';

const PERMS = {
  'records.view_all': 'Ver todos los registros', 'records.view_own': 'Ver solo sus registros',
  'records.export': 'Imprimir/PDF/CSV', 'users.manage': 'Gestionar usuarios', 'roles.manage': 'Gestionar roles',
  'settings.manage': 'Personalización y configuración', 'qr.view': 'Ver pantalla QR', 'checkin': 'Marcar (escanear)',
  'incidences.manage': 'Gestionar incidencias', 'events.correct': 'Corregir marcaciones', 'audit.view': 'Ver bitácora de auditoría',
  'payroll.export': 'Exportar a nómina', 'profiles.view_all': 'Ver perfiles de otros empleados', 'schedules.manage': 'Asignar días de descanso',
  'vacations.request': 'Solicitar vacaciones', 'vacations.approve': 'Autorizar vacaciones (personal)', 'vacations.approve_hr': 'Autorizar vacaciones del personal de RH', 'vacations.adjust': 'Ajustar saldos de vacaciones',
};
const EV = { jornada_inicio: 'Inicio de jornada', comida_inicio: 'Inicio de comida', comida_fin: 'Fin de comida', jornada_fin: 'Fin de jornada' };
const GREET = { jornada_inicio: 'Bienvenido, ', comida_inicio: 'Buen provecho, ', comida_fin: 'Bienvenido de vuelta, ', jornada_fin: 'Nos vemos, ' };
const INC = { falta_justificada: 'Falta justificada', lactancia: 'Lactancia', vacaciones: 'Vacaciones', incapacidad: 'Incapacidad', ley_silla: 'Pausa Ley Silla' };

const DAYN = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'], ORDER = [1, 2, 3, 4, 5, 6, 0];
const toMin = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const netH = s => { const a = toMin(s.start), b = toMin(s.end); return a === null || b === null || a === b ? 0 : Math.max(0, ((b - a + 1440) % 1440 - (+s.meal || 0)) / 60); };

async function api(path, { method = 'GET', body } = {}) {
  const t = localStorage.getItem('token');
  const r = await fetch('/api' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && t && path !== '/checkin') { localStorage.removeItem('token'); location.href = '/login'; }
  if (!r.ok) throw new Error(d.error || 'Error');
  return d;
}
const beep = () => {
  try {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.value = 0.2;
    o.start(); setTimeout(() => { o.frequency.value = 1320; }, 120); setTimeout(() => { o.stop(); a.close(); }, 300);
  } catch {}
};
const fmtDT = s => s ? new Date(s).toLocaleString() : '—';

export default function App() {
  const [cfg, setCfg] = useState({}), [me, setMe] = useState(null), [ready, setReady] = useState(false);
  const nav = useNavigate();
  const loadCfg = () => api('/settings').then(setCfg);
  const loadMe = () => api('/me').then(setMe);
  useEffect(() => {
    loadCfg();
    (localStorage.getItem('token') ? loadMe().catch(() => {}) : Promise.resolve()).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty('--c', cfg.primary_color || '#2563eb');
    if (cfg.company_name) document.title = cfg.company_name;
  }, [cfg]);
  if (!ready) return null;
  const has = p => me?.permissions.includes(p);
  const logout = () => { localStorage.removeItem('token'); setMe(null); nav('/login'); };
  const Guard = ({ perm, children }) => !me ? <Navigate to="/login" /> : (!perm || perm.some(has)) ? children : <Navigate to="/" />;
  const home = !me ? '/login' : '/dashboard';
  const gate = me && !me.privacy_ok;
  return (<>
    <Shell cfg={cfg} me={me} gate={gate} has={has} logout={logout} topbar={<TopBar cfg={cfg} me={me} gate={gate} has={has} logout={logout} />}>{gate ? <Privacy onDone={loadMe} /> : <Routes>
      <Route path="/login" element={<Login cfg={cfg} onLogin={setMe} />} />
      <Route path="/dashboard" element={<Guard><Dashboard me={me} has={has} /></Guard>} />
      <Route path="/vacations" element={<Guard perm={['vacations.request', 'vacations.approve', 'vacations.approve_hr']}><Vacations me={me} has={has} /></Guard>} />
      <Route path="/profile" element={<Guard><Profile me={me} /></Guard>} />
      <Route path="/profile/:id" element={<Guard><Profile me={me} /></Guard>} />
      <Route path="/directory" element={<Guard perm={['profiles.view_all', 'users.manage']}><Directory /></Guard>} />
      <Route path="/scan" element={<Guard perm={['checkin']}><Scan /></Guard>} />
      <Route path="/records" element={<Guard perm={['records.view_all', 'records.view_own']}><Records me={me} cfg={cfg} /></Guard>} />
      <Route path="/incidences" element={<Guard perm={['incidences.manage']}><Incidences /></Guard>} />
      <Route path="/qr" element={!me ? <Navigate to="/login" /> : (has('qr.view') || me.home_today) ? <Qr /> : <Navigate to="/" />} />
      <Route path="/users" element={<Guard perm={['users.manage']}><Users /></Guard>} />
      <Route path="/roles" element={<Guard perm={['roles.manage']}><Roles /></Guard>} />
      <Route path="/daysoff" element={<Guard perm={['schedules.manage']}><DaysOff /></Guard>} />
      <Route path="/audit" element={<Guard perm={['audit.view']}><Audit /></Guard>} />
      <Route path="/settings" element={<Guard perm={['settings.manage']}><Settings reload={loadCfg} /></Guard>} />
      <Route path="*" element={<Navigate to={home} />} />
    </Routes>}</Shell>
  </>);
}

function TopBar({ cfg, me, gate, has, logout }) {
  const [open, setOpen] = useState(false), loc = useLocation(), barRef = useRef(null);
  useOutside(barRef, open, () => setOpen(false));
  useEffect(() => setOpen(false), [loc.pathname]);
  const links = buildLinks(has, me, gate);
  const showLogo = cfg.logo && cfg.brand_show !== 'text', showName = cfg.brand_show !== 'logo' || !cfg.logo;
  const brand = <span className="brand">{showLogo && <img src={cfg.logo} alt="" />}{showName && <b>{cfg.company_name}</b>}</span>;
  const items = links.map(([to, l]) => <Link key={to} to={to} onClick={() => setOpen(false)}>{l}</Link>);
  const out = me && <button onClick={logout}>Salir ({me.name})</button>;
  if (cfg.nav_mode !== 'burger') return <nav>{brand}{items}{me && !gate && <Bell />}{out}</nav>;
  const side = cfg.burger_side === 'right' ? 'right' : 'left', center = cfg.brand_align === 'center';
  const burger = me && !gate && <button className="burger" aria-label="Menú" onClick={() => setOpen(!open)}>☰</button>;
  return <nav className="bar3" ref={barRef}>
    <div className="s1">{side === 'left' && burger}{!center && brand}</div>
    <div className="s2">{center && brand}</div>
    <div className="s3">{me && !gate && <Bell />}{side === 'right' && burger}{gate && out}</div>
    <div className={'drawer ' + side + (open ? ' show' : '')}>{items}{out}</div>
  </nav>;
}

function Privacy({ onDone }) {
  const [p, setP] = useState(null), [sig, setSig] = useState(''), [ok, setOk] = useState(false), [err, setErr] = useState('');
  useEffect(() => { api('/privacy').then(setP); }, []);
  const go = async () => { try { await api('/privacy/accept', { method: 'POST', body: { signature_name: sig } }); onDone(); } catch (e) { setErr(e.message); } };
  return <div className="card"><h3>Aviso de Privacidad</h3>
    <p style={{ whiteSpace: 'pre-wrap' }}>{p?.text}</p>
    <label><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /> He leído y acepto el Aviso de Privacidad</label><br />
    <input placeholder="Escribe tu nombre completo (firma)" value={sig} onChange={e => setSig(e.target.value)} style={{ width: '100%', maxWidth: 400 }} /><br />
    <button className="b" disabled={!ok || sig.trim().length < 5} onClick={go}>Firmar y continuar</button> <span className="bad">{err}</span></div>;
}

function Login({ cfg, onLogin }) {
  const [f, setF] = useState({ email: '', password: '' }), [err, setErr] = useState(''), nav = useNavigate();
  const go = async e => {
    e.preventDefault();
    try {
      const { token } = await api('/login', { method: 'POST', body: f });
      localStorage.setItem('token', token); onLogin(await api('/me')); nav('/');
    } catch (e) { setErr(e.message); }
  };
  return <form className="card center" onSubmit={go} style={{ maxWidth: 360, margin: '40px auto' }}>
    {cfg.logo && <img src={cfg.logo} alt="" style={{ height: 60 }} />}<h2>{cfg.company_name}</h2>
    <input placeholder="Correo" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /><br />
    <input placeholder="Contraseña" type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /><br />
    <button className="b">Entrar</button><p className="bad">{err}</p>
  </form>;
}

function Scan() {
  const [msg, setMsg] = useState(null), [token, setToken] = useState(null), [opts, setOpts] = useState(null), [pin, setPin] = useState('');
  const tk = useRef(null);
  const reset = () => { tk.current = null; setToken(null); setOpts(null); setPin(''); };
  const loc = useLocation();
  useEffect(() => { const t = loc.state && loc.state.token; if (t && !tk.current) { tk.current = t; setToken(t); api('/checkin/next').then(r => setOpts(r.allowed)).catch(e => setMsg({ ok: false, t: e.message })); } }, []);
  useEffect(() => {
    const s = new Html5Qrcode('reader');
    s.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, async txt => {
      if (tk.current) return; tk.current = txt; setToken(txt);
      try { setOpts((await api('/checkin/next')).allowed); } catch (e) { setMsg({ ok: false, t: e.message }); reset(); }
    }).catch(e => setMsg({ ok: false, t: 'No se pudo abrir la cámara: ' + e }));
    return () => { s.isScanning && s.stop().then(() => s.clear()).catch(() => {}); };
  }, []);
  const send = async type => {
    try {
      const r = await api('/checkin', { method: 'POST', body: { token, pin, type } });
      beep(); setMsg({ ok: true, t: GREET[type] + r.name }); reset(); setTimeout(() => setMsg(null), 5000);
    } catch (e) { setMsg({ ok: false, t: e.message }); if (/QR/.test(e.message)) reset(); }
  };
  return <div className="card center"><h3>Escanea el QR de la entrada</h3>
    <div id="reader" style={{ maxWidth: 400, margin: 'auto' }} />
    {token && opts && <div>
      {opts.length === 0 ? <p>Ya registraste tu fin de jornada de hoy.</p> : <>
        <p><input type="password" inputMode="numeric" placeholder="Tu NIP" value={pin} onChange={e => setPin(e.target.value)} /></p>
        {opts.map(t => <button key={t} className="b" disabled={!pin} onClick={() => send(t)}>{EV[t]}</button>)}</>}
      <p><button className="b r" onClick={reset}>Cancelar</button></p></div>}
    {msg && <div className={'big ' + (msg.ok ? 'ok' : 'bad')}>{msg.t}</div>}</div>;
}

function Qr() {
  const [d, setD] = useState(null), nav = useNavigate();
  useEffect(() => {
    let t; const load = async () => { const r = await api('/qr'); setD(r); t = setTimeout(load, Math.max(r.expiresAt - Date.now(), 1000) + 500); };
    load(); return () => clearTimeout(t);
  }, []);
  return <div className="card center"><h3>Escanea para registrar tu marcación</h3>
    {d && <QRCodeSVG value={d.token} size={300} />}<p>Cambia cada 5 minutos</p>
    {d?.personal && <><p>Hoy es tu día de home office: este QR es personal y solo sirve para tu usuario.</p>
      <button className="b" onClick={() => nav('/scan', { state: { token: d.token } })}>Marcar desde este dispositivo</button></>}</div>;
}

const iso = d => d.toISOString().slice(0, 10);
function range(kind, date) {
  const d = new Date(date + 'T00:00:00Z'), y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (kind === 'day') return [date, date];
  if (kind === 'week') { const dow = (d.getUTCDay() + 6) % 7, a = new Date(d); a.setUTCDate(d.getUTCDate() - dow); const b = new Date(a); b.setUTCDate(a.getUTCDate() + 6); return [iso(a), iso(b)]; }
  if (kind === 'month') return [iso(new Date(Date.UTC(y, m, 1))), iso(new Date(Date.UTC(y, m + 1, 0)))];
  return [`${y}-01-01`, `${y}-12-31`];
}
function Records({ me, cfg }) {
  const all = me.permissions.includes('records.view_all'), exp = me.permissions.includes('records.export'), fix = me.permissions.includes('events.correct');
  const [kind, setKind] = useState('week'), [date, setDate] = useState(iso(new Date())), [uid, setUid] = useState('');
  const [users, setUsers] = useState([]), [rows, setRows] = useState([]), [err, setErr] = useState(''), [c, setC] = useState(null), [tick, setTick] = useState(0);
  const [from, to] = range(kind, date);
  useEffect(() => { if (all || fix) api('/users').then(setUsers).catch(() => {}); }, []);
  useEffect(() => {
    api(`/report?from=${from}&to=${to}${uid ? '&user_id=' + uid : ''}`).then(r => { setRows(r); setErr(''); }).catch(e => setErr(e.message));
  }, [from, to, uid, tick]);
  const sum = k => rows.reduce((a, r) => a + (r[k] || 0), 0).toFixed(2);
  const csv = () => {
    const H = ['Fecha', 'Código', 'Persona', 'Inicio jornada', 'Inicio comida', 'Fin comida', 'Fin jornada', 'Horas trabajadas', 'Ordinarias', 'Extra dobles', 'Extra triples', 'Cumplimiento', 'Incidencia', 'Alertas'];
    const L = rows.map(r => [r.date, r.code, r.user, r.inicio, r.comida_ini, r.comida_fin, r.fin, r.worked, r.ordinary, r.extra_double, r.extra_triple, r.status, [r.incidence, r.home && 'Home office'].filter(Boolean).join(', '), r.alerts.join('; ')]);
    const t = [H, ...L].map(l => l.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/csv' })); a.download = `registros_${from}_${to}.csv`; a.click();
  };
  const save = async e => {
    e.preventDefault();
    try { await api('/events/correct', { method: 'POST', body: c }); setC(null); setTick(tick + 1); } catch (x) { setErr(x.message); }
  };
  return <div className="card">
    <div className="row noprint">
      {all && <select value={uid} onChange={e => setUid(e.target.value)}><option value="">Todas las personas</option>{users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
      <select value={kind} onChange={e => setKind(e.target.value)}><option value="day">Día</option><option value="week">Semana</option><option value="month">Mes</option><option value="year">Año</option></select>
      <input type="date" value={date} onChange={e => setDate(e.target.value)} />
      {exp && <><button className="b" onClick={() => window.print()}>Imprimir / PDF</button><button className="b" onClick={csv}>CSV</button></>}
      {fix && <button className="b" onClick={() => setC({ user_id: uid || '', work_date: date, type: 'jornada_fin', time: '18:00', reason: '' })}>Corregir marcación</button>}
    </div>
    {c && <form className="row card noprint" onSubmit={save}>
      <select required value={c.user_id} onChange={e => setC({ ...c, user_id: +e.target.value })}><option value="">Persona…</option>{users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <input type="date" required value={c.work_date} onChange={e => setC({ ...c, work_date: e.target.value })} />
      <select value={c.type} onChange={e => setC({ ...c, type: e.target.value })}>{Object.entries(EV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <input type="time" required value={c.time} onChange={e => setC({ ...c, time: e.target.value })} />
      <input required minLength={5} placeholder="Justificación (obligatoria)" value={c.reason} onChange={e => setC({ ...c, reason: e.target.value })} style={{ minWidth: 220 }} />
      <button className="b">Guardar corrección</button><button type="button" className="b r" onClick={() => setC(null)}>Cancelar</button>
      <small>El registro original no se borra: queda en la bitácora de auditoría.</small>
    </form>}
    <h3 className="only-print">{cfg.company_name} — Registros del {from} al {to}</h3>
    <p className="bad">{err}</p>
    <div className="wrap"><table>
      <thead><tr><th>Fecha</th>{all && <th>Persona</th>}<th>Inicio</th><th>Ini. comida</th><th>Fin comida</th><th>Fin</th><th>Horas</th><th>Ord.</th><th>Extra x2</th><th>Extra x3</th><th>Cumplimiento</th><th>Notas</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>
        <td>{r.date}</td>{all && <td>{r.user}{r.code ? ` (${r.code})` : ''}</td>}<td>{r.inicio || '—'}</td><td>{r.comida_ini || '—'}</td><td>{r.comida_fin || '—'}</td>
        <td className={r.alerts.includes('Sin salida') ? 'red' : ''}>{r.fin || (r.alerts.includes('Sin salida') ? 'Sin salida' : '—')}</td>
        <td>{r.worked ?? '—'}</td><td>{r.ordinary}</td><td>{r.extra_double}</td><td>{r.extra_triple}</td>
        <td><span className={'pill ' + r.color}>{r.status}</span></td>
        <td className={r.alerts.some(a => a !== 'Sin salida') ? 'orange' : ''}>{[r.home && 'Home office', r.incidence, ...r.alerts.filter(a => a !== 'Sin salida')].filter(Boolean).join(' · ')}</td></tr>)}</tbody>
      <tfoot><tr><th colSpan={all ? 7 : 6}>Totales</th><th>{sum('ordinary')}</th><th>{sum('extra_double')}</th><th>{sum('extra_triple')}</th><th colSpan="2"></th></tr></tfoot>
    </table></div></div>;
}

function Incidences() {
  const [list, setList] = useState([]), [users, setUsers] = useState([]), [err, setErr] = useState('');
  const t0 = iso(new Date());
  const [f, setF] = useState({ user_id: '', type: 'falta_justificada', date_from: t0, date_to: t0, minutes: '', notes: '' });
  const load = () => { api('/incidences').then(setList); api('/users').then(setUsers); }; useEffect(load, []);
  const add = async e => { e.preventDefault(); try { await api('/incidences', { method: 'POST', body: { ...f, user_id: +f.user_id, minutes: f.minutes ? +f.minutes : null } }); setErr(''); load(); } catch (x) { setErr(x.message); } };
  const del = async i => { const reason = prompt('Motivo de la cancelación'); if (reason) { try { await api(`/incidences/${i.id}/void`, { method: 'PUT', body: { reason } }); load(); } catch (x) { setErr(x.message); } } };
  return <>
    <form className="card row" onSubmit={add}>
      <select required value={f.user_id} onChange={e => setF({ ...f, user_id: e.target.value })}><option value="">Persona…</option>{users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <select value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{Object.entries(INC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <input type="date" value={f.date_from} onChange={e => setF({ ...f, date_from: e.target.value })} />
      <input type="date" value={f.date_to} onChange={e => setF({ ...f, date_to: e.target.value })} />
      <input type="number" placeholder="Minutos (opc.)" value={f.minutes} onChange={e => setF({ ...f, minutes: e.target.value })} style={{ width: 120 }} />
      <input placeholder="Notas / folio" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      <button className="b">Registrar</button><span className="bad">{err}</span>
    </form>
    <div className="card wrap"><table>
      <thead><tr><th>Persona</th><th>Tipo</th><th>Del</th><th>Al</th><th>Min.</th><th>Notas</th><th>Registró</th><th></th></tr></thead>
      <tbody>{list.map(i => <tr key={i.id} style={i.voided_at ? { textDecoration: 'line-through', opacity: .5 } : {}}>
        <td>{i.employee}</td><td>{INC[i.type]}</td><td>{i.date_from}</td><td>{i.date_to}</td><td>{i.minutes || ''}</td><td>{i.notes}</td><td>{i.created_by}</td>
        <td>{!i.voided_at && <button className="b r" onClick={() => del(i)}>Cancelar</button>}</td></tr>)}</tbody></table></div></>;
}

function Audit() {
  const [rows, setRows] = useState([]), [v, setV] = useState(null);
  useEffect(() => { api('/audit').then(setRows); }, []);
  return <div className="card">
    <div className="row noprint"><button className="b" onClick={() => api('/audit/verify').then(setV)}>Verificar integridad de la bitácora</button>
      {v && <b className={v.ok ? 'ok' : 'bad'}>{v.ok ? `Íntegra (${v.checked} eventos verificados)` : `¡ALTERADA! Evento ${v.brokenAt}`}</b>}
      <button className="b" onClick={() => window.print()}>Imprimir / PDF</button></div>
    <AuditDays /><h3>Correcciones realizadas</h3>
    <div className="wrap"><table>
      <thead><tr><th>Cuándo</th><th>Persona</th><th>Evento</th><th>Original</th><th>Nuevo</th><th>Corrigió</th><th>Justificación</th><th>Dispositivo / IP</th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.id}>
        <td>{fmtDT(r.created_at)}</td><td>{r.employee}{r.employee_code ? ` (${r.employee_code})` : ''}</td><td>{EV[r.type]} · {r.work_date}</td>
        <td>{r.original_ts ? fmtDT(r.original_ts) : 'Sin registro (omitido)'}</td><td>{fmtDT(r.new_ts)}</td><td>{r.corrected_by}</td><td>{r.reason}</td>
        <td title={r.device}>{(r.device || '').slice(0, 40)} · {r.ip}</td></tr>)}</tbody></table></div></div>;
}

function Users() {
  const E = { name: '', email: '', password: '', role_id: '', employee_code: '', pin: '', position: '', hire_date: '', birth_date: '' };
  const [users, setUsers] = useState([]), [roles, setRoles] = useState([]), [f, setF] = useState(E), [err, setErr] = useState('');
  const load = () => { api('/users').then(setUsers); api('/roles').then(setRoles); }; useEffect(load, []);
  const add = async e => { e.preventDefault(); try { await api('/users', { method: 'POST', body: { ...f, role_id: +f.role_id, position: f.position || null, birth_date: f.birth_date || null } }); setF(E); setErr(''); load(); } catch (e) { setErr(e.message); } };
  const upd = (id, body) => api('/users/' + id, { method: 'PUT', body }).then(load).catch(e => setErr(e.message));
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return <>
    <form className="card row" onSubmit={add}>
      <input placeholder="Nombre" required value={f.name} onChange={set('name')} />
      <input placeholder="Correo" type="email" required value={f.email} onChange={set('email')} />
      <input placeholder="Contraseña" type="password" required value={f.password} onChange={set('password')} />
      <input placeholder="Cargo" value={f.position} onChange={set('position')} style={{ width: 130 }} />
      <label>Ingreso <input type="date" required value={f.hire_date} onChange={set('hire_date')} /></label>
      <label>Nacimiento <input type="date" value={f.birth_date} onChange={set('birth_date')} /></label>
      <input placeholder="ID de empleado" required value={f.employee_code} onChange={set('employee_code')} style={{ width: 130 }} />
      <input placeholder="NIP (4-8 dígitos)" required pattern="\d{4,8}" value={f.pin} onChange={set('pin')} style={{ width: 150 }} />
      <select required value={f.role_id} onChange={set('role_id')}><option value="">Rol…</option>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      <button className="b">Añadir usuario</button><span className="bad">{err}</span>
    </form>
    <div className="card wrap"><table>
      <thead><tr><th>ID emp.</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>NIP</th><th>Activo</th><th></th></tr></thead>
      <tbody>{users.map(u => <tr key={u.id}>
        <td>{u.employee_code || <button className="b" onClick={() => { const c = prompt('ID de empleado'); if (c) upd(u.id, { employee_code: c }); }}>Asignar</button>}</td>
        <td><Link to={'/profile/' + u.id}>{u.name}</Link></td><td>{u.email}</td>
        <td><select value={u.role_id} onChange={e => upd(u.id, { role_id: +e.target.value })}>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></td>
        <td><button className="b" onClick={() => { const p = prompt('Nuevo NIP (4-8 dígitos)'); if (p) upd(u.id, { pin: p }); }}>{u.has_pin ? 'Cambiar' : 'Asignar'}</button></td>
        <td><input type="checkbox" checked={u.active} onChange={e => upd(u.id, { active: e.target.checked })} /></td>
        <td><button className="b" onClick={() => { const p = prompt('Nueva contraseña'); if (p) upd(u.id, { password: p }); }}>Contraseña</button></td>
      </tr>)}</tbody></table></div></>;
}

function Roles() {
  const [roles, setRoles] = useState([]), [name, setName] = useState(''), [err, setErr] = useState('');
  const load = () => api('/roles').then(setRoles); useEffect(() => { load(); }, []);
  const toggle = (r, p) => setRoles(roles.map(x => x.id === r.id ? { ...x, permissions: x.permissions.includes(p) ? x.permissions.filter(y => y !== p) : [...x.permissions, p] } : x));
  const save = r => api('/roles/' + r.id, { method: 'PUT', body: r }).then(() => setErr('Guardado')).catch(e => setErr(e.message));
  const del = r => api('/roles/' + r.id, { method: 'DELETE' }).then(load).catch(e => setErr(e.message));
  return <>
    <div className="card row"><input placeholder="Nuevo rol" value={name} onChange={e => setName(e.target.value)} />
      <button className="b" onClick={async () => { if (name) { await api('/roles', { method: 'POST', body: { name, permissions: [] } }); setName(''); load(); } }}>Crear rol</button>
      <span>{err}</span></div>
    {roles.map(r => <div className="card" key={r.id}>
      <input value={r.name} onChange={e => setRoles(roles.map(x => x.id === r.id ? { ...x, name: e.target.value } : x))} />
      <div className="row">{Object.entries(PERMS).map(([p, l]) => <label key={p}><input type="checkbox" checked={r.permissions.includes(p)} onChange={() => toggle(r, p)} /> {l}</label>)}</div>
      <button className="b" onClick={() => save(r)}>Guardar</button><button className="b r" onClick={() => del(r)}>Eliminar</button>
    </div>)}</>;
}

function Settings({ reload }) {
  const [f, setF] = useState(null), [msg, setMsg] = useState(''), [key, setKey] = useState('');
  useEffect(() => { api('/settings/admin').then(setF); }, []);
  if (!f) return null;
  const logo = e => { const fl = e.target.files[0]; if (!fl) return; const r = new FileReader(); r.onload = () => setF({ ...f, logo: r.result }); r.readAsDataURL(fl); };
  const save = async () => {
    try { const r = await api('/settings', { method: 'PUT', body: f }); await reload(); setMsg('Guardado. ' + (r.warnings || []).join(' · ')); }
    catch (e) { setMsg('No se guardó: ' + e.message); }
  };
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const setDay = (d, k, v) => setF({ ...f, schedule: { ...f.schedule, [d]: { ...f.schedule[d], [k]: v } } });
  const weekly = ORDER.reduce((a, d) => a + (f.schedule[d].on ? netH(f.schedule[d]) : 0), 0), lim = f.lft.weekly_limit;
  const hint = `${location.origin}/api/payroll?from=2027-01-01&to=2027-01-15&format=csv  (header x-api-key)`;
  return <div className="card">
    <h3>Personalización</h3>
    <p>Nombre: <input value={f.company_name || ''} onChange={set('company_name')} /></p>
    <p>Color: <input type="color" value={f.primary_color || '#2563eb'} onChange={set('primary_color')} /></p>
    <p>Logo: <input type="file" accept="image/*" onChange={logo} /> {f.logo && <><img src={f.logo} alt="" height="40" /> <button className="b r" onClick={() => setF({ ...f, logo: null })}>Quitar</button></>}</p>
    <h3>Barra superior</h3>
    <div className="row">
      <label>Estilo <select value={f.nav_mode} onChange={set('nav_mode')}><option value="sidebar">Barra lateral con encabezado</option><option value="classic">Clásica (opciones visibles)</option><option value="burger">Menú con botón (hamburguesa)</option></select></label>
      {f.nav_mode === 'burger' && <>
        <label>Logo/nombre <select value={f.brand_align} onChange={set('brand_align')}><option value="left">A la izquierda</option><option value="center">Al centro</option></select></label>
        <label>Botón del menú <select value={f.burger_side} onChange={set('burger_side')}><option value="left">Izquierda</option><option value="right">Derecha</option></select></label></>}
      <label>Mostrar <select value={f.brand_show} onChange={set('brand_show')}><option value="both">Logo y nombre</option><option value="logo">Solo logo</option><option value="text">Solo nombre</option></select></label>
    </div>
    <small>Guarda y se aplica a toda la empresa.</small>
    <h3>Días y horarios de trabajo</h3>
    <div className="wrap"><table>
      <thead><tr><th>Día</th><th>Labora</th><th>Entrada</th><th>Salida</th><th>Comida (min)</th><th>Horas netas</th></tr></thead>
      <tbody>{ORDER.map(d => { const s = f.schedule[d]; return <tr key={d} style={s.on ? {} : { opacity: .5 }}>
        <td>{DAYN[d]}</td><td><input type="checkbox" checked={s.on} onChange={e => setDay(d, 'on', e.target.checked)} /></td>
        <td><input type="time" value={s.start} disabled={!s.on} onChange={e => setDay(d, 'start', e.target.value)} /></td>
        <td><input type="time" value={s.end} disabled={!s.on} onChange={e => setDay(d, 'end', e.target.value)} /></td>
        <td><input type="number" min="0" style={{ width: 80 }} value={s.meal} disabled={!s.on} onChange={e => setDay(d, 'meal', e.target.value)} /></td>
        <td>{s.on ? netH(s).toFixed(2) : '—'}</td></tr>; })}</tbody></table></div>
    <p className={weekly > lim + 1e-9 ? 'red' : 'ok'}>Semana: {weekly.toFixed(2)} h. Máximo legal en {f.lft.year}: {lim} h.</p>
    <small>Máximos por año: {Object.entries(f.lft.table).map(([y, v]) => `${y}: ${v[0]} h`).join(' · ')}. Jornada diurna máx. 8 h/día (nocturna 7, mixta 7.5). No se puede guardar un horario que exceda estos límites. Los días de descanso de cada empleado se indican en su perfil.</small>
    <h3>Tolerancia y horas extra</h3>
    <p>Tolerancia de retardo (min): <input type="number" style={{ width: 70 }} value={f.tolerance_min} onChange={set('tolerance_min')} />
      {' '}Máx. horas extra por día: <input type="number" step="0.5" style={{ width: 70 }} value={f.max_ot_day} onChange={set('max_ot_day')} />
      {' '}Máx. días con extra por semana: <input type="number" style={{ width: 70 }} value={f.max_ot_days_week} onChange={set('max_ot_days_week')} /></p>
    <p>Zona horaria: <input value={f.timezone} onChange={set('timezone')} /></p>
    <h3>Aviso de privacidad</h3>
    <textarea rows="8" style={{ width: '100%' }} value={f.privacy_text} onChange={set('privacy_text')} />
    <small>Si cambias el texto, todos los usuarios deberán firmarlo de nuevo (versión actual: {f.privacy_version}).</small>
    <h3>Integración con nómina</h3>
    <p><button className="b" onClick={async () => setKey((await api('/settings/payroll-key', { method: 'POST' })).key)}>Generar API key (invalida la anterior)</button></p>
    {key && <p>Cópiala ahora, no se vuelve a mostrar: <code>{key}</code></p>}
    <small>Tu sistema de nómina consulta: {hint}</small>
    <p><button className="b" onClick={save}>Guardar todo</button> {msg}</p></div>;
}

function Profile({ me }) {
  const { id } = useParams();
  const pid = id || 'me', canEdit = me.permissions.includes('users.manage');
  const [p, setP] = useState(null), [e, setE] = useState(null), [err, setErr] = useState('');
  const load = () => api('/profile/' + pid).then(x => { setP(x); setErr(''); }).catch(x => setErr(x.message));
  useEffect(() => { setP(null); load(); }, [pid]);
  if (err) return <p className="bad">{err}</p>;
  if (!p) return null;
  let tenure = '—';
  if (p.hire_date) {
    const a = new Date(p.hire_date + 'T00:00:00'), n = new Date();
    let m = (n.getFullYear() - a.getFullYear()) * 12 + n.getMonth() - a.getMonth() - (n.getDate() < a.getDate() ? 1 : 0);
    m = Math.max(m, 0); tenure = `${Math.floor(m / 12)} año(s), ${m % 12} mes(es)`;
  }
  const save = async ev => {
    ev.preventDefault();
    try { await api('/users/' + p.id, { method: 'PUT', body: { position: e.position || null, hire_date: e.hire_date || null, birth_date: e.birth_date || null } }); setE(null); load(); }
    catch (x) { setErr(x.message); }
  };
  const Row = ({ k, v }) => <tr><th style={{ width: 170 }}>{k}</th><td>{v || '—'}</td></tr>;
  return <div className="card">
    <h3>{p.name}</h3>
    <table><tbody>
      <Row k="ID de empleado" v={p.employee_code} /><Row k="Cargo" v={p.position} /><Row k="Correo" v={p.email} /><Row k="Rol" v={p.role} />
      <Row k="Fecha de ingreso" v={p.hire_date} /><Row k="Antigüedad" v={tenure} /><Row k="Fecha de nacimiento" v={p.birth_date} />
      <Row k="Días de descanso" v={(p.days_off || []).map(d => DAYN[d]).join(', ')} /><Row k="Días de home office" v={(p.home_days || []).map(d => DAYN[d]).join(', ')} /><Row k="Estatus" v={p.active ? 'Activo' : 'Inactivo'} />
    </tbody></table>
    {canEdit && !e && <p><button className="b" onClick={() => setE({ position: p.position || '', hire_date: p.hire_date || '', birth_date: p.birth_date || '' })}>Editar datos</button></p>}
    {e && <form className="row" onSubmit={save}>
      <input placeholder="Cargo" value={e.position} onChange={x => setE({ ...e, position: x.target.value })} />
      <label>Ingreso <input type="date" required value={e.hire_date} onChange={x => setE({ ...e, hire_date: x.target.value })} /></label>
      <label>Nacimiento <input type="date" value={e.birth_date} onChange={x => setE({ ...e, birth_date: x.target.value })} /></label>
      <button className="b">Guardar</button><button type="button" className="b r" onClick={() => setE(null)}>Cancelar</button></form>}
  </div>;
}

function Directory() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/users').then(setRows); }, []);
  return <div className="card wrap"><table>
    <thead><tr><th>ID</th><th>Nombre</th><th>Cargo</th><th>Ingreso</th><th>Estatus</th><th></th></tr></thead>
    <tbody>{rows.map(u => <tr key={u.id}><td>{u.employee_code || '—'}</td><td>{u.name}</td><td>{u.position || '—'}</td><td>{u.hire_date || '—'}</td>
      <td>{u.active ? 'Activo' : 'Inactivo'}</td><td><Link to={'/profile/' + u.id}>Ver perfil</Link></td></tr>)}</tbody></table></div>;
}

function DaysOff() {
  const [rows, setRows] = useState([]), [err, setErr] = useState('');
  const load = () => api('/users').then(setRows); useEffect(() => { load(); }, []);
  const toggle = async (u, d, kind, on) => {
    let off = u.days_off || [], home = u.home_days || [];
    const add = a => [...new Set([...a, d])], del = a => a.filter(x => x !== d);
    if (kind === 'off') { off = on ? add(off) : del(off); if (on) home = del(home); }
    else { home = on ? add(home) : del(home); if (on) off = del(off); }
    setRows(rows.map(x => x.id === u.id ? { ...x, days_off: off, home_days: home } : x));
    try { await api(`/users/${u.id}/days-off`, { method: 'PUT', body: { days_off: off, home_days: home } }); setErr(''); } catch (e) { setErr(e.message); load(); }
  };
  const cells = (u, kind) => ORDER.map(d => <td key={kind + d}><input type="checkbox" checked={((kind === 'off' ? u.days_off : u.home_days) || []).includes(d)} onChange={e => toggle(u, d, kind, e.target.checked)} /></td>);
  return <div className="card">
    <p><b>Descanso:</b> el empleado no trabaja ese día (no se cuenta falta ni retardo). <b>Home office:</b> ese día puede ver su QR personal en su propio dispositivo y marcar desde casa (queda registrado como home office). Un día no puede ser ambos. Cada cambio queda en Auditoría.</p>
    <p className="bad">{err}</p>
    <div className="wrap"><table>
      <thead><tr><th rowSpan="2">Empleado</th><th colSpan="7">Descanso</th><th colSpan="7">Home office</th></tr>
        <tr>{ORDER.map(d => <th key={'a' + d}>{DAYN[d].slice(0, 3)}</th>)}{ORDER.map(d => <th key={'b' + d}>{DAYN[d].slice(0, 3)}</th>)}</tr></thead>
      <tbody>{rows.filter(u => u.active).map(u => <tr key={u.id}><td>{u.name}</td>{cells(u, 'off')}{cells(u, 'home')}</tr>)}</tbody></table></div></div>;
}

function AuditDays() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/audit/days-off').then(setRows).catch(() => {}); }, []);
  return <><h3>Cambios de días de descanso</h3><div className="wrap"><table>
    <thead><tr><th>Cuándo</th><th>Empleado</th><th>Asignación</th><th>Cambió</th><th>Dispositivo / IP</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}><td>{fmtDT(r.changed_at)}</td><td>{r.employee}</td>
      <td>{r.kind === 'home office' ? 'Home office: ' : 'Descansa: '}{r.days_off.length ? r.days_off.map(d => DAYN[d]).join(', ') : 'Ninguno'}</td><td>{r.changed_by}</td>
      <td title={r.device}>{(r.device || '').slice(0, 40)} · {r.ip}</td></tr>)}</tbody></table></div></>;
}
