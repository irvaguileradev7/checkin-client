import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import * as L from 'lucide-react';
import { api } from './api.js';

export const Icon = ({ n, size = 19 }) => { const C = L[n] || L.Circle; return <C size={size} />; };

export function buildLinks(has, me, gate) {
  if (!me || gate) return [];
  const l = [['/dashboard', 'Inicio', 'Home']];
  if (has('checkin')) l.push(['/scan', 'Marcar', 'ScanLine']);
  if (has('records.view_all') || has('records.view_own')) l.push(['/records', 'Registros', 'ClipboardList']);
  if (has('vacations.request') || has('vacations.approve') || has('vacations.approve_hr')) l.push(['/vacations', 'Vacaciones', 'Plane']);
  l.push(['/profile', 'Mi perfil', 'User']);
  if (has('profiles.view_all') || has('users.manage')) l.push(['/directory', 'Empleados', 'Users']);
  if (has('incidences.manage')) l.push(['/incidences', 'Incidencias', 'FileText']);
  if (has('qr.view') || me.home_today) l.push(['/qr', has('qr.view') ? 'Pantalla QR' : 'Mi QR (home office)', 'QrCode']);
  if (has('schedules.manage')) l.push(['/daysoff', 'Descansos', 'CalendarDays']);
  if (has('users.manage')) l.push(['/users', 'Usuarios', 'UserPlus']);
  if (has('roles.manage')) l.push(['/roles', 'Roles', 'Shield']);
  if (has('audit.view')) l.push(['/audit', 'Auditoría', 'ShieldCheck']);
  if (has('settings.manage')) l.push(['/settings', 'Configuración', 'Settings']);
  return l;
}

// Cierra cualquier despliegue al hacer clic/tocar fuera de el, o con la tecla Esc
export function useOutside(ref, active, close) {
  useEffect(() => {
    if (!active) return;
    const down = e => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [active]);
}

function useNotif(on) {
  const [d, setD] = useState({ items: [], unread: 0, pending: 0 });
  const load = () => api('/notifications').then(setD).catch(() => {});
  useEffect(() => { if (!on) return; load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [on]);
  return [d, load];
}

export function Bell({ n }) {
  const own = useNotif(!n), [d, load] = n || own, [open, setOpen] = useState(false), nav = useNavigate(), ref = useRef(null);
  useOutside(ref, open, () => setOpen(false));
  const read = async it => {
    if (!it.read_at) await api('/notifications/read', { method: 'POST', body: { id: it.id } }).catch(() => {});
    setOpen(false); load(); if (it.link) nav(it.link);
  };
  const all = async () => { await api('/notifications/read', { method: 'POST', body: {} }); load(); };
  return <div className="bell" ref={ref}>
    <button onClick={() => { setOpen(!open); if (!open) load(); }} aria-label="Notificaciones"><Icon n="Bell" />{d.unread > 0 && <span className="bd">{d.unread}</span>}</button>
    <div className={'pop' + (open ? ' show' : '')}>
      <div className="row" style={{ justifyContent: 'space-between', padding: '4px 8px' }}><b>Notificaciones</b>{d.unread > 0 && <button className="lnk" onClick={all}>Marcar todo leído</button>}</div>
      {d.pending > 0 && <div className="it un" onClick={() => { setOpen(false); nav('/vacations'); }}><b>Tienes {d.pending} solicitud(es) pendiente(s) por autorizar</b></div>}
      {d.items.length === 0 && d.pending === 0 && <div className="it">Sin notificaciones</div>}
      {d.items.map(it => <div key={it.id} className={'it' + (it.read_at ? '' : ' un')} onClick={() => read(it)}>{it.text}<small>{new Date(it.created_at).toLocaleString()}</small></div>)}
    </div>
  </div>;
}

export default function Shell({ cfg, me, gate, has, logout, topbar, children }) {
  const [open, setOpen] = useState(false), loc = useLocation(), n = useNotif(!!me && cfg.nav_mode === 'sidebar');
  useEffect(() => setOpen(false), [loc.pathname]);
  const asideRef = useRef(null);
  useOutside(asideRef, open, () => setOpen(false));
  if (!me) return <div className="login-bg">{children}</div>;
  if (cfg.nav_mode !== 'sidebar') return <>{topbar}<main key={loc.pathname} className="page">{children}</main></>;
  const links = buildLinks(has, me, gate), title = (links.find(([to]) => loc.pathname.startsWith(to)) || [])[1] || '';
  const showLogo = cfg.logo && cfg.brand_show !== 'text', showName = cfg.brand_show !== 'logo' || !cfg.logo;
  const initials = me.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
  return <div className="shell">
    <aside ref={asideRef} className={'side' + (open ? ' open' : '')}>
      <div className="side-brand"><span className="brand">{showLogo && <img src={cfg.logo} alt="" />}{showName && <b>{cfg.company_name}</b>}</span></div>
      <div className="slinks">{links.map(([to, label, icon]) =>
        <NavLink key={to} to={to} className={({ isActive }) => 'sl' + (isActive ? ' act' : '')}>
          <Icon n={icon} /><span>{label}</span>{to === '/vacations' && n[0].pending > 0 && <i className="dot">{n[0].pending}</i>}
        </NavLink>)}</div>
      <button className="sl" onClick={logout}><Icon n="LogOut" /><span>Salir</span></button>
    </aside>
    <div className={'scrim' + (open ? ' show' : '')} onClick={() => setOpen(false)} />
    <div className="main">
      <header className="hdr">
        <button className="hb" onClick={() => setOpen(true)} aria-label="Menú"><Icon n="Menu" /></button>
        <h1>{title}</h1><div className="sp" />
        {!gate && <Bell n={n} />}
        <div className="av" title={me.name}>{initials}</div>
      </header>
      <main key={loc.pathname} className="page">{children}</main>
    </div>
  </div>;
}

export function Dashboard({ me, has }) {
  const today = new Date().toLocaleDateString('en-CA');
  const all = has('records.view_all'), own = has('records.view_own');
  const [rows, setRows] = useState([]), [pend, setPend] = useState(0), [mine, setMine] = useState(0), [vac, setVac] = useState(null);
  useEffect(() => {
    if (all || own) api(`/report?from=${today}&to=${today}`).then(setRows).catch(() => {});
    api('/notifications').then(d => setPend(d.pending)).catch(() => {});
    if (has('vacations.request')) api('/vacations/balance/me').then(b => setVac(b.no_hire ? null : b.available)).catch(() => {});
    if (has('vacations.request')) api('/vacations').then(v => setMine(v.filter(x => x.mine && x.status === 'pendiente').length)).catch(() => {});
  }, []);
  const r = rows[0];
  return <>
    <div className="stats">
      {all ? <>
        <div className="stat primary"><small>Presentes hoy</small><b>{rows.length}</b></div>
        <div className="stat"><small>Retardos hoy</small><b>{rows.filter(x => x.status === 'Retardo').length}</b></div>
        <div className="stat"><small>Solicitudes por autorizar</small><b>{pend}</b></div>
      </> : <>
        <div className="stat primary"><small>Mi entrada de hoy</small><b>{r?.inicio || '—'}</b></div>
        <div className="stat"><small>Mi estado hoy</small><b style={{ fontSize: 20 }}>{r?.status || 'Sin registro'}</b></div>
        <div className="stat"><small>Mis solicitudes pendientes</small><b>{mine}</b></div>
      </>}
      {vac !== null && <div className="stat"><small>Vacaciones disponibles</small><b>{vac}</b></div>}
    </div>
    <div className="card"><h3>Hola, {me.name}</h3>
      <div className="row">
        {has('checkin') && <Link className="b" to="/scan">Marcar entrada/salida</Link>}
        {has('vacations.request') && <Link className="b" to="/vacations">Solicitar vacaciones</Link>}
        {(all || own) && <Link className="b" to="/records">Ver registros</Link>}
      </div></div>
  </>;
}

const VST = { pendiente: 'orange', aprobada: 'green', rechazada: 'red', cancelada: 'gray' };
export function Vacations({ me, has }) {
  const E = { date_from: '', date_to: '', notes: '' };
  const [rows, setRows] = useState([]), [bal, setBal] = useState(null), [all, setAll] = useState([]), [f, setF] = useState(E), [err, setErr] = useState(''), [ok, setOk] = useState('');
  const staff = has('vacations.approve') || has('vacations.approve_hr') || has('vacations.adjust');
  const load = () => {
    api('/vacations').then(setRows).catch(e => setErr(e.message));
    if (has('vacations.request')) api('/vacations/balance/me').then(setBal).catch(() => {});
    if (staff) api('/vacations/balances').then(setAll).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const send = async e => {
    e.preventDefault();
    try { const r = await api('/vacations', { method: 'POST', body: f }); setF(E); setErr(''); setOk(`Solicitud ${r.folio} enviada.` + (r.warning ? ' ' + r.warning : '')); load(); }
    catch (x) { setErr(x.message); setOk(''); }
  };
  const decide = async (v, approve) => {
    let note = '';
    if (!approve) { note = prompt('Motivo del rechazo'); if (!note) return; }
    try { await api(`/vacations/${v.id}/decide`, { method: 'PUT', body: { approve, note } }); setErr(''); load(); } catch (x) { setErr(x.message); }
  };
  const cancel = async v => { try { await api(`/vacations/${v.id}/cancel`, { method: 'PUT' }); load(); } catch (x) { setErr(x.message); } };
  const adjust = async u => {
    const days = prompt(`Días a sumar (+) o restar (-) al saldo de ${u.name}`); if (!days) return;
    const reason = prompt('Motivo del ajuste (obligatorio)'); if (!reason) return;
    try { await api('/vacations/adjust', { method: 'POST', body: { user_id: u.id, days: +days, reason } }); setErr(''); load(); } catch (x) { setErr(x.message); }
  };
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const isHr = has('vacations.approve');
  return <>
    {bal && <div className="card"><h3>Mi saldo de vacaciones</h3>
      {bal.no_hire ? <p className="bad">RH debe registrar tu fecha de ingreso.</p> : <>
        <div className="stats">
          <div className="stat primary"><small>Disponibles</small><b>{bal.available}</b></div>
          <div className="stat"><small>Antigüedad</small><b>{bal.years} año(s)</b></div>
          <div className="stat"><small>Derecho acumulado</small><b>{bal.entitled}</b></div>
          <div className="stat"><small>Aprobadas / pendientes</small><b>{bal.approved} / {bal.pending}</b></div>
        </div>
        {bal.adjustments !== 0 && <p><small>Ajustes de RH: {bal.adjustments > 0 ? '+' : ''}{bal.adjustments} días.</small></p>}
        {bal.years === 0 && <p><small>La ley otorga vacaciones al cumplir un año de servicio (ingreso: {bal.hire_date}).</small></p>}
        {bal.periods.length > 0 && <div className="wrap"><table>
          <thead><tr><th>Año de servicio</th><th>Periodo</th><th>Días</th><th>Disfrutar antes de</th></tr></thead>
          <tbody>{bal.periods.map(p => <tr key={p.year}><td>{p.year}</td><td>{p.from} al {p.to}</td><td>{p.days}</td><td>{p.deadline}</td></tr>)}</tbody></table></div>}
        <small>Días laborables. Art. 76 LFT; deben concederse dentro de los 6 meses siguientes a cada aniversario (Art. 81).</small></>}
    </div>}
    {has('vacations.request') && <form className="card" onSubmit={send}>
      <h3>Solicitar vacaciones</h3>
      <div className="row">
        <label>Del <input type="date" required value={f.date_from} onChange={set('date_from')} /></label>
        <label>Al <input type="date" required value={f.date_to} onChange={set('date_to')} /></label>
        <input placeholder="Comentarios (opcional)" value={f.notes} onChange={set('notes')} style={{ minWidth: 240 }} />
        <button className="b">Enviar solicitud</button>
      </div>
      {isHr && <small>Como personal de RH, tu solicitud la autoriza quien tenga el permiso de autorizar vacaciones de RH.</small>}
      <p className="bad">{err}</p><p className="ok">{ok}</p>
    </form>}
    <div className="card wrap"><h3>Solicitudes</h3><table>
      <thead><tr><th>Folio</th><th>Empleado</th><th>Del</th><th>Al</th><th>Días lab.</th><th>Estatus</th><th>Detalle</th><th></th></tr></thead>
      <tbody>{rows.map(v => <tr key={v.id}>
        <td>{v.folio}</td><td>{v.employee}{v.is_hr && <small> (RH)</small>}</td><td>{v.date_from}</td><td>{v.date_to}</td><td>{v.days}</td>
        <td><span className={'pill ' + VST[v.status]}>{v.status}</span></td>
        <td>{[v.notes, v.decided_by && `${v.decided_by}`, v.decision_note].filter(Boolean).join(' · ')}</td>
        <td>{v.can_decide && <><button className="b" onClick={() => decide(v, true)}>Aprobar</button><button className="b r" onClick={() => decide(v, false)}>Rechazar</button></>}
          {v.mine && v.status === 'pendiente' && <button className="b r" onClick={() => cancel(v)}>Cancelar</button>}</td></tr>)}</tbody></table>
      {rows.length === 0 && <p>Sin solicitudes.</p>}</div>
    {staff && <div className="card wrap"><h3>Saldos del personal</h3><table>
      <thead><tr><th>Empleado</th><th>Ingreso</th><th>Antigüedad</th><th>Derecho</th><th>Ajustes</th><th>Aprobadas</th><th>Pendientes</th><th>Disponibles</th><th></th></tr></thead>
      <tbody>{all.map(u => <tr key={u.id}>
        <td>{u.name}</td><td>{u.hire_date || '—'}</td><td>{u.no_hire ? '—' : u.years + ' año(s)'}</td><td>{u.entitled}</td><td>{u.adjustments}</td><td>{u.approved}</td><td>{u.pending}</td>
        <td><b className={u.available < 0 ? 'red' : ''}>{u.no_hire ? '—' : u.available}</b></td>
        <td>{has('vacations.adjust') && u.id !== me.id && <button className="b" onClick={() => adjust(u)}>Ajustar</button>}</td></tr>)}</tbody></table>
      <small>Usa "Ajustar" para registrar días ya disfrutados antes de usar el sistema o días otorgados por política de la empresa.</small></div>}
  </>;
}
