import { useEffect, useRef, useState } from 'react';

const CODE_LINES = [
  'import { createFlow } from "flowgen";',
  '',
  'export const flow = createFlow({',
  '  input: "Build a small booking page.",',
  '  steps: ["design", "code", "security", "test", "debug"],',
  '  gates: {',
  '    security: ["auth", "secrets", "input"],',
  '    test: ["unit", "e2e"],',
  '  },',
  '});',
  '',
  'flow.on("design", (ctx) => {',
  '  ctx.layout(["hero", "slots", "form", "confirm"]);',
  '  ctx.tokens({ radius: 14, gap: 24 });',
  '});',
  '',
  'flow.on("code", (ctx) => {',
  '  ctx.write("app/page.tsx");',
  '  ctx.write("app/api/book/route.ts");',
  '  ctx.write("lib/slots.ts");',
  '});',
  '',
  'flow.on("security", (ctx) => {',
  '  ctx.requireAuth("POST /api/book");',
  '  ctx.scanSecrets();',
  '  ctx.validate("body");',
  '});',
  '',
  'flow.on("test", (ctx) => {',
  '  ctx.unit("lib/slots.test.ts");',
  '  ctx.e2e("booking.spec.ts");',
  '});',
  '',
  'flow.on("debug", (ctx) => {',
  '  ctx.trace("slot timezone drift");',
  '  ctx.patch("lib/slots.ts");',
  '  ctx.retest();',
  '});',
  '',
  'flow.run(); // moves forward only when the evidence does',
];

const SECURITY_LINES = [
  'import { defineChecks } from "flowgen/security";',
  '',
  'export const security = defineChecks({',
  '  auth: {',
  '    protect: ["POST /api/book", "GET /api/me"],',
  '    session: { httpOnly: true, secure: true },',
  '  },',
  '  secrets: {',
  '    scan: ["*.ts", "*.tsx", ".env*"],',
  '    deny: ["AKIA[0-9A-Z]{16}", "sk-[a-z0-9]{32}"],',
  '  },',
  '  input: {',
  '    schema: "bookingSchema",',
  '    rejectUnknown: true,',
  '  },',
  '});',
  '',
  '// a finding is fixed in place, then checked again',
];

const SCRIPT = [
  { type: 'cmd', text: '> Build a small booking page.' },
  { type: 'cmd', text: '/flowgen-design' },
  { type: 'out', text: 'layout — hero / slots / form / confirm' },
  { type: 'out', text: 'structure — ready' },
  { type: 'cmd', text: '/flowgen-code' },
  { type: 'code', text: '' },
  { type: 'out', text: 'wrote app/page.tsx' },
  { type: 'out', text: 'wrote app/api/book/route.ts' },
  { type: 'out', text: 'wrote lib/slots.ts' },
  { type: 'cmd', text: '/flowgen-security' },
  { type: 'seccode', text: '' },
  { type: 'out', text: 'scanning 14 files…' },
  { type: 'out', text: 'cookie flags — httpOnly missing', warn: true },
  { type: 'out', text: 'fixed in place — httpOnly + secure' },
  { type: 'out', text: 'auth — checked', accent: true },
  { type: 'out', text: 'secrets — none', accent: true },
  { type: 'out', text: 'input — validated', accent: true },
  { type: 'out', text: 'runtime — attacked in Docker' },
  { type: 'out', text: '40 attack primitives — 0 critical / 0 high', accent: true },
  { type: 'cmd', text: '/flowgen-test' },
  { type: 'out', text: 'unit — 24 passed' },
  { type: 'out', text: 'e2e — 6 passed' },
  { type: 'cmd', text: '/flowgen-debug' },
  { type: 'out', text: '1 error — slot timezone drift' },
  { type: 'out', text: 'fixed — re-test passed' },
  { type: 'out', text: '— moves forward only when the evidence does.' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TOKEN_RE = /(\/\/.*)|("(?:[^"\\]|\\.)*")|\b(import|from|export|const)\b|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)(?=\s*:)/g;

function tokenize(line) {
  const out = [];
  let last = 0;
  let m;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) out.push({ t: line.slice(last, m.index) });
    const cls = m[1] ? 'tok-com' : m[2] ? 'tok-str' : m[3] ? 'tok-kw' : m[4] ? 'tok-num' : m[5] ? 'tok-fn' : 'tok-prop';
    out.push({ t: m[0], cls });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ t: line.slice(last) });
  return out;
}

function renderTermText(line) {
  if (line.type !== 'cmd') return line.text;
  if (line.text.startsWith('>')) {
    return (
      <>
        <span className="prompt">&gt;</span>
        {line.text.slice(1)}
      </>
    );
  }
  if (line.text.startsWith('/')) return <span className="slash">{line.text}</span>;
  return line.text;
}

export default function FlowgenStage() {
  const [termLines, setTermLines] = useState([]);
  const [codeCount, setCodeCount] = useState(0);
  const [secCount, setSecCount] = useState(0);
  const [tab, setTab] = useState('app');
  const [active, setActive] = useState(false);
  const running = useRef(false);
  const rootRef = useRef(null);
  const codeRef = useRef(null);
  const termRef = useRef(null);

  // Keep the newest line in view: each pane scrolls itself as content grows.
  useEffect(() => {
    const el = codeRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [codeCount, secCount, tab]);
  useEffect(() => {
    const el = termRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [termLines]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(true); }),
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!active || running.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTermLines(SCRIPT.filter((s) => s.type !== 'code' && s.type !== 'seccode'));
      setCodeCount(CODE_LINES.length);
      setSecCount(SECURITY_LINES.length);
      return;
    }
    let cancelled = false;
    running.current = true;
    (async () => {
      while (!cancelled) {
        setTermLines([]);
        setCodeCount(0);
        setSecCount(0);
        setTab('app');
        await sleep(500);
        for (const step of SCRIPT) {
          if (cancelled) return;
          if (step.type === 'code') {
            for (let i = 1; i <= CODE_LINES.length; i++) {
              if (cancelled) return;
              setCodeCount(i);
              await sleep(110);
            }
            continue;
          }
          if (step.type === 'seccode') {
            setTab('sec');
            await sleep(350);
            for (let i = 1; i <= SECURITY_LINES.length; i++) {
              if (cancelled) return;
              setSecCount(i);
              await sleep(110);
            }
            continue;
          }
          if (step.type === 'cmd') {
            let cur = '';
            setTermLines((prev) => [...prev, { ...step, text: '' }]);
            for (const ch of step.text) {
              if (cancelled) return;
              cur += ch;
              const snapshot = cur;
              setTermLines((prev) => {
                const next = [...prev];
                next[next.length - 1] = { ...step, text: snapshot };
                return next;
              });
              await sleep(step.text.startsWith('>') ? 55 : 38);
            }
            await sleep(step.text === '/flowgen-security' ? 650 : 320);
          } else {
            setTermLines((prev) => [...prev, step]);
            await sleep(step.warn ? 750 : step.accent ? 300 : 240);
          }
        }
        await sleep(5200);
      }
    })();
    return () => { cancelled = true; running.current = false; };
  }, [active]);

  const shownLines = tab === 'app' ? CODE_LINES.slice(0, codeCount) : SECURITY_LINES.slice(0, secCount);
  const shownCount = tab === 'app' ? codeCount : secCount;
  return (
    <div className="editor" ref={rootRef} aria-label="Flowgen editor and terminal demonstration">
      <div className="editor-bar">
        <span className="editor-tabs">
          <span className={tab === 'app' ? 'editor-tab' : 'editor-tab dim'}>app.ts</span>
          <span className={tab === 'sec' ? 'editor-tab' : 'editor-tab dim'}>security.ts</span>
        </span>
        <span className="editor-meta">UTF-8 · TS · Ln {Math.max(shownCount, 1)} : Col 18</span>
      </div>
      <pre className="editor-code" ref={codeRef} aria-hidden="true">
        {shownLines.map((line, li) => (
          <div key={li} className="code-line">
            {tokenize(line).map((tok, ti) =>
              tok.cls ? (
                <span key={ti} className={tok.cls}>{tok.t}</span>
              ) : (
                <span key={ti}>{tok.t}</span>
              )
            )}
            {li === shownCount - 1 && <span className="caret" />}
          </div>
        ))}
        {shownCount === 0 && <span className="caret" />}
      </pre>
      <div className="terminal" ref={termRef}>
        {termLines.map((line, i) => (
          <div key={i} className={`term-line${line.accent ? ' accent' : ''}${line.warn ? ' warn' : ''}${line.type === 'cmd' ? ' cmd' : ''}`}>
            {renderTermText(line)}
          </div>
        ))}
        <span className="caret block" />
      </div>
    </div>
  );
}
