import { useEffect, useRef, useState } from 'react';

// Atmos maps weather to color and moving planes (violet -> indigo -> amber).
const STOPS = [
  { t: -10, top: '#241f4e', bottom: '#0d0f1e' },
  { t: 0, top: '#1d2a5e', bottom: '#0b1020' },
  { t: 10, top: '#274b63', bottom: '#0c1420' },
  { t: 20, top: '#6e4034', bottom: '#170f14' },
  { t: 30, top: '#a3642a', bottom: '#180e08' },
];

function lerp(a, b, p) { return Math.round(a + (b - a) * p); }
function hexLerp(h1, h2, p) {
  const c = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return `rgb(${lerp(c(h1, 1), c(h2, 1), p)}, ${lerp(c(h1, 3), c(h2, 3), p)}, ${lerp(c(h1, 5), c(h2, 5), p)})`;
}
function palette(temp) {
  if (temp === null) return STOPS[1];
  const s = [...STOPS].sort((a, b) => a.t - b.t);
  if (temp <= s[0].t) return s[0];
  if (temp >= s[s.length - 1].t) return s[s.length - 1];
  for (let i = 0; i < s.length - 1; i++) {
    if (temp >= s[i].t && temp <= s[i + 1].t) {
      const p = (temp - s[i].t) / (s[i + 1].t - s[i].t);
      return { top: hexLerp(s[i].top, s[i + 1].top, p), bottom: hexLerp(s[i].bottom, s[i + 1].bottom, p) };
    }
  }
  return s[1];
}

const FIELDS = [
  { label: 'Temperature', unit: '°C', key: 'temp' },
  { label: 'Humidity', unit: '%', key: 'humidity' },
  { label: 'Wind', unit: ' m/s', key: 'wind' },
  { label: 'Cloud', unit: '', key: null },
  { label: 'Light', unit: '', key: null },
];

export default function AtmosStage() {
  const [wordIdx, setWordIdx] = useState(0);
  const [on, setOn] = useState(false);
  const [obs, setObs] = useState(null);
  const [shown, setShown] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => setOn(e.isIntersecting)),
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!on) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setWordIdx((i) => (i + 1) % FIELDS.length), 1600);
    return () => clearInterval(id);
  }, [on]);

  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    const load = async () => {
      try {
        const t = await (await fetch('https://www.jma.go.jp/bosai/amedas/data/latest_time.txt')).text();
        const d = new Date(t.trim());
        const pad = (n) => String(n).padStart(2, '0');
        const block = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(Math.floor(d.getHours() / 3) * 3)}`;
        const data = await (await fetch(`https://www.jma.go.jp/bosai/amedas/data/point/19432/${block}.json`)).json();
        const keys = Object.keys(data).sort();
        const latestKey = keys[keys.length - 1];
        const latest = data[latestKey];
        if (!cancelled && latest && latest.temp) {
          setObs({
            temp: latest.temp[0],
            humidity: latest.humidity ? latest.humidity[0] : null,
            wind: latest.wind ? latest.wind[0] : null,
            time: `${latestKey.slice(8, 10)}:${latestKey.slice(10, 12)}`,
            hour: Number(latestKey.slice(8, 10)) + Number(latestKey.slice(10, 12)) / 60,
          });
        }
      } catch (e) { /* keep the receiving state */ }
    };
    load();
    const refresh = setInterval(load, 10 * 60 * 1000);
    return () => { cancelled = true; clearInterval(refresh); };
  }, [on]);

  useEffect(() => {
    if (obs === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(obs.temp); return; }
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min((now - start) / 900, 1);
      setShown(Math.round(obs.temp * (1 - Math.pow(1 - p, 3)) * 10) / 10);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [obs]);

  const pal = palette(obs ? obs.temp : null);
  // Time-of-day light: midday bright, night dark and desaturated,
  // a warm wash near dawn and dusk. Driven by the observation time (JST).
  const hour = obs ? obs.hour : new Date().getHours();
  const day = Math.max(0, Math.sin((Math.PI * (hour - 6)) / 12)) * (hour > 6 && hour < 18 ? 1 : 0);
  const bright = 0.58 + 0.47 * day;
  const sat = 0.82 + 0.23 * day;
  const golden = Math.max(0, 1 - Math.min(Math.abs(hour - 6.7), Math.abs(hour - 17.3)) / 1.6) * 0.38;
  const field = FIELDS[wordIdx];
  const fieldValue = field.key && obs ? `${obs[field.key]}${field.unit}` : '—';
  const tempText = shown !== null ? `${shown.toFixed(1)}℃` : '—℃';
  const bigRef = useRef(null);

  // Fit the giant temperature to the screen width by measuring the real
  // glyph widths (the degC glyph falls back to a wide system glyph).
  useEffect(() => {
    const fit = () => {
      const el = bigRef.current;
      if (!el || !el.parentElement) return;
      el.style.fontSize = '';
      const w = el.scrollWidth;
      const avail = el.parentElement.clientWidth - 32;
      if (w > avail && w > 0) {
        const cur = parseFloat(window.getComputedStyle(el).fontSize);
        el.style.fontSize = `${Math.floor(cur * (avail / w))}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [tempText]);

  return (
    <div
      className="atmos-bg"
      ref={ref}
      style={{
        background: `linear-gradient(168deg, ${pal.top} 0%, ${pal.bottom} 78%)`,
        filter: `brightness(${bright.toFixed(2)}) saturate(${sat.toFixed(2)})`,
      }}
      aria-label="Live weather background from Kushiro, Hokkaido"
    >
      <div className="plane p1" />
      <div className="plane p2" />
      <div className="atmos-tod" style={{ opacity: golden.toFixed(2) }} />
      <div className="atmos-bigtemp" ref={bigRef}>{shown !== null ? shown.toFixed(1) : '—'}<span className="atmos-unit">℃</span></div>
      <div className="atmos-fieldline">
        <span className="atmos-word" key={wordIdx}>{field.label}</span>
        <span className="atmos-fieldvalue">{field.key ? fieldValue : 'translated into color and moving form'}</span>
      </div>
      <div className="atmos-obsline">
        Kushiro, Hokkaido, Japan · {obs ? `Observed ${obs.time} JST · JMA AMeDAS` : 'Receiving observation'}
      </div>
    </div>
  );
}
