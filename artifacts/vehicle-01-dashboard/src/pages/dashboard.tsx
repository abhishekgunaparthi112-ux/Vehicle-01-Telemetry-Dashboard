import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity, AlertTriangle, BellRing, Check, ChevronDown, ChevronRight, Download, Gauge, GitBranch, HardDrive,
  Lightbulb, LocateFixed, Moon, Pause, Play, Printer, Radio, RefreshCw, Route,
  ShieldCheck, Sun, TrafficCone, TriangleAlert, Wifi, Zap,
} from 'lucide-react';
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  getGetTelemetrySnapshotQueryKey, useGetTelemetrySnapshot,
} from '@workspace/api-client-react';
import type { TelemetrySnapshot } from '@workspace/api-client-react';

const CYAN = '#52d8e5';
const AMBER = '#ffc857';
const GREEN = '#4dd7b0';
const RED = '#ff6262';
const VIOLET = '#9a9cff';

type ChartPoint = { t: string; speed: number; steering: number; front: number; left: number; right: number; rpm: number; light: number; packets: number };
type NearbyVehicle = {
  id: string;
  distance: number;
  bearing: string;
  speed: number;
  status: 'CLEAR' | 'CAUTION' | 'HAZARD';
  x: number;
  y: number;
};

const seed: TelemetrySnapshot = {
  vehicleId: 'V01', speed: 12.8, direction: 'FORWARD', steeringAngle: 4.6, lane: 'CENTER', node: 'N-14', roadForm: 'STRAIGHT',
  roadData: 'STRAIGHT ROAD AHEAD', status: 'MOVING', obstacle: false, buzzer: false,
  ultrasonic: { front: 184, left: 92, right: 116 }, ir: { value: 742, laneDetected: true },
  radio: { txPackets: 1842, rxPackets: 1817, packetLoss: 0.4, latency: 32, connected: true, signal: 86 },
  motors: {
    motorA: { rpm: 612, current: 1.8, pwm: 42, direction: 'FWD' },
    motorB: { rpm: 608, current: 1.7, pwm: 41, direction: 'FWD' },
    motorC: { rpm: 614, current: 1.9, pwm: 42, direction: 'FWD' },
    motorD: { rpm: 611, current: 1.8, pwm: 42, direction: 'FWD' },
  },
  hall: { rpm: 610, pulses: 8426, distance: 1248.4 }, ldr: { raw: 684, percentage: 67 },
  system: { esp32: true, ultrasonic: true, ir: true, radioTx: true, radioRx: true, hall: true, ldr: true, buzzer: true, motorDriver: true },
};

const nearbySeed: NearbyVehicle[] = [
  { id: 'V-03', distance: 18, bearing: 'REAR-LEFT', speed: 9, status: 'CLEAR', x: 29, y: 44 },
  { id: 'V-07', distance: 42, bearing: 'CROSSROAD', speed: 14, status: 'CAUTION', x: 73, y: 35 },
  { id: 'V-12', distance: 64, bearing: 'FRONT-RIGHT', speed: 11, status: 'CLEAR', x: 61, y: 20 },
];

const timeLabel = () => new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' });
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function syntheticTick(previous: TelemetrySnapshot): TelemetrySnapshot {
  const phase = Date.now() / 3200;
  const steering = clamp(previous.steeringAngle + (Math.sin(phase) * 1.2), -26, 26);
  const speed = clamp(previous.speed + Math.sin(phase / 1.7) * .55, 0, 24);
  const rpm = Math.round(speed * 47.5 + Math.sin(phase) * 5);
  return {
    ...previous, speed: Number(speed.toFixed(1)), steeringAngle: Number(steering.toFixed(1)),
    direction: speed < .4 ? 'STOPPED' : 'FORWARD',
    status: speed < .4 ? 'STOPPED' : 'MOVING',
    roadData: Math.abs(steering) > 8 ? (steering > 0 ? 'RIGHT CURVE AHEAD' : 'LEFT CURVE AHEAD') : 'STRAIGHT ROAD AHEAD',
    roadForm: Math.abs(steering) > 8 ? (steering > 0 ? 'RIGHT BEND' : 'LEFT BEND') : 'STRAIGHT',
    lane: Math.abs(steering) > 15 ? 'EDGE ALERT' : 'CENTER',
    node: `N-${String(14 + Math.round((Date.now() / 10000) % 4)).padStart(2, '0')}`,
    ultrasonic: {
      front: Math.round(184 + Math.sin(phase * 1.3) * 18),
      left: Math.round(92 + Math.cos(phase) * 9), right: Math.round(116 + Math.sin(phase * .8) * 11),
    },
    ir: { value: Math.round(742 + Math.sin(phase * .7) * 35), laneDetected: Math.abs(steering) < 20 },
    radio: { ...previous.radio, txPackets: previous.radio.txPackets + 2, rxPackets: previous.radio.rxPackets + 2, latency: Math.round(28 + Math.abs(Math.sin(phase)) * 11) },
    motors: Object.fromEntries(Object.entries(previous.motors).map(([key, motor], i) => [key, { ...motor, rpm: rpm + i * 2, current: Number((1.4 + speed / 22 + i * .04).toFixed(1)), pwm: Math.round(30 + speed * 1.1) }])) as TelemetrySnapshot['motors'],
    hall: { ...previous.hall, rpm, pulses: previous.hall.pulses + 18, distance: Number((previous.hall.distance + speed * .00035).toFixed(1)) },
    ldr: { raw: Math.round(684 + Math.sin(phase / 2) * 42), percentage: Math.round(67 + Math.sin(phase / 2) * 6) },
  };
}

function syntheticNearbyTick(previous: NearbyVehicle[]): NearbyVehicle[] {
  const phase = Date.now() / 3600;
  return previous.map((vehicle, index) => {
    const drift = Math.sin(phase + index * 1.7);
    const distance = clamp(vehicle.distance + drift * (index === 1 ? 1.2 : 0.7), 10, 96);
    return {
      ...vehicle,
      distance: Math.round(distance),
      speed: Math.max(0, Math.round(vehicle.speed + Math.cos(phase + index) * 0.5)),
      status: distance < 24 ? 'HAZARD' : distance < 50 ? 'CAUTION' : 'CLEAR',
      x: clamp(vehicle.x + drift * 0.5, 16, 84),
      y: clamp(vehicle.y + Math.cos(phase + index) * 0.35, 12, 48),
    };
  });
}

function IconButton({ label, onClick, children, active = false }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return <button data-testid={`button-${label.toLowerCase().replaceAll(' ', '-')}`} aria-label={label} onClick={onClick} className={`h-8 w-8 inline-flex items-center justify-center rounded border transition-colors ${active ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200' : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-100 hover:border-slate-500'}`}>{children}</button>;
}

function SectionHeader({ icon, eyebrow, title, action }: { icon: ReactNode; eyebrow: string; title: string; action?: ReactNode }) {
  return <div className="flex items-center justify-between gap-3 border-b border-slate-700/50 px-4 py-3">
    <div className="flex items-center gap-2.5"><span className="text-cyan-300">{icon}</span><div><p className="label-caps">{eyebrow}</p><h2 className="text-[13px] font-semibold tracking-wide text-slate-100">{title}</h2></div></div>{action}
  </div>;
}

function StatusPill({ label, tone = 'green' }: { label: string; tone?: 'green' | 'amber' | 'red' | 'slate' }) {
  const color = tone === 'green' ? GREEN : tone === 'amber' ? AMBER : tone === 'red' ? RED : '#8197a1';
  return <span className="inline-flex items-center gap-1.5 rounded border border-slate-700/60 bg-slate-950/30 px-2 py-1 text-[10px] font-medium uppercase tracking-wider" style={{ color }}><span className={`status-dot ${tone === 'green' ? 'live' : tone === 'amber' ? 'warn' : tone === 'red' ? 'critical' : 'off'}`} />{label}</span>;
}

function Metric({ label, value, unit, accent = CYAN, sub }: { label: string; value: string | number; unit?: string; accent?: string; sub?: string }) {
  return <div><p className="label-caps">{label}</p><div className="mt-1 flex items-baseline gap-1"><span className="telemetry-value text-[22px]" style={{ color: accent }}>{value}</span>{unit && <span className="font-mono text-[11px] text-slate-500">{unit}</span>}</div>{sub && <p className="mt-1 text-[10px] text-slate-500">{sub}</p>}</div>;
}

function MiniLine({ data, dataKey, color = CYAN, domain }: { data: ChartPoint[]; dataKey: keyof ChartPoint; color?: string; domain?: [number, number] }) {
  return <ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 4, right: 2, bottom: 0, left: -28 }}><YAxis hide domain={domain ?? ['auto', 'auto']} /><Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={1.7} dot={false} isAnimationActive={false} /><Tooltip contentStyle={{ background: '#111e2c', border: '1px solid #34515b', borderRadius: 3, fontFamily: 'DM Mono', fontSize: 10 }} labelStyle={{ color: '#8da3ac' }} itemStyle={{ color }} /><XAxis dataKey="t" hide /></LineChart></ResponsiveContainer>;
}

function ChartCard({ title, unit, data, dataKey, color = CYAN, domain, onExport }: { title: string; unit: string; data: ChartPoint[]; dataKey: keyof ChartPoint; color?: string; domain?: [number, number]; onExport: () => void }) {
  return <div className="instrument-card rounded-md p-3">
    <div className="mb-2 flex items-center justify-between"><div><p className="label-caps">{title}</p><p className="mt-0.5 font-mono text-[10px] text-slate-500">{unit} / last 60 sec</p></div><button data-testid={`button-export-${title.toLowerCase().replaceAll(' ', '-')}`} onClick={onExport} className="text-slate-500 transition-colors hover:text-cyan-300" aria-label={`Export ${title} chart CSV`}><Download size={13} /></button></div>
    <div className="h-[96px]"><MiniLine data={data} dataKey={dataKey} color={color} domain={domain} /></div>
  </div>;
}

function UltrasonicChart({ data, onExport }: { data: ChartPoint[]; onExport: () => void }) {
  return <div className="instrument-card rounded-md p-3">
    <div className="mb-2 flex items-center justify-between"><div><p className="label-caps">Ultrasonic channels</p><p className="mt-0.5 font-mono text-[10px] text-slate-500">cm / front · left · right</p></div><button data-testid="button-export-ultrasonic-channels" onClick={onExport} className="text-slate-500 transition-colors hover:text-cyan-300" aria-label="Export ultrasonic channels chart CSV"><Download size={13} /></button></div>
    <div className="h-[96px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 4, right: 2, bottom: 0, left: -28 }}><YAxis hide domain={[0, 240]} /><XAxis dataKey="t" hide /><Line type="monotone" dataKey="front" name="Front" stroke={GREEN} strokeWidth={1.7} dot={false} isAnimationActive={false} /><Line type="monotone" dataKey="left" name="Left" stroke={CYAN} strokeWidth={1.2} dot={false} isAnimationActive={false} /><Line type="monotone" dataKey="right" name="Right" stroke={AMBER} strokeWidth={1.2} dot={false} isAnimationActive={false} /><Tooltip contentStyle={{ background: '#111e2c', border: '1px solid #34515b', borderRadius: 3, fontFamily: 'DM Mono', fontSize: 10 }} labelStyle={{ color: '#8da3ac' }} /></LineChart></ResponsiveContainer></div>
    <div className="mt-2 flex gap-3 font-mono text-[9px] text-slate-500"><span style={{ color: GREEN }}>● F</span><span style={{ color: CYAN }}>● L</span><span style={{ color: AMBER }}>● R</span></div>
  </div>;
}

function RoadScene({ telemetry, nearbyVehicles, paused }: { telemetry: TelemetrySnapshot; nearbyVehicles: NearbyVehicle[]; paused: boolean }) {
  const offset = clamp(telemetry.steeringAngle * 1.2, -24, 24);
  const hazard = telemetry.ultrasonic.front < 80;
  return <div className="instrument-card relative min-h-[320px] overflow-hidden rounded-md">
    <SectionHeader icon={<Route size={16} />} eyebrow="ADAS perception / live model" title="Road scene" action={<span className="font-mono text-[10px] text-slate-500">FRAME 03821</span>} />
    <div className="technical-grid relative h-[268px] overflow-hidden bg-[#0b1823]">
      <div className="absolute inset-x-0 bottom-0 h-[74%] bg-[#121d27]" style={{ clipPath: 'polygon(25% 0, 75% 0, 100% 100%, 0 100%)' }} />
      <div className="absolute inset-x-0 bottom-0 h-[72%]" style={{ clipPath: 'polygon(47% 0, 53% 0, 57% 100%, 43% 100%)', background: 'repeating-linear-gradient(180deg, rgba(167,191,185,.55) 0 20px, transparent 20px 39px)' }} />
      <div className="absolute bottom-[9%] left-[17%] h-1 w-1 rounded-full bg-cyan-200 shadow-[0_0_18px_7px_rgba(82,216,229,.55)]" />
      <div className="absolute bottom-[12%] right-[14%] h-1 w-1 rounded-full bg-amber-300 shadow-[0_0_18px_7px_rgba(255,200,87,.45)]" />
       {nearbyVehicles.map((vehicle) => {
         const vehicleTone = vehicle.status === 'HAZARD' ? RED : vehicle.status === 'CAUTION' ? AMBER : CYAN;
         return <div key={vehicle.id} className="absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-all duration-700" style={{ left: `${vehicle.x}%`, top: `${vehicle.y}%` }}>
           <div className="relative flex h-7 w-12 items-center justify-center rounded border bg-[#122638]/95" style={{ borderColor: `${vehicleTone}99`, boxShadow: `0 0 16px ${vehicleTone}30` }}>
             <span className="h-2.5 w-5 rounded-sm border" style={{ background: `${vehicleTone}55`, borderColor: `${vehicleTone}cc` }} />
             <span className="absolute -top-5 whitespace-nowrap rounded border border-slate-500/40 bg-[#102335]/90 px-1.5 py-0.5 font-mono text-[8px]" style={{ color: vehicleTone }}>{vehicle.id} · {vehicle.distance}m</span>
           </div>
         </div>;
       })}
      <div className="absolute left-1/2 top-[46%] h-10 w-24 -translate-x-1/2" style={{ transform: `translateX(calc(-50% + ${offset}px))` }}>
        <div className="absolute inset-1 rounded-[3px] border border-cyan-200/70 bg-cyan-300/20 shadow-[0_0_25px_rgba(82,216,229,.2)]" />
        <div className="absolute left-1/2 top-0 h-2 w-8 -translate-x-1/2 rounded-b border border-cyan-200/60 bg-cyan-100/50" />
        <div className="absolute inset-x-3 bottom-0 h-1 border-x border-amber-200/60 bg-amber-300/45" />
      </div>
      <div className="absolute left-3 top-3 flex flex-col gap-1.5"><span className="rounded border border-cyan-400/30 bg-[#09111d]/80 px-2 py-1 font-mono text-[10px] text-cyan-200">LANE {telemetry.lane}</span><span className="rounded border border-slate-600/50 bg-[#09111d]/80 px-2 py-1 font-mono text-[10px] text-slate-300">CURVATURE {telemetry.roadForm}</span></div>
       <div className="absolute right-3 top-3 flex items-center gap-2 rounded border border-cyan-300/25 bg-[#102335]/90 px-2 py-1 font-mono text-[10px] text-cyan-200"><span>{nearbyVehicles.length} V2V TRACKS</span><span className="h-1 w-1 rounded-full bg-cyan-300" />{hazard ? <span className="text-red-300">OBJECT / BRAKE</span> : <span className="text-emerald-300">PATH CLEAR</span>}</div>
      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between"><div><p className="label-caps">Next navigation node</p><p className="font-mono text-[16px] text-amber-300">{telemetry.node} <span className="text-[10px] text-slate-500">/ 42 m</span></p></div><div className="text-right"><p className="label-caps">Instruction</p><p className="font-mono text-[12px] text-amber-300">{Math.abs(telemetry.steeringAngle) > 8 ? telemetry.steeringAngle > 0 ? 'HOLD RIGHT' : 'HOLD LEFT' : 'TRACK CENTER'}</p></div></div>
      {paused && <div className="absolute inset-0 flex items-center justify-center bg-[#09111d]/60"><span className="rounded border border-amber-300/40 bg-[#172333] px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-amber-300">Scene paused</span></div>}
    </div>
  </div>;
}

function radarState(value: number) {
  if (value < 30) return { label: 'DANGER', color: RED };
  if (value <= 100) return { label: 'CAUTION', color: AMBER };
  return { label: 'SAFE', color: GREEN };
}

function SurroundingVehicles({ vehicles }: { vehicles: NearbyVehicle[] }) {
  return <div className="instrument-card rounded-md">
    <SectionHeader icon={<Wifi size={16} />} eyebrow="Surroundings / V2V + perception" title="Detected vehicles" action={<StatusPill label={`${vehicles.length} tracked`} tone="green" />} />
    <div className="grid gap-2 p-3 sm:grid-cols-3">
      {vehicles.map((vehicle) => {
        const color = vehicle.status === 'HAZARD' ? RED : vehicle.status === 'CAUTION' ? AMBER : GREEN;
        return <div key={vehicle.id} className="rounded border border-slate-600/50 bg-[#13283a]/70 p-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[13px] text-slate-100">{vehicle.id}</span>
            <span className="flex items-center gap-1.5 font-mono text-[9px]" style={{ color }}><span className={`status-dot ${vehicle.status === 'HAZARD' ? 'critical' : vehicle.status === 'CAUTION' ? 'warn' : 'live'}`} />{vehicle.status}</span>
          </div>
          <p className="mt-3 font-mono text-[23px]" style={{ color }}>{vehicle.distance}<span className="ml-1 text-[10px] text-slate-400">m away</span></p>
          <div className="mt-2 flex items-center justify-between border-t border-slate-700/60 pt-2 text-[10px] text-slate-400"><span>{vehicle.bearing}</span><span className="font-mono text-slate-300">{vehicle.speed} km/h</span></div>
        </div>;
      })}
    </div>
  </div>;
}

function TelemetryPacket({ telemetry }: { telemetry: TelemetrySnapshot }) {
  return <div className="instrument-card rounded-md">
    <SectionHeader icon={<Radio size={16} />} eyebrow="FOG-NET / ESP32 live packet" title="Vehicle telemetry" action={<StatusPill label={telemetry.status} tone={telemetry.obstacle ? 'red' : 'green'} />} />
    <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 xl:grid-cols-10">
      <Metric label="Vehicle ID" value={telemetry.vehicleId} accent={CYAN} />
      <Metric label="Speed" value={telemetry.speed} unit="km/h" accent={CYAN} />
      <Metric label="Front distance" value={telemetry.ultrasonic.front} accent={telemetry.obstacle ? RED : GREEN} />
      <Metric label="Left distance" value={telemetry.ultrasonic.left} accent={CYAN} />
      <Metric label="Right distance" value={telemetry.ultrasonic.right} accent={CYAN} />
      <Metric label="Status" value={telemetry.status} accent={telemetry.status === 'MOVING' ? GREEN : AMBER} />
      <Metric label="Obstacle" value={telemetry.obstacle ? 'DETECTED' : 'CLEAR'} accent={telemetry.obstacle ? RED : GREEN} />
      <Metric label="Buzzer" value={telemetry.buzzer ? 'ON' : 'OFF'} accent={telemetry.buzzer ? AMBER : GREEN} />
      <Metric label="Node" value={telemetry.node} accent={AMBER} />
      <div className="col-span-2"><p className="label-caps">Road information</p><p className="mt-1 text-[13px] leading-snug text-slate-200">{telemetry.roadData}</p></div>
    </div>
  </div>;
}

function Radar({ telemetry }: { telemetry: TelemetrySnapshot }) {
  const range = (value: number) => `${clamp(100 - value / 2.4, 13, 89)}%`;
  return <div className="instrument-card rounded-md">
    <SectionHeader icon={<LocateFixed size={16} />} eyebrow="Range sensing / 3 channel" title="Ultrasonic radar" />
    <div className="grid grid-cols-3 gap-2 p-4">
      {([['front', telemetry.ultrasonic.front, 'FRONT'], ['left', telemetry.ultrasonic.left, 'LEFT'], ['right', telemetry.ultrasonic.right, 'RIGHT']] as const).map(([key, value, label]) => {
        const status = radarState(value);
        return <div key={key} className="text-center"><div className="radar-scope relative mx-auto mb-2 h-[104px] w-[104px] overflow-hidden rounded-full border border-slate-600/70 bg-[#09131f]"><div className="absolute inset-[12%] rounded-full border border-cyan-400/15" /><div className="absolute inset-[25%] rounded-full border border-cyan-400/15" /><div className="absolute inset-[38%] rounded-full border border-cyan-400/15" /><div className="radar-sweep absolute bottom-1/2 left-1/2 h-1/2 w-px origin-bottom bg-gradient-to-t from-transparent to-cyan-300/80" style={{ transform: `rotate(${key === 'left' ? -45 : key === 'right' ? 45 : 0}deg)` }} /><div className="absolute bottom-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full" style={{ background: status.color, boxShadow: `0 0 12px ${status.color}`, transform: `translateX(-50%) translateY(-${range(value)})` }} /></div><p className="label-caps">{label}</p><p className="mt-1 font-mono text-[17px]" style={{ color: status.color }}>{value}<span className="text-[10px] text-slate-500"> cm</span></p><p className="mt-1 text-[9px] font-medium tracking-[.16em]" style={{ color: status.color }}>{status.label}</p></div>;
      })}
    </div>
    <div className="mx-4 mb-4 flex items-center justify-between border-t border-slate-700/50 pt-3 text-[10px]"><span className="text-slate-500">Detection confidence</span><span className="font-mono text-emerald-300">96.8%</span><span className="text-slate-500">sampling 20 Hz</span></div>
  </div>;
}

function MotorCard({ name, motor, enabled, toggle }: { name: string; motor: TelemetrySnapshot['motors']['motorA']; enabled: boolean; toggle: () => void }) {
  return <div className="instrument-card rounded-md p-3"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded border border-cyan-400/25 bg-cyan-400/10 font-mono text-[10px] text-cyan-300">{name.replace('Motor ', '')}</span><span className="label-caps">{name}</span></div><button data-testid={`button-toggle-${name.toLowerCase().replace(' ', '-')}`} onClick={toggle} className="flex items-center gap-1 text-[9px] uppercase tracking-wider" style={{ color: enabled ? GREEN : '#8197a1' }}><span className={`status-dot ${enabled ? 'live' : 'off'}`} />{enabled ? 'online' : 'disabled'}</button></div><div className="flex items-end justify-between"><div><span className="telemetry-value text-[20px]">{enabled ? motor.rpm : 0}</span><span className="ml-1 font-mono text-[10px] text-slate-500">rpm</span></div><span className="font-mono text-[10px] text-slate-500">{motor.direction}</span></div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700/50 pt-2"><div><p className="label-caps">current</p><p className="font-mono text-[11px] text-slate-300">{enabled ? motor.current : 0} A</p></div><div><p className="label-caps">pwm</p><p className="font-mono text-[11px] text-slate-300">{enabled ? motor.pwm : 0}%</p></div></div></div>;
}

function downloadCsv(title: string, data: ChartPoint[]) {
  const columns = Object.keys(data[0] ?? {}).join(',');
  const rows = data.map((point) => Object.values(point).join(',')).join('\n');
  const blob = new Blob([`${columns}\n${rows}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${title.toLowerCase().replaceAll(' ', '-')}.csv`; link.click(); URL.revokeObjectURL(link.href);
}

export default function Dashboard() {
  const [mode, setMode] = useState<'DEMO' | 'LIVE'>('DEMO');
  const [telemetry, setTelemetry] = useState(seed);
  const [nearbyVehicles, setNearbyVehicles] = useState(nearbySeed);
  const [paused, setPaused] = useState(false);
  const [dark, setDark] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshMenu, setRefreshMenu] = useState(false);
  const [intervalMs, setIntervalMs] = useState(300000);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [enabled, setEnabled] = useState<Record<string, boolean>>({ motorA: true, motorB: true, motorC: true, motorD: true, ultrasonic: true, ir: true, radio: true });
  const [history, setHistory] = useState<{ time: string; text: string; tone: 'green' | 'amber' | 'red' }[]>([
    { time: '14:32:08', text: 'Node N-14 acknowledged / V2V', tone: 'green' }, { time: '14:31:55', text: 'Lane center confirmed', tone: 'green' }, { time: '14:31:24', text: 'Steering correction +4.6°', tone: 'amber' },
  ]);
  const [chartData, setChartData] = useState<ChartPoint[]>(() => Array.from({ length: 28 }, (_, i) => ({ t: `${i}`, speed: 10 + Math.sin(i / 3) * 2, steering: Math.sin(i / 4) * 8, front: 180 + Math.sin(i / 3) * 20, left: 90 + Math.cos(i / 4) * 8, right: 118 + Math.sin(i / 5) * 10, rpm: 590 + Math.sin(i / 3) * 32, light: 65 + Math.sin(i / 6) * 8, packets: 28 + Math.round(Math.sin(i) * 5) })));
  const dropdownRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const liveQuery = useGetTelemetrySnapshot({ query: { enabled: mode === 'LIVE', queryKey: getGetTelemetrySnapshotQueryKey(), refetchInterval: mode === 'LIVE' ? 2000 : false, staleTime: 0 } });

  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => { if (mode === 'LIVE' && liveQuery.data) setTelemetry(liveQuery.data); }, [mode, liveQuery.data]);
  useEffect(() => {
    if (paused || mode !== 'DEMO') return;
    const timer = window.setInterval(() => {
      setTelemetry((current) => syntheticTick(current));
      setNearbyVehicles((current) => syntheticNearbyTick(current));
    }, 1500);
    return () => window.clearInterval(timer);
  }, [mode, paused]);
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setChartData((current) => [...current.slice(-27), { t: timeLabel(), speed: telemetry.speed, steering: telemetry.steeringAngle, front: telemetry.ultrasonic.front, left: telemetry.ultrasonic.left, right: telemetry.ultrasonic.right, rpm: telemetry.hall.rpm, light: telemetry.ldr.percentage, packets: telemetry.radio.rxPackets % 50 }]), 1800);
    return () => window.clearInterval(timer);
  }, [paused, telemetry]);
  useEffect(() => { const close = (event: MouseEvent) => { if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setRefreshMenu(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);
  useEffect(() => { if (!autoRefresh || mode !== 'LIVE') return; const timer = window.setInterval(() => queryClient.invalidateQueries({ queryKey: getGetTelemetrySnapshotQueryKey() }), intervalMs); return () => window.clearInterval(timer); }, [autoRefresh, intervalMs, mode, queryClient]);

  const loading = mode === 'LIVE' && (liveQuery.isLoading || liveQuery.isFetching) && !liveQuery.data;
  const toggleExpanded = (key: string) => setExpanded((current) => ({ ...current, [key]: !current[key] }));
   const manualRefresh = () => { if (mode === 'LIVE') liveQuery.refetch(); else { setTelemetry((current) => syntheticTick(current)); setNearbyVehicles((current) => syntheticNearbyTick(current)); } };
  const chartExport = (title: string) => downloadCsv(title, chartData);
  const systemEntries = useMemo(() => Object.entries(telemetry.system ?? {}), [telemetry.system]);
  const onlineCount = systemEntries.filter(([, value]) => value).length;

  return <main className="dashboard-shell scanline text-slate-200">
    <header className="sticky top-0 z-20 border-b border-slate-700/60 bg-[#09111d]/95 backdrop-blur print-hidden">
      <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-4 px-4 py-3 lg:px-7">
        <div className="flex min-w-0 items-center gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-cyan-300/40 bg-cyan-300/10 text-cyan-200"><TrafficCone size={19} /></div><div className="min-w-0"><div className="flex items-center gap-2"><h1 className="truncate text-[15px] font-semibold tracking-[.12em] text-slate-100">VEHICLE 01</h1><span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">OPS CONSOLE</span></div><p className="truncate text-[10px] uppercase tracking-[.18em] text-slate-500">Autonomous smart-road prototype / engineering telemetry</p></div></div>
        <div className="flex items-center gap-2"><div className="flex rounded border border-slate-700 bg-slate-950/50 p-0.5"><button data-testid="button-mode-demo" onClick={() => setMode('DEMO')} className={`px-3 py-1.5 font-mono text-[10px] tracking-wider ${mode === 'DEMO' ? 'rounded bg-cyan-300/15 text-cyan-200' : 'text-slate-500'}`}>DEMO</button><button data-testid="button-mode-live" onClick={() => setMode('LIVE')} className={`px-3 py-1.5 font-mono text-[10px] tracking-wider ${mode === 'LIVE' ? 'rounded bg-emerald-300/15 text-emerald-200' : 'text-slate-500'}`}>LIVE</button></div><StatusPill label={mode === 'LIVE' ? (liveQuery.isError ? 'api error' : 'connected') : 'simulation'} tone={mode === 'LIVE' && liveQuery.isError ? 'red' : mode === 'LIVE' ? 'green' : 'amber'} /><div className="hidden items-center gap-1.5 md:flex"><IconButton label="Print dashboard" onClick={() => window.print()}><Printer size={15} /></IconButton><IconButton label="Toggle dark mode" onClick={() => setDark((value) => !value)} active={dark}>{dark ? <Sun size={15} /> : <Moon size={15} />}</IconButton><IconButton label={paused ? 'Resume telemetry' : 'Pause telemetry'} onClick={() => setPaused((value) => !value)} active={paused}>{paused ? <Play size={15} /> : <Pause size={15} />}</IconButton></div></div>
      </div>
    </header>
    <div className="mx-auto max-w-[1680px] px-4 pb-12 pt-4 lg:px-7">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><div className="flex items-center gap-2"><span className="status-dot live pulse-soft" /><span className="font-mono text-[10px] uppercase tracking-[.18em] text-emerald-300">{paused ? 'Telemetry stream paused' : 'Telemetry stream nominal'}</span></div><p className="mt-1 text-[11px] text-slate-500">Control surface / run 24-07B / session <span className="font-mono text-slate-400">8F3A-01C4</span></p></div><div className="flex items-center gap-2 print-hidden"><div className="relative" ref={dropdownRef}><div className="flex h-8 overflow-hidden rounded border border-slate-700 bg-slate-900/70"><button data-testid="button-refresh" onClick={manualRefresh} className="flex items-center gap-2 px-3 font-mono text-[10px] text-slate-300 hover:bg-slate-800"><RefreshCw size={13} className={liveQuery.isFetching ? 'animate-spin' : ''} />Refresh</button><button data-testid="button-refresh-menu" onClick={() => setRefreshMenu((value) => !value)} className="border-l border-slate-700 px-2 text-slate-400 hover:bg-slate-800"><ChevronDown size={13} /></button></div>{refreshMenu && <div className="absolute right-0 top-10 z-30 w-52 rounded border border-slate-600 bg-[#111e2c] p-2 shadow-2xl"><div className="flex items-center justify-between border-b border-slate-700/60 px-2 pb-2"><span className="text-[11px] text-slate-300">Auto-refresh</span><button data-testid="button-auto-refresh" onClick={() => setAutoRefresh((value) => !value)} className={`h-4 w-7 rounded-full p-0.5 ${autoRefresh ? 'bg-cyan-400' : 'bg-slate-700'}`}><span className={`block h-3 w-3 rounded-full bg-slate-950 transition-transform ${autoRefresh ? 'translate-x-3' : ''}`} /></button></div><p className="px-2 pb-1 pt-2 text-[9px] uppercase tracking-widest text-slate-500">Polling interval (minimum 5 min)</p>{[[300000, 'Every 5 minutes'], [900000, 'Every 15 minutes'], [3600000, 'Every hour']].map(([ms, label]) => <button key={ms} data-testid={`button-interval-${ms}`} onClick={() => { setIntervalMs(ms as number); setRefreshMenu(false); }} className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] text-slate-300 hover:bg-slate-800"><span>{label}</span>{intervalMs === ms && <Check size={13} className="text-cyan-300" />}</button>)}</div>}</div><span className="hidden font-mono text-[10px] text-slate-500 sm:inline">Last sync {timeLabel()}</span></div></div>
      {loading ? <div className="space-y-4">{[1, 2, 3].map((row) => <div key={row} className="h-40 animate-pulse rounded-md border border-slate-700/50 bg-slate-900/60" />)}</div> : <div className="space-y-4 rise-in">
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
           <div className="instrument-card col-span-2 rounded-md p-4"><p className="label-caps">Vehicle state / {telemetry.vehicleId}</p><div className="mt-2 flex items-center gap-2"><span className={`status-dot ${telemetry.obstacle ? 'critical' : 'live'} pulse-soft`} /><span className="text-[19px] font-medium tracking-wide text-emerald-200">{telemetry.status}</span></div><p className="mt-2 font-mono text-[10px] text-slate-500">BUZZER / {telemetry.buzzer ? 'ON' : 'OFF'} · CONTROL AUTHORITY / FULL</p></div>
          <div className="instrument-card rounded-md p-4"><Metric label="Speed" value={telemetry.speed.toFixed(1)} unit="km/h" accent={CYAN} /><div className="mt-2 h-1 overflow-hidden rounded bg-slate-800"><div className="h-full rounded bg-cyan-300 transition-all" style={{ width: `${telemetry.speed / 25 * 100}%` }} /></div></div>
          <div className="instrument-card rounded-md p-4"><Metric label="Steering" value={`${telemetry.steeringAngle > 0 ? '+' : ''}${telemetry.steeringAngle.toFixed(1)}`} unit="deg" accent={AMBER} sub={telemetry.roadForm} /></div>
          <div className="instrument-card rounded-md p-4"><Metric label="Front object" value={telemetry.ultrasonic.front} unit="cm" accent={telemetry.ultrasonic.front < 80 ? RED : GREEN} sub={telemetry.ultrasonic.front < 80 ? 'BRAKE ZONE' : 'clear path'} /></div>
          <div className="instrument-card rounded-md p-4"><Metric label="Lane / IR" value={enabled.ir ? (telemetry.ir.laneDetected ? 'TRACK' : 'LOST') : 'OFF'} accent={telemetry.ir.laneDetected ? GREEN : RED} sub={`${telemetry.ir.value} raw`} /></div>
          <div className="instrument-card rounded-md p-4"><Metric label="Next node" value={telemetry.node} accent={AMBER} sub="42 m ahead" /></div>
          <div className="instrument-card rounded-md p-4"><Metric label="System health" value={`${onlineCount}/${systemEntries.length}`} unit="online" accent={onlineCount === systemEntries.length ? GREEN : AMBER} sub="subsystems" /></div>
        </section>
         <TelemetryPacket telemetry={telemetry} />
         <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,.8fr)]"><RoadScene telemetry={telemetry} nearbyVehicles={nearbyVehicles} paused={paused} /><Radar telemetry={telemetry} /></section>
         <SurroundingVehicles vehicles={nearbyVehicles} />
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="instrument-card rounded-md"><SectionHeader icon={<GitBranch size={16} />} eyebrow="Guidance / vehicle pose" title="Steering & navigation" action={<button data-testid="button-expand-steering" onClick={() => toggleExpanded('steering')} className="text-slate-500 hover:text-cyan-300">{expanded.steering ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>} /><div className="p-4"><div className="flex items-center justify-between"><div className="relative h-28 w-28 rounded-full border border-slate-600/70 bg-slate-950/50"><div className="absolute inset-3 rounded-full border border-dashed border-slate-600" /><div className="absolute left-1/2 top-1/2 h-1 w-10 origin-left rounded bg-amber-300" style={{ transform: `rotate(${telemetry.steeringAngle - 90}deg)` }} /><div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_12px_rgba(255,200,87,.5)]" /></div><div className="space-y-3"><Metric label="Steering angle" value={telemetry.steeringAngle.toFixed(1)} unit="°" accent={AMBER} /><Metric label="Road form" value={telemetry.roadForm} accent={AMBER} /></div></div>{expanded.steering && <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-700/50 pt-3"><Metric label="Heading" value="084.2" unit="°" /><Metric label="Cross-track" value="0.08" unit="m" accent={GREEN} /></div>}</div></div>
          <div className="instrument-card rounded-md"><SectionHeader icon={<Radio size={16} />} eyebrow="433 MHz / mesh link" title="V2V communication" action={<StatusPill label={enabled.radio && telemetry.radio.connected ? 'online' : 'offline'} tone={enabled.radio && telemetry.radio.connected ? 'green' : 'slate'} />} /><div className="grid grid-cols-2 gap-4 p-4"><Metric label="RX packets" value={enabled.radio ? telemetry.radio.rxPackets.toLocaleString() : '—'} accent={GREEN} /><Metric label="TX packets" value={enabled.radio ? telemetry.radio.txPackets.toLocaleString() : '—'} accent={CYAN} /><Metric label="Packet loss" value={enabled.radio ? telemetry.radio.packetLoss.toFixed(1) : '—'} unit="%" accent={telemetry.radio.packetLoss > 2 ? AMBER : GREEN} /><Metric label="Latency" value={enabled.radio ? telemetry.radio.latency : '—'} unit="ms" accent={CYAN} /></div><div className="border-t border-slate-700/50 px-4 py-3"><p className="label-caps mb-2">Nearby vehicles</p><div className="space-y-2"><div className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-2 text-slate-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />V-03 / rear-left</span><span className="font-mono text-slate-500">18 m · 9 km/h</span></div><div className="flex items-center justify-between text-[11px]"><span className="flex items-center gap-2 text-slate-300"><span className="h-1.5 w-1.5 rounded-full bg-amber-300" />V-07 / crossroad</span><span className="font-mono text-amber-300">42 m · caution</span></div></div></div></div>
          <div className="instrument-card rounded-md"><SectionHeader icon={<BellRing size={16} />} eyebrow="Operator attention" title="Alert feed" action={<span className="font-mono text-[10px] text-amber-300">1 advisory</span>} /><div className="space-y-3 p-4"><div className="flex gap-3 border-l-2 border-amber-300 pl-3"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-300" /><div><p className="text-[12px] text-slate-200">V-07 approaching intersection</p><p className="mt-1 font-mono text-[10px] text-slate-500">V2V / 42 m / 14:31:24</p></div></div><div className="flex gap-3 border-l-2 border-emerald-300 pl-3"><Check size={15} className="mt-0.5 shrink-0 text-emerald-300" /><div><p className="text-[12px] text-slate-200">Lane tracking nominal</p><p className="mt-1 font-mono text-[10px] text-slate-500">IR array / confirmed / 14:31:55</p></div></div><button data-testid="button-view-event-history" onClick={() => toggleExpanded('history')} className="flex w-full items-center justify-between border-t border-slate-700/50 pt-3 text-left text-[10px] uppercase tracking-wider text-cyan-300 hover:text-cyan-100"><span>View event history</span>{expanded.history ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>{expanded.history && <div className="space-y-2">{history.map((event) => <div key={event.time} className="flex gap-2 text-[10px]"><span className="font-mono text-slate-600">{event.time}</span><span className={event.tone === 'amber' ? 'text-amber-300' : 'text-emerald-300'}>{event.text}</span></div>)}</div>}</div></div>
        </section>
        <section><div className="mb-2 flex items-center justify-between"><div className="flex items-center gap-2"><Activity size={15} className="text-cyan-300" /><div><p className="label-caps">Signal history</p><h2 className="text-[13px] font-semibold text-slate-100">Time-series telemetry</h2></div></div><span className="font-mono text-[10px] text-slate-500">rolling window / 60 seconds</span></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><ChartCard title="Vehicle speed" unit="km/h" data={chartData} dataKey="speed" onExport={() => chartExport('vehicle-speed')} /><ChartCard title="Steering angle" unit="degrees" data={chartData} dataKey="steering" color={AMBER} onExport={() => chartExport('steering-angle')} /><UltrasonicChart data={chartData} onExport={() => chartExport('ultrasonic-channels')} /><ChartCard title="Wheel RPM" unit="revolutions / minute" data={chartData} dataKey="rpm" color={VIOLET} onExport={() => chartExport('wheel-rpm')} /><ChartCard title="Light intensity" unit="ldr percentage" data={chartData} dataKey="light" color={AMBER} onExport={() => chartExport('light-intensity')} /><ChartCard title="Packet activity" unit="rx packets / interval" data={chartData} dataKey="packets" color={GREEN} onExport={() => chartExport('packet-activity')} /></div></section>
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.25fr_1fr]"><div className="instrument-card rounded-md"><SectionHeader icon={<Zap size={16} />} eyebrow="Drive system / 4 channel" title="Motor telemetry" action={<span className="font-mono text-[10px] text-slate-500">PWM CONTROL</span>} /><div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">{(['motorA', 'motorB', 'motorC', 'motorD'] as const).map((key, index) => <MotorCard key={key} name={`Motor ${String.fromCharCode(65 + index)}`} motor={telemetry.motors[key]} enabled={enabled[key]} toggle={() => setEnabled((current) => ({ ...current, [key]: !current[key] }))} />)}</div></div><div className="instrument-card rounded-md"><SectionHeader icon={<Gauge size={16} />} eyebrow="Wheel encoder / hall" title="Wheel telemetry" /><div className="grid grid-cols-3 gap-3 p-4"><Metric label="Wheel RPM" value={telemetry.hall.rpm} accent={CYAN} /><Metric label="Hall pulses" value={telemetry.hall.pulses.toLocaleString()} accent={VIOLET} /><Metric label="Distance" value={telemetry.hall.distance.toFixed(1)} unit="m" accent={GREEN} /></div><div className="border-t border-slate-700/50 p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><Lightbulb size={14} className="text-amber-300" /><span className="label-caps">Ambient environment / LDR</span></div><span className="font-mono text-[12px] text-amber-300">{telemetry.ldr.percentage}%</span></div><div className="mt-2 h-1.5 rounded bg-slate-800"><div className="h-full rounded bg-amber-300 transition-all" style={{ width: `${telemetry.ldr.percentage}%` }} /></div><p className="mt-2 font-mono text-[10px] text-slate-500">RAW {telemetry.ldr.raw} / {telemetry.ldr.percentage > 50 ? 'DAYLIGHT' : 'LOW LIGHT'}</p></div></div></section>
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.7fr]"><div className="instrument-card rounded-md"><SectionHeader icon={<ShieldCheck size={16} />} eyebrow="Diagnostics / online matrix" title="System health" action={<StatusPill label={onlineCount === systemEntries.length ? 'all nominal' : 'attention'} tone={onlineCount === systemEntries.length ? 'green' : 'amber'} />} /><div className="grid grid-cols-2 gap-x-5 gap-y-3 p-4 sm:grid-cols-3">{systemEntries.map(([key, value]) => <button key={key} data-testid={`button-toggle-sensor-${key}`} onClick={() => setTelemetry((current) => ({ ...current, system: { ...current.system, [key]: !current.system[key as keyof TelemetrySnapshot['system']] } }))} className="flex items-center justify-between border-b border-slate-800 pb-2 text-left"><span className="text-[11px] capitalize text-slate-400">{key.replace(/([A-Z])/g, ' $1')}</span><span className="flex items-center gap-1.5 font-mono text-[9px]" style={{ color: value ? GREEN : '#6b7780' }}><span className={`status-dot ${value ? 'live' : 'off'}`} />{value ? 'OK' : 'OFF'}</span></button>)}</div></div><div className="instrument-card rounded-md"><SectionHeader icon={<HardDrive size={16} />} eyebrow="Integration seam / transport ready" title="Telemetry interface" action={<span className="font-mono text-[10px] text-cyan-300">API CONTRACT</span>} /><div className="grid gap-4 p-4 sm:grid-cols-3"><div><p className="label-caps">Current transport</p><p className="mt-1 font-mono text-[13px] text-slate-200">{mode === 'LIVE' ? 'REST / snapshot' : 'local simulator'}</p><p className="mt-1 text-[10px] leading-relaxed text-slate-500">Ready for WebSocket, REST or MQTT adapter.</p></div><div><p className="label-caps">Schema</p><p className="mt-1 font-mono text-[13px] text-slate-200">TelemetrySnapshot</p><p className="mt-1 text-[10px] leading-relaxed text-slate-500">Normalized payload / vehicle 01.</p></div><div><p className="label-caps">Sampling</p><p className="mt-1 font-mono text-[13px] text-slate-200">20 Hz / buffered</p><p className="mt-1 text-[10px] leading-relaxed text-slate-500">Charts retain the latest 60 seconds.</p></div></div></div></section>
      </div>}
      {mode === 'LIVE' && liveQuery.isError && <div className="mt-4 flex items-center justify-between rounded border border-red-400/30 bg-red-950/20 px-4 py-3 text-[12px] text-red-200"><span className="flex items-center gap-2"><TriangleAlert size={15} />Live snapshot unavailable. Showing last known telemetry.</span><button data-testid="button-retry-live" onClick={manualRefresh} className="rounded border border-red-300/30 px-3 py-1.5 font-mono text-[10px] uppercase hover:bg-red-900/30">Retry</button></div>}
    </div>
    <footer className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 px-4 py-4 text-[10px] text-slate-600 lg:px-7"><span className="font-mono">V01 / UNIVERSITY ENGINEERING FLEET / BUILD 0.7.4</span><span className="flex items-center gap-2"><Wifi size={12} />Encrypted local telemetry channel <span className="text-emerald-400">secure</span></span></footer>
  </main>;
}
