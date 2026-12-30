import React, {useEffect, useMemo, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {open as openExternal} from "@tauri-apps/plugin-shell";

/* ------------------------------------------------------------------ */
/*  Data source: GET https://downloads2.wing.st/movie/{id}             */
/*  Expected response: { links: [...] } (a plain array also works)     */
/* ------------------------------------------------------------------ */
const API_BASE = "https://downloads2.wing.st/";

async function fetchLinksById(id, signal, type, season, episode) {
    var url = `${API_BASE}${type}/${encodeURIComponent(id)}/${season}/${episode}`;
    if (type == "movie") {
        url = `${API_BASE}${type}/${encodeURIComponent(id)}`;
    } else {
        url = `${API_BASE}${type}/${encodeURIComponent(id)}/${season}/${episode}`;
    }
    let res = await fetch(url, {signal});

    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
}

/* ------------------------------ helpers ----------------------------- */
const EXIT_MS = 320;

const TAGS = [
    [/dolby.?vision|\bDV\b/i, "Dolby Vision"],
    [/hdr10\+/i, "HDR10+"],
    [/\bHDR(?!10\+)/i, "HDR"],
    [/atmos/i, "Atmos"],
    [/remux/i, "Remux"],
    [/web-?dl/i, "WEB-DL"],
    [/blu-?ray/i, "Blu-ray"],
    [/\b(x265|hevc|h\.?265)\b/i, "HEVC"],
    [/\b(x264|avc|h\.?264)\b/i, "H.264"],
];
const tagsFor = (l) => {
    const s = `${l.name || ""} ${l.filename || ""}`;
    return TAGS.filter(([re]) => re.test(s)).map(([, label]) => label).slice(0, 4);
};
const qualityLabel = (q) => (q >= 2160 ? "4K (2160p)" : q > 0 ? `${q}p` : "Other");
const filterLabel = (q) => (q >= 2160 ? "4K" : q > 0 ? `${q}p` : "Other");
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : undefined);

/* Keeps the popup mounted while its exit animation plays. */
function usePresence(open) {
    const [mounted, setMounted] = useState(open);
    const [active, setActive] = useState(false);
    useEffect(() => {
        let timer, r1, r2;
        if (open) {
            setMounted(true);
            r1 = requestAnimationFrame(() => {
                r2 = requestAnimationFrame(() => setActive(true));
            });
        } else {
            setActive(false);
            timer = setTimeout(() => setMounted(false), EXIT_MS);
        }
        return () => {
            clearTimeout(timer);
            cancelAnimationFrame(r1);
            cancelAnimationFrame(r2);
        };
    }, [open]);
    return {mounted, active};
}

/* ------------------------------ icons ------------------------------- */
const DownloadIcon = () => (
    <svg className="dlp-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v11"/>
        <path d="m7 11 5 5 5-5"/>
        <path d="M5 20h14"/>
    </svg>
);
const CloseIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6 6 18"/>
    </svg>
);

/* ----------------------------- component ---------------------------- */
export function DownloadPopup({open, onClose, id, title = "Download", type, season, episode}) {
    const {mounted, active} = usePresence(open);
    const [status, setStatus] = useState("loading"); // loading | ready | error
    const [items, setItems] = useState([]);
    const [filter, setFilter] = useState("all");
    const [attempt, setAttempt] = useState(0);
    const dialogRef = useRef(null);

    /* load the list whenever the popup opens, the id changes, or on retry */
    useEffect(() => {
        if (!open || id == null || id === "") return;
        const controller = new AbortController();
        setStatus("loading");
        setFilter("all");
        setItems([]);
        fetchLinksById(id, controller.signal, type, season, episode)
            .then((data) => {
                const list = (Array.isArray(data) ? data : data?.links ?? []).filter((l) => l && l.url);
                setItems(list);
                setStatus("ready");
            })
            .catch((err) => {
                if (err.name !== "AbortError") setStatus("error");
            });
        return () => controller.abort();
    }, [open, id, type, season, episode, attempt]);

    /* escape to close */
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => e.key === "Escape" && onClose?.();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    /* scroll lock + focus handling */
    useEffect(() => {
        if (!mounted) return;
        const prevOverflow = document.body.style.overflow;
        const prevFocus = document.activeElement;
        document.body.style.overflow = "hidden";
        dialogRef.current?.focus({preventScroll: true});
        return () => {
            document.body.style.overflow = prevOverflow;
            prevFocus?.focus?.();
        };
    }, [mounted]);

    const qualities = useMemo(
        () => [...new Set(items.map((i) => i.quality))].sort((a, b) => b - a),
        [items]
    );

    const groups = useMemo(() => {
        let idx = 0;
        return qualities
            .filter((q) => filter === "all" || String(q) === filter)
            .map((q) => ({
                q,
                rows: items.filter((i) => i.quality === q).map((row) => ({row, i: idx++})),
            }));
    }, [items, qualities, filter]);

    const onKeyDown = (e) => {
        if (e.key !== "Tab") return;
        const f = dialogRef.current?.querySelectorAll("a[href], button:not([disabled])");
        if (!f || !f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        const cur = document.activeElement;
        if (e.shiftKey && (cur === first || cur === dialogRef.current)) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && cur === last) {
            e.preventDefault();
            first.focus();
        }
    };

    if (!mounted || typeof document === "undefined") return null;

    return createPortal(
        <div className={`dlp-root${active ? " is-open" : ""}`}>
            <style>{CSS}</style>
            <div className="dlp-backdrop" onClick={onClose}/>

            <div
                ref={dialogRef}
                className="dlp-panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby="dlp-title"
                tabIndex={-1}
                onKeyDown={onKeyDown}
            >
                <header className="dlp-head">
                    <div className="dlp-head-text">
                        <h2 id="dlp-title" className="dlp-title">{title}</h2>
                        <p className="dlp-sub">
                            {status === "loading" && "Finding available files…"}
                            {status === "ready" && `${items.length} ${items.length === 1 ? "file" : "files"} available`}
                            {status === "error" && "Couldn’t load the list"}
                            <br/>
                            it's Recommended to use Download Manager Instead of Browser Downloader
                        </p>
                    </div>
                    <button className="dlp-close" onClick={onClose} aria-label="Close">
                        <CloseIcon/>
                    </button>
                </header>

                {status === "ready" && qualities.length > 1 && (
                    <div className="dlp-filters" role="tablist" aria-label="Filter by quality">
                        {["all", ...qualities.map(String)].map((f) => (
                            <button
                                key={f}
                                role="tab"
                                aria-selected={filter === f}
                                className={`dlp-chip${filter === f ? " is-on" : ""}`}
                                onClick={() => setFilter(f)}
                            >
                                {f === "all" ? "All" : filterLabel(Number(f))}
                            </button>
                        ))}
                    </div>
                )}

                <div className="dlp-body">
                    {status === "loading" && (
                        <div className="dlp-fade" aria-busy="true" aria-label="Loading files">
                            <div className="dlp-sk dlp-sk-group"/>
                            {[0, 1, 2, 3, 4].map((n) => (
                                <div className="dlp-row dlp-row-sk" key={n}>
                                    <div className="dlp-main">
                                        <div className="dlp-sk"
                                             style={{width: `${46 + ((n * 13) % 24)}%`, height: 14}}/>
                                        <div className="dlp-sk"
                                             style={{width: `${30 + ((n * 7) % 20)}%`, height: 12, marginTop: 10}}/>
                                    </div>
                                    <div className="dlp-sk dlp-sk-btn"/>
                                </div>
                            ))}
                        </div>
                    )}

                    {status === "error" && (
                        <div className="dlp-state dlp-fade">
                            <p>Something went wrong while loading the files.</p>
                            <button className="dlp-btn" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
                        </div>
                    )}

                    {status === "ready" && items.length === 0 && (
                        <div className="dlp-state dlp-fade">
                            <p>No files are available for this title yet.</p>
                        </div>
                    )}

                    {status === "ready" && items.length > 0 && (
                        <div key={filter}>
                            {groups.map(({q, rows}) => (
                                <section key={q} className="dlp-group">
                                    <h3 className="dlp-group-title">{qualityLabel(q)}</h3>
                                    {rows.map(({row: l, i}) => (
                                        <div className="dlp-row" key={`${l.url}-${i}`} style={{"--i": Math.min(i, 12)}}>
                                            <div className="dlp-main" title={l.filename || l.name}>
                                                <div className="dlp-line">
                                                    {/*<span className="dlp-source">{l.source}</span>*/}
                                                    {l.size && <span className="dlp-size">{l.size}</span>}
                                                </div>
                                                <div className="dlp-tags">
                                                    {tagsFor(l).map((t) => (
                                                        <span className="dlp-tag" key={t}>{t}</span>
                                                    ))}
                                                </div>
                                            </div>
                                            <a
                                                className="dlp-btn"
                                                href={safeUrl(l.url)}
                                                download={l.filename || undefined}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => {
                                                    // Tauri ignores target="_blank", so hand the link to the system
                                                    e.preventDefault();
                                                    const url = safeUrl(l.url);
                                                    if (url) openExternal(url).catch((err) => console.error("Could not open link", err));
                                                }}
                                                aria-label={`Download ${l.source || ""} ${qualityLabel(q)} ${l.size || ""}`}
                                            >
                                                <DownloadIcon/>
                                                <span>Download</span>
                                            </a>
                                        </div>
                                    ))}
                                </section>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}

/* --------------------------- demo / default ------------------------- */

/* ------------------------------- styles ------------------------------ */
const DEMO_CSS = `
.dlp-demo{
  min-height:100vh; display:grid; place-items:center;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  background:
    radial-gradient(60vmax 60vmax at 15% 20%, #3b4cca 0%, transparent 55%),
    radial-gradient(50vmax 50vmax at 85% 80%, #7b3fa0 0%, transparent 55%),
    radial-gradient(40vmax 40vmax at 70% 10%, #1f7a8c 0%, transparent 60%),
    #0b0e1c;
}
.dlp-demo-btn{
  padding:14px 26px; border:0; border-radius:14px; cursor:pointer;
  font:600 15px/1 inherit; color:#0c1226; background:#9ab6ff;
  transition: transform .25s cubic-bezier(.22,1,.36,1), box-shadow .25s;
}
.dlp-demo-btn:hover{ transform:translateY(-2px); box-shadow:0 12px 30px -10px rgba(154,182,255,.7); }
.dlp-demo-btn:active{ transform:scale(.97); }
`;

const CSS = `
.dlp-root{
  --ease: cubic-bezier(.22,1,.36,1);
  --ease-in: cubic-bezier(.4,0,1,1);
  --ink:#eef1ff; --ink-dim:rgba(226,231,255,.64); --ink-faint:rgba(226,231,255,.42);
  --accent:#9ab6ff; --accent-ink:#0c1226;
  --line:rgba(255,255,255,.11);
  position:fixed; inset:0; z-index:9999;
  display:flex; align-items:center; justify-content:center; padding:24px;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color:var(--ink);
}
.dlp-root *, .dlp-root *::before, .dlp-root *::after{ box-sizing:border-box; }

/* backdrop: blur + dim animate in and out */
.dlp-backdrop{
  position:absolute; inset:0;
  background:rgba(6,8,18,0);
  -webkit-backdrop-filter:blur(0px) saturate(100%);
  backdrop-filter:blur(0px) saturate(100%);
  transition: background .4s var(--ease), -webkit-backdrop-filter .45s var(--ease), backdrop-filter .45s var(--ease);
}
.dlp-root.is-open .dlp-backdrop{
  background:rgba(6,8,18,.46);
  -webkit-backdrop-filter:blur(14px) saturate(130%);
  backdrop-filter:blur(14px) saturate(130%);
}

/* glass panel */
.dlp-panel{
  position:relative; width:min(580px,100%); max-height:min(720px, calc(100dvh - 130px));
  display:flex; flex-direction:column; overflow:hidden; outline:none;
  border-radius:22px; border:1px solid var(--line);
  background:rgba(20,24,46,.52);
  -webkit-backdrop-filter:blur(28px) saturate(170%);
  backdrop-filter:blur(28px) saturate(170%);
  box-shadow:0 40px 90px -24px rgba(0,0,0,.65), inset 0 1px 0 rgba(255,255,255,.09);
  opacity:0; transform:translate3d(0,22px,0) scale(.96);
  transition: opacity .25s var(--ease-in), transform .3s var(--ease-in);
  will-change:transform, opacity;
}
.dlp-root.is-open .dlp-panel{
  opacity:1; transform:none;
  transition: opacity .35s var(--ease), transform .55s var(--ease);
}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
  .dlp-panel{ background:rgba(20,24,46,.94); }
}

/* header */
.dlp-head{ display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:22px 22px 14px; }
.dlp-title{ margin:0; font-size:19px; font-weight:650; letter-spacing:-.01em; line-height:1.25; }
.dlp-sub{ margin:4px 0 0; font-size:13px; color:var(--ink-dim); min-height:18px; }
.dlp-close{
  flex:none; width:36px; height:36px; display:grid; place-items:center; cursor:pointer;
  border:1px solid var(--line); border-radius:12px; color:var(--ink-dim); background:rgba(255,255,255,.05);
  transition: background .25s var(--ease), color .25s, transform .35s var(--ease);
}
.dlp-close:hover{ background:rgba(255,255,255,.12); color:var(--ink); transform:rotate(90deg); }
.dlp-close:active{ transform:rotate(90deg) scale(.92); }

/* filters */
.dlp-filters{ display:flex; gap:8px; padding:0 22px 14px; animation:dlp-fade .4s var(--ease) both; }
.dlp-chip{
  padding:7px 14px; border-radius:999px; cursor:pointer; font:600 13px/1 inherit; color:var(--ink-dim);
  border:1px solid var(--line); background:rgba(255,255,255,.04);
  transition: background .25s var(--ease), color .25s, border-color .25s, transform .2s var(--ease);
}
.dlp-chip:hover{ color:var(--ink); background:rgba(255,255,255,.09); }
.dlp-chip:active{ transform:scale(.95); }
.dlp-chip.is-on{ color:var(--accent-ink); background:var(--accent); border-color:var(--accent); }

/* body */
.dlp-body{
  flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain;
  padding:2px 12px 16px; border-top:1px solid var(--line);
  scrollbar-width:thin; scrollbar-color:rgba(255,255,255,.22) transparent;
}
.dlp-body::-webkit-scrollbar{ width:8px; }
.dlp-body::-webkit-scrollbar-thumb{ background:rgba(255,255,255,.2); border-radius:8px; }
.dlp-group{ padding-top:14px; }
.dlp-group-title{ margin:0 10px 6px; font-size:13px; font-weight:600; color:var(--ink-faint); }

/* rows */
.dlp-row{
  display:flex; align-items:center; justify-content:space-between; gap:14px;
  padding:12px 10px; border-radius:14px; border:1px solid transparent;
  opacity:0; transform:translate3d(0,12px,0);
  animation:dlp-rise .55s var(--ease) forwards;
  animation-delay:calc(var(--i, 0) * 45ms + 60ms);
  transition: background .25s var(--ease), border-color .25s var(--ease);
}
.dlp-row:hover{ background:rgba(255,255,255,.06); border-color:var(--line); }
.dlp-row-sk{ opacity:1; transform:none; animation:none; }
.dlp-row-sk:hover{ background:transparent; border-color:transparent; }
.dlp-main{ min-width:0; flex:1 1 auto; }
.dlp-line{ display:flex; align-items:baseline; gap:10px; }
.dlp-source{ font-size:15px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.dlp-size{ font-size:13px; color:var(--ink-dim); white-space:nowrap; font-variant-numeric:tabular-nums; }
.dlp-tags{ display:flex; flex-wrap:wrap; gap:6px; margin-top:7px; min-height:20px; }
.dlp-tag{
  padding:3px 8px; border-radius:7px; font-size:12px; font-weight:500; color:var(--ink-dim);
  background:rgba(255,255,255,.07); border:1px solid rgba(255,255,255,.06);
}

/* download button */
.dlp-btn{
  flex:none; display:inline-flex; align-items:center; gap:8px; padding:10px 16px;
  border:0; border-radius:12px; cursor:pointer; text-decoration:none;
  font:600 14px/1 inherit; color:var(--accent-ink); background:var(--accent);
  transition: transform .3s var(--ease), box-shadow .3s var(--ease), filter .2s;
}
.dlp-btn:hover{ transform:translateY(-1px); box-shadow:0 10px 24px -10px rgba(154,182,255,.85); filter:brightness(1.06); }
.dlp-btn:active{ transform:scale(.96); }
.dlp-btn .dlp-ico{ transition: transform .35s var(--ease); }
.dlp-btn:hover .dlp-ico{ transform:translateY(2px); }
.dlp-btn:focus-visible, .dlp-chip:focus-visible, .dlp-close:focus-visible{ outline:2px solid #fff; outline-offset:2px; }

/* skeleton */
.dlp-sk{ position:relative; overflow:hidden; border-radius:8px; background:rgba(255,255,255,.08); }
.dlp-sk::after{
  content:""; position:absolute; inset:0; transform:translateX(-100%);
  background:linear-gradient(90deg, transparent, rgba(255,255,255,.16), transparent);
  animation:dlp-shimmer 1.5s ease-in-out infinite;
}
.dlp-sk-group{ width:84px; height:12px; margin:18px 10px 10px; }
.dlp-sk-btn{ flex:none; width:112px; height:38px; border-radius:12px; }

/* states */
.dlp-state{ display:grid; justify-items:center; gap:16px; padding:46px 20px; text-align:center; color:var(--ink-dim); font-size:14px; }
.dlp-state p{ margin:0; }
.dlp-fade{ animation:dlp-fade .4s var(--ease) both; }

@keyframes dlp-rise{ to{ opacity:1; transform:none; } }
@keyframes dlp-fade{ from{ opacity:0; } to{ opacity:1; } }
@keyframes dlp-shimmer{ to{ transform:translateX(100%); } }

/* phones: bottom sheet */
@media (max-width:560px){
  .dlp-root{ padding:0; align-items:flex-end; }
  .dlp-panel{ width:100%; max-height:88dvh; border-radius:24px 24px 0 0; transform:translate3d(0,48px,0); }
  .dlp-btn span{ display:none; }
  .dlp-btn{ padding:11px 13px; }
}

@media (prefers-reduced-motion:reduce){
  .dlp-root *, .dlp-root *::before, .dlp-root *::after{
    animation-duration:.01ms !important; animation-delay:0ms !important;
    animation-iteration-count:1 !important; transition-duration:.01ms !important;
  }
}
`;