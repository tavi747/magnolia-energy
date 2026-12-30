// Magnolia Energy sidebar panel: devices grouped by area, their energy meters,
// a page per meter with its total, cycle progress and graph, and a settings page.
// Layout and styling follow the Magnolia Thermostat panel.

const PANEL_CSS = `
:host{
  display:block; height:100vh; height:100dvh;
  --bg:var(--primary-background-color,#fafafa); --surface:var(--card-background-color,#fff);
  --text:var(--primary-text-color,#212121); --text2:var(--secondary-text-color,#727272);
  --line:var(--divider-color,#e0e0e0); --accent:var(--primary-color,#03a9f4);
  --me-on-accent:var(--text-primary-color,#fff);
  --me-danger:var(--error-color,#db4437); --me-warn:var(--warning-color,#ffa726);
  --me-warn-text:color-mix(in srgb,var(--me-warn) 55%,var(--text));
  --me-soft:color-mix(in srgb,var(--accent) 10%,transparent);
  --me-soft2:color-mix(in srgb,var(--accent) 18%,transparent);
  --me-field:color-mix(in srgb,var(--text) 5%,var(--surface));
  --mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  --sans:var(--paper-font-body1_-_font-family,Roboto),system-ui,-apple-system,"Segoe UI",Arial,sans-serif;
  --sl:env(safe-area-inset-left,0px); --sr:env(safe-area-inset-right,0px); --sb:env(safe-area-inset-bottom,0px);
}
[hidden]{display:none!important}
*{box-sizing:border-box}
#wrap{color-scheme:light;height:100%;background:var(--bg);color:var(--text);font:16px/1.45 var(--sans);-webkit-font-smoothing:antialiased;overflow:hidden;-webkit-text-size-adjust:100%}
#wrap[data-dark]{color-scheme:dark}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer;-webkit-tap-highlight-color:transparent}
:focus{outline:none}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
.i{width:20px;height:20px;flex:none;fill:currentColor}
.mono{font-family:var(--mono)}
.copy{display:inline-flex;align-items:center;gap:4px;vertical-align:middle;margin:-4px 0 -4px 2px;padding:4px;border:0;border-radius:6px;background:transparent;color:var(--text2);font:inherit;font-size:12px}
.copy:hover{background:var(--me-soft);color:var(--text)}
.copy .i{width:15px;height:15px}
.copy.done{color:var(--accent)}
.app{display:grid;grid-template-columns:minmax(280px,340px) minmax(0,1fr);height:100%}
#wrap[data-narrow] .app{grid-template-columns:minmax(0,1fr)}
#wrap[data-narrow][data-screen="home"] .detail,#wrap[data-narrow]:not([data-screen="home"]) .rail{display:none}
.rail{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line)}
#wrap[data-narrow] .rail{border-right:0}
.detail{display:flex;flex-direction:column;min-height:0;min-width:0}
/* Headers, the search box and the bottom bars never scroll; only .scroll does. */
.rail > *:not(.scroll),.detail > *:not(.scroll){flex:none}
.scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
/* buttons and fields */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--text);font-weight:600;font-size:15px;white-space:nowrap}
.btn:hover{background:var(--me-soft)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--me-on-accent)}
.btn.primary:hover{filter:brightness(1.08)}
.btn.danger{color:var(--me-danger);border-color:transparent;background:transparent}
.btn.danger.solid{background:var(--me-danger);color:#fff;border-color:var(--me-danger)}
.btn.ghost{border-color:transparent;background:transparent}
.btn[disabled]{opacity:.5;cursor:not-allowed;filter:none}
.btn .i,.btn > svg{width:18px;height:18px;flex:none}
.iconbtn{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:12px;border:0;background:transparent;color:var(--text)}
.iconbtn:hover{background:var(--me-soft)}
.fl{display:block;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text2);margin:0 0 6px}
.field{margin:0 0 18px}
.in{width:100%;min-height:48px;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--me-field);color:var(--text);font-size:16px}
.in:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-color:var(--accent)}
.in[aria-invalid="true"]{border-color:var(--me-danger)}
select.in{appearance:none;-webkit-appearance:none;padding-right:40px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a97a6' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;background-size:20px}
.hint{font-size:13px;color:var(--text2);margin:6px 0 0;overflow-wrap:anywhere}
.err{font-size:13px;color:var(--me-danger);font-weight:600;margin:6px 0 0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
@media (max-width:520px){.grid2{grid-template-columns:1fr}}
.eid{display:flex;align-items:center;gap:2px;min-height:48px;padding:1px 4px 1px 0;border:1px dashed var(--line);border-radius:12px;background:var(--me-field)}
.eid:hover{border-color:var(--accent)}
.eid:focus-within:has(input:focus){border-style:solid;border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.eid[aria-invalid="true"]{border-color:var(--me-danger)}
.eid.copied{border-style:solid;border-color:var(--accent)}
.eid .pre{flex:none;display:flex;align-items:center;padding:0 0 0 14px;color:var(--text2);font-family:var(--mono);font-size:15px;cursor:text}
.eid input{flex:1;min-width:0;border:0;background:transparent;min-height:44px;padding:8px 12px 8px 1px;font-family:var(--mono);font-size:15px}
.eid input:focus-visible{outline:none}
.eid .iconbtn{flex:none;display:inline-grid;place-items:center;width:44px;height:44px;border:0;border-radius:12px;background:transparent;color:var(--accent)}
.eid .iconbtn:hover{background:var(--me-soft)}
.eid .iconbtn:disabled{opacity:.4;cursor:default}
.eid .iconbtn svg{width:18px;height:18px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:12px;overflow:hidden;max-width:100%}
.seg button{min-height:44px;padding:0 18px;border:0;background:var(--surface);color:var(--text2);font-weight:600;font-size:14.5px}
.seg button+button{border-left:1px solid var(--line)}
.seg button:not([aria-pressed="true"]):hover{background:var(--me-soft);color:var(--text)}
.seg button[aria-pressed="true"]{background:var(--accent);color:var(--me-on-accent)}
.every{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
.cb{display:flex;gap:12px;align-items:flex-start;cursor:pointer}
.cb input{width:20px;height:20px;margin:2px 0 0;accent-color:var(--accent);flex:none}
.cb b{display:block;font-weight:600;font-size:15px}
/* rail */
.rhead{padding:14px calc(16px + var(--sr)) 8px calc(16px + var(--sl))}
.brand{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.brand .iconbtn{margin-left:-8px}
.mark{width:32px;height:32px;border-radius:10px;background:linear-gradient(160deg,#fbab3a,#ef6a17);color:#fff;box-shadow:inset 0 0 0 1.5px #a5380b;display:grid;place-items:center;flex:none}
.mark .i{width:18px;height:18px}
.brand h1{margin:0;font-size:20px;line-height:1.2;letter-spacing:-.02em;font-weight:700}
.brand small{display:block;margin-top:2px;color:var(--text2);font-size:12.5px;font-weight:500}
.search{position:relative}
.search .i{position:absolute;left:13px;top:14px;width:20px;height:20px;color:var(--text2);pointer-events:none}
.search input{padding-left:42px}
.sect{display:flex;align-items:center;gap:6px;width:calc(100% - 20px - var(--sl) - var(--sr));min-height:32px;margin:8px calc(10px + var(--sr)) 2px calc(10px + var(--sl));padding:0 8px 0 6px;border:0;border-radius:8px;background:transparent;text-align:left;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text2)}
.sect:hover{background:var(--me-soft)}
.sect span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fold .i{width:18px;height:18px;transform:rotate(90deg);transition:transform .15s}
.fold[aria-expanded="false"] .i{transform:none}
.devlist{list-style:none;margin:0 calc(10px + var(--sr)) 0 calc(10px + var(--sl));padding:0}
.devlist ul{list-style:none;margin:0;padding:0}
/* A faint tree: a dotted trunk from the room down to its devices, and a
   branch from each device down to its meters. Each item draws the line beside
   it and its tick; the last one stops at its tick. */
.devlist li{position:relative}
.devlist li::before,.devlist li::after{content:"";position:absolute;pointer-events:none;border:0 dotted color-mix(in srgb,var(--text) 28%,transparent)}
.devlist>li::before{left:15px;top:-2px;bottom:0;border-left-width:1px}
.devlist>li:last-child::before{bottom:auto;height:31px}
.devlist>li::after{left:16px;top:29px;width:6px;border-top-width:1px}
.mlist>li::before{left:34px;top:-2px;bottom:0;border-left-width:1px}
.mlist>li:last-child::before{bottom:auto;height:26px}
.mlist>li::after{left:35px;top:24px;width:13px;border-top-width:1px}
/* Each device's fold button sits on the tree, left of the device's own button
   (which opens the device), like the rooms' chevrons. */
.drow{display:flex;align-items:center}
.drow .dev{flex:1;min-width:0}
.drow .fold{flex:none;display:grid;place-items:center;width:28px;height:44px;margin:0 0 2px 20px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--text2)}
.drow .fold:hover{background:var(--me-soft);color:var(--text)}
.drow .fold:disabled{cursor:default;opacity:.35}
.drow .fold:disabled:hover{background:transparent;color:var(--text2)}
.dev{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:8px 12px 8px 14px;border:0;border-radius:14px;background:transparent;text-align:left;margin-bottom:2px;color:var(--text)}
.dev:hover{background:var(--me-soft)}
.dev[aria-current="true"]{background:var(--me-soft2)}
.dev[aria-current="true"]::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:3px;background:var(--accent)}
.devlist>li>.drow>.dev{padding-left:8px}
.dev.mtr{min-height:48px;margin-left:48px;width:calc(100% - 48px);padding-left:28px}
.dev .di{width:22px;height:22px;color:var(--text2)}
.dev .md{width:8px;height:8px;border-radius:50%;background:var(--accent);flex:none;margin-left:-20px;margin-right:2px}
.dtxt{flex:1;min-width:0;display:flex;flex-direction:column}
.dname{font-weight:600;font-size:15.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dev.mtr .dname{font-weight:500;font-size:15px}
.dsub{font-size:13px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.rfoot{padding:10px calc(16px + var(--sr)) calc(12px + var(--sb)) calc(16px + var(--sl));border-top:1px solid var(--line)}
.rfoot .btn{width:100%;min-height:48px}
.dfoot{padding:10px calc(14px + var(--sr)) calc(12px + var(--sb)) calc(14px + var(--sl));border-top:1px solid var(--line);background:var(--surface)}
.dfoot .actions{max-width:752px;margin:0 auto}
.dfoot .btn{min-height:48px}
.none{margin:24px 20px;text-align:center;color:var(--text2);font-size:14px;list-style:none}
/* detail */
.dhead{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:10px calc(14px + var(--sr)) 10px calc(10px + var(--sl));border-bottom:1px solid var(--line);background:var(--surface)}
.dtitle{flex:1;min-width:0;padding-left:4px}
.dtitle h2{margin:0;font-size:22px;line-height:1.2;font-weight:700;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dtitle p{margin:2px 0 0;font-size:13.5px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dact{display:flex;gap:8px;flex-wrap:wrap}
.dwrap{max-width:780px;margin:0 auto;padding:16px calc(14px + var(--sr)) calc(28px + var(--sb)) calc(14px + var(--sl))}
.card{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:16px;margin:0 0 14px}
.sechead{display:flex;align-items:center;gap:10px;margin:22px 2px 8px;min-height:44px}
.sechead:first-child{margin-top:0}
.sechead h3{margin:0;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text2);flex:1}
.rows{list-style:none;margin:0 0 14px;padding:0;background:var(--surface);border:1px solid var(--line);border-radius:18px;overflow:hidden}
.rows>li+li{border-top:1px solid var(--line)}
.row{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border:0;background:transparent;text-align:left;color:var(--text)}
button.row:hover{background:var(--me-soft)}
button.row[aria-pressed="true"]{background:var(--me-soft2)}
button.row[disabled]{opacity:.5;cursor:not-allowed;background:none}
.ico{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--me-soft2);color:var(--accent)}
.rtxt{flex:1;min-width:0;display:flex;flex-direction:column}
.rname{font-weight:600;font-size:15.5px;overflow-wrap:anywhere}
.rsub{font-size:13px;color:var(--text2);overflow-wrap:anywhere}
.rval{flex:none;text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
.rval small{display:block;font-weight:500;font-size:12.5px;color:var(--text2)}
.radio{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid var(--text2)}
[aria-pressed="true"] .radio{border:6px solid var(--accent)}
.chev{width:18px;height:18px;color:var(--text2)}
.info{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:12px;background:var(--me-field);font-size:14px;color:var(--text2);margin:0 0 14px}
.info .i{width:18px;height:18px;margin-top:1px}
.info b{color:var(--text)}
.info.warn{color:var(--me-warn-text)}
.banner{display:flex;gap:10px;align-items:center;margin:0 0 14px;padding:10px 8px 10px 14px;border-radius:14px;background:var(--surface);border:1px solid var(--me-danger);border-left-width:5px;font-size:14.5px}
.banner div{flex:1;min-width:0;overflow-wrap:anywhere}
.confirm{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;margin:0 0 14px;border-radius:14px;border:1px solid var(--me-danger);background:color-mix(in srgb,var(--me-danger) 6%,var(--surface))}
.confirm div{flex:1;min-width:200px;font-size:14.5px}
.renames{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:8px;flex-basis:100%}
.renames li{display:grid;gap:2px;padding:8px 10px;border-radius:10px;background:var(--surface);font-size:13.5px}
.renames .mono{overflow-wrap:anywhere}
.renames .old{color:var(--text2);text-decoration:line-through}
.empty{text-align:center;padding:48px 20px;color:var(--text2)}
.empty .ico{width:56px;height:56px;border-radius:18px;margin:0 auto 14px}
.empty .ico .i{width:28px;height:28px}
.empty h3{margin:0 0 6px;color:var(--text);font-size:18px}
.empty p{margin:0 auto 18px;max-width:420px;font-size:14.5px}
.picklist{max-height:min(440px,55vh);overflow-y:auto;-webkit-overflow-scrolling:touch}
.pickgroup{padding:10px 14px 4px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text2);background:var(--surface)}
.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px}
.actions .spacer{flex:1}
/* meter page */
.cap{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text2)}
.big{font-size:48px;line-height:1.05;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums;margin:6px 0 2px}
.big small{font-size:20px;font-weight:600;color:var(--text2);margin-left:4px;letter-spacing:0}
.since{font-size:14px;color:var(--text2);margin:0 0 16px}
.pbar{height:10px;border-radius:5px;background:var(--me-field);overflow:hidden;border:1px solid var(--line)}
.pbar i{display:block;height:100%;background:var(--accent);border-radius:5px 0 0 5px;min-width:2px}
.pbar.thin{height:6px;margin-top:8px}
.pline{display:flex;justify-content:space-between;gap:8px 16px;flex-wrap:wrap;margin-top:8px;font-size:14px;color:var(--text2);font-variant-numeric:tabular-nums}
.pline b{color:var(--text);font-weight:600}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:0 0 14px}
.tile{padding:12px 14px;border-radius:14px;background:var(--surface);border:1px solid var(--line)}
.tile .v{margin-top:6px;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}
.tile .v small{font-size:13px;font-weight:600;color:var(--text2);margin-left:3px}
.chead{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 10px}
.chead h3{flex:1;margin:0;font-size:15px;font-weight:700}
.chart{position:relative;min-height:200px}
.chart svg{display:block;width:100%;height:220px;overflow:visible}
.chart .bar{fill:var(--accent)}
.chart .bar.hl{fill:color-mix(in srgb,var(--accent) 72%,var(--text))}
/* Saturdays and Sundays: the accent, faded toward the page (lighter in light themes, darker in dark ones). */
.chart .bar.we{fill:color-mix(in srgb,var(--accent) 45%,var(--surface))}
.chart .bar.we.hl{fill:color-mix(in srgb,var(--accent) 60%,var(--text))}
.clegend{display:flex;gap:16px;justify-content:flex-end;margin:6px 0 0;font-size:12.5px;color:var(--text2)}
.clegend span{display:inline-flex;align-items:center;gap:6px}
.clegend i{width:10px;height:10px;border-radius:3px;background:var(--accent)}
.clegend i.we{background:color-mix(in srgb,var(--accent) 45%,var(--surface))}
.chart .rest{fill:var(--me-field)}
.chart .grid{stroke:var(--line);stroke-width:1}
.chart .base{stroke:color-mix(in srgb,var(--text) 35%,transparent);stroke-width:1}
.chart text{fill:var(--text2);font-size:11px;font-family:var(--sans);font-variant-numeric:tabular-nums}
.chart .hit{fill:transparent}
.chart .curve{fill:none;stroke:var(--accent);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
.chart .under{fill:color-mix(in srgb,var(--accent) 16%,transparent)}
.chart .dot{fill:var(--surface);stroke:var(--accent);stroke-width:2}
.chart .dot.hl{fill:var(--accent);stroke:color-mix(in srgb,var(--accent) 72%,var(--text))}
.chart.many .dot:not(.hl){display:none}
.seg.sm button{min-height:36px;padding:0 14px;font-size:13.5px}
.tip{position:absolute;pointer-events:none;z-index:3;padding:6px 10px;border-radius:8px;background:var(--surface);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.15);font-size:13px;white-space:nowrap;transform:translate(-50%,calc(-100% - 8px))}
.tip b{display:block;font-variant-numeric:tabular-nums}
.tip span{color:var(--text2)}
.ctable{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
.ctable th,.ctable td{padding:7px 4px;border-bottom:1px solid var(--line);text-align:left}
.ctable td+td,.ctable th+th{text-align:right}
.cnote{font-size:12.5px;color:var(--text2);margin:10px 0 0;overflow-wrap:anywhere}
.loading{padding:60px 20px;text-align:center;color:var(--text2)}
/* settings */
.brand .grow{flex:1;min-width:0}
.brand .iconbtn.cog{margin:0 -8px 0 0;color:var(--text2)}
.brand .iconbtn.cog[aria-current="true"]{background:var(--me-soft2);color:var(--accent)}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 4px}
.sw{position:relative;display:grid;place-items:center;width:40px;height:40px;padding:0;border-radius:50%;border:1px solid color-mix(in srgb,var(--text) 18%,transparent);background:var(--c);color:var(--on)}
.sw .i{width:20px;height:20px;visibility:hidden}
.sw[aria-pressed="true"]{box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--c)}
.sw[aria-pressed="true"] .i{visibility:visible}
.sw.theme{background:conic-gradient(from 45deg,var(--theme-accent) 0 50%,var(--surface) 0)}
.sw.custom{background:conic-gradient(#f44336,#ffeb3b,#4caf50,#03a9f4,#9c27b0,#f44336)}
.sw.custom input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0}
.sw.custom[data-on]{background:var(--c);box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--c)}
.sw.custom[data-on] .i{visibility:visible}
.setrow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
`;

const ICON = {
  flash: "M7 2v11h3v9l7-12h-4l4-8z",
  plus: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  menu: "M3 6h18v2H3V6m0 5h18v2H3v-2m0 5h18v2H3v-2z",
  search: "M9.5 3A6.5 6.5 0 0116 9.5c0 1.61-.59 3.09-1.56 4.23l.27.27h.79l5 5-1.5 1.5-5-5v-.79l-.27-.27A6.516 6.516 0 019.5 16 6.5 6.5 0 013 9.5 6.5 6.5 0 019.5 3m0 2C7 5 5 7 5 9.5S7 14 9.5 14 14 12 14 9.5 12 5 9.5 5z",
  plug: "M16 7V3h-2v4h-4V3H8v4h-.01C7 6.99 6 7.99 6 8.99v5.49L9.5 18v3h5v-3l3.5-3.51v-5.5c0-1-1-2-1.99-1.99z",
  gauge: "M12 16a3 3 0 01-3-3c0-1.12.61-2.1 1.5-2.61l9.71-5.62-5.53 9.58c-.5.98-1.51 1.65-2.68 1.65m0-13c1.81 0 3.5.5 4.97 1.32l-2.1 1.21C14 5.19 13 5 12 5a8 8 0 00-8 8c0 2.21.89 4.21 2.34 5.65h.01c.39.39.39 1.02 0 1.41-.39.39-1.03.39-1.42.01A9.969 9.969 0 012 13 10 10 0 0112 3m10 10c0 2.76-1.12 5.26-2.93 7.07-.39.38-1.02.38-1.41-.01a.996.996 0 010-1.41A7.95 7.95 0 0020 13c0-1-.19-2-.54-2.9L20.67 8C21.5 9.5 22 11.18 22 13z",
  pencil: "M20.71 7.04c.39-.39.39-1.04 0-1.41l-2.34-2.34c-.37-.39-1.02-.39-1.41 0l-1.84 1.83 3.75 3.75M3 17.25V21h3.75L17.81 9.93l-3.75-3.75L3 17.25z",
  chev: "M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z",
  info: "M11 9h2V7h-2m1 13c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8m0-18A10 10 0 002 12a10 10 0 0010 10 10 10 0 0010-10A10 10 0 0012 2m-1 15h2v-6h-2v6z",
  copy: "M19 21H8V7h11m0-2H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2m-3-4H4a2 2 0 00-2 2v14h2V3h12V1z",
  check: "M21 7L9 19l-5.5-5.5 1.41-1.41L9 16.17 19.59 5.59 21 7z",
  cog: "M12 15.5A3.5 3.5 0 018.5 12 3.5 3.5 0 0112 8.5a3.5 3.5 0 013.5 3.5 3.5 3.5 0 01-3.5 3.5m7.43-2.53c.04-.32.07-.64.07-.97 0-.33-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.31-.61-.22l-2.49 1c-.52-.39-1.06-.73-1.69-.98l-.37-2.65A.506.506 0 0014 2h-4c-.25 0-.46.18-.5.42l-.37 2.65c-.63.25-1.17.59-1.69.98l-2.49-1c-.22-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1 0 .33.03.65.07.97l-2.11 1.66c-.19.15-.25.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1.01c.52.4 1.06.74 1.69.99l.37 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.37-2.65c.63-.26 1.17-.59 1.69-.99l2.49 1.01c.22.08.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.66z",
  close: "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
};
// Line icons of the entity ID field's buttons, drawn like Magnolia Proxy's.
const LINE_ICON = {
  revert: '<path d="M4.5 12a8 8 0 1 1 2.6 5.9"/><path d="M1.5 9.5l3 3.2 3.2-3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const lineIcon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINE_ICON[name]}</svg>`;
const icon = (name, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
// An entity ID in monospace with a button that copies it.
const entityId = id => id ? `<span class="mono">${esc(id)}</span><button class="copy" data-act="copy" data-id="${esc(id)}" aria-label="Copy entity ID" title="Copy entity ID">${icon("copy")}</button>` : "";
const errMsg = e => (e && e.body && e.body.message) || (e && e.message) || "Something went wrong.";
const OBJECT_ID_RE = /^(?!_)(?!.*__)[a-z0-9_]+(?<!_)$/;
const PERIOD_LABEL = { daily:"Daily", monthly:"Monthly", custom:"Custom" };
const MAX_RESET_DAY = 28;
// A custom cycle is a number of days or of months.
const EVERY_MAX = { days:366, months:12 };
const everyKey = f => f.every_unit === "months" ? "every_months" : "every_days";
// The accent colors offered on the settings page, besides the theme's and a custom one.
const ACCENTS = [["#03a9f4", "Light blue"], ["#3f51b5", "Indigo"], ["#009688", "Teal"], ["#43a047", "Green"],
  ["#ffa000", "Amber"], ["#ef6c17", "Orange"], ["#e53935", "Red"], ["#d81b60", "Pink"], ["#8e24aa", "Purple"]];
// The text color that reads best on a color: white, or near-black on light colors.
function onColor(hex) {
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16)));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= 3 ? "#ffffff" : "#1a1a1a";
}
const NO_AREA = "\u0000none";
const DAY = 86400000, HOUR = 3600000;
const STATS_TTL = 5 * 60000;

// Home Assistant builds the panel again each time its sidebar entry is opened,
// but this script stays loaded. What was loaded last time is kept here, so the
// panel shows it at once and refreshes it in the background.
const CACHE = { data:null, stats:{} };
const MAX_LIST = 200;

const ordinal = n => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const rowStart = r => typeof r.start === "number" ? r.start : Date.parse(r.start);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The smallest "nice" number (1, 2, 2.5 or 5 times a power of ten) at or above v.
function niceCeil(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v - 1e-9) return m * p;
  return 10 * p;
}

// How a meter's graph is shown: a curve, bars or a table. Kept in the browser
// between visits; also kept here, for browsers that refuse local storage.
const CHART_VIEWS = [["curve", "Graph"], ["bars", "Bars"], ["table", "Table"]];
const CHART_VIEW_KEY = "magnolia_energy.chart_view";
let chartView = "bars";
try { chartView = localStorage.getItem(CHART_VIEW_KEY) || chartView; } catch (_) {}
if (!CHART_VIEWS.some(([v]) => v === chartView)) chartView = "bars";
const saveChartView = v => { chartView = v; try { localStorage.setItem(CHART_VIEW_KEY, v); } catch (_) {} };

// The rooms ("a:<area>") and devices ("d:<source>") folded in the sidebar,
// kept the same way.
const FOLDED_KEY = "magnolia_energy.folded";
let folded = new Set();
try { const v = JSON.parse(localStorage.getItem(FOLDED_KEY) || "[]"); if (Array.isArray(v)) folded = new Set(v.map(String)); } catch (_) {}
const toggleFolded = key => {
  if (!folded.delete(key)) folded.add(key);
  try { localStorage.setItem(FOLDED_KEY, JSON.stringify([...folded])); } catch (_) {}
};

// A smooth path through the points that never bends above or below its
// neighbours (monotone cubic, Fritsch–Carlson), so no day dips under zero.
function smoothPath(pts) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : "";
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let path = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = (x1 - x0) / 3;
    path += `C${x0 + dx},${y0 + m[i] * dx} ${x1 - dx},${y1 - m[i + 1] * dx} ${x1},${y1}`;
  }
  return path;
}

// Brings the children of `a` in line with those of `b`, changing only what differs, so a
// live update keeps the focus, a click under way and the scroll position. The chart is
// left alone: _drawChart redraws it when its numbers change.
function patch(a, b) {
  const was = [...a.childNodes], now = [...b.childNodes];
  now.forEach((n, i) => {
    const o = was[i];
    if (!o) a.appendChild(n);
    else if (o.nodeName !== n.nodeName || o.id !== n.id) a.replaceChild(n, o);
    else if (n.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
    else if (n.id !== "chart") {
      for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
      for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
      patch(o, n);
    }
  });
  was.slice(now.length).forEach(n => n.remove());
}
const patchHtml = (el, html) => { const t = document.createElement("template"); t.innerHTML = html; patch(el, t.content); };

class MagnoliaEnergyPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" });
    this.S = {
      data:CACHE.data, loading:!CACHE.data, loadErr:null, error:null, q:"",
      view:{ screen:"home" }, add:null, form:null, confirm:null, picker:null,
      stats:CACHE.stats, table:false,
    };
    this.S.chart = chartView;
    this._narrow = false;
    this._started = false;
    this._liveQueued = false;
    this._prevStates = null;
  }

  connectedCallback() {
    this._fit = () => this._fitHeight();
    this._onPageScroll = () => {
      this._fitHeight();
      // Once the panel fits, the page has nothing left to scroll: put back any offset it already took.
      if (scrollY > 0 && document.documentElement.scrollHeight <= innerHeight + 1) scrollTo(0, 0);
    };
    // Focus moves before the keyboard finishes opening or closing: refit now and once it settles.
    this._onFocus = () => { requestAnimationFrame(this._fit); setTimeout(this._fit, 350); };
    addEventListener("resize", this._fit); addEventListener("orientationchange", this._fit);
    addEventListener("scroll", this._onPageScroll, { passive:true });
    if (window.visualViewport) { visualViewport.addEventListener("resize", this._fit); visualViewport.addEventListener("scroll", this._fit); }
    this.shadowRoot.addEventListener("focusin", this._onFocus); this.shadowRoot.addEventListener("focusout", this._onFocus);
    this._fitHeight(); requestAnimationFrame(this._fit);
  }

  disconnectedCallback() {
    removeEventListener("resize", this._fit); removeEventListener("orientationchange", this._fit);
    removeEventListener("scroll", this._onPageScroll);
    if (window.visualViewport) { visualViewport.removeEventListener("resize", this._fit); visualViewport.removeEventListener("scroll", this._fit); }
    this.shadowRoot.removeEventListener("focusin", this._onFocus); this.shadowRoot.removeEventListener("focusout", this._onFocus);
  }

  // The header with the search box stays at the top and the Add device button (and a page's
  // Save bar) at the bottom; only the list or the page between them scrolls. For that the panel
  // must be exactly as tall as the space it is given. 100dvh is too tall when Home Assistant
  // puts the panel below a top inset (its phone apps): the bottom bar then ends below the
  // screen and the whole panel scrolls. Fill only the space from the panel's top to the bottom
  // of the visible viewport. (Same approach as the Magnolia Proxy panel.)
  // Measure the top as laid out, not as scrolled: when a list hits its end, iOS hands the swipe
  // on to the page, which scrolls the whole panel up; measuring the scrolled top would grow the
  // panel by that much and keep the page scrollable.
  _layoutTop() {
    let top = this.getBoundingClientRect().top + (scrollY || 0);
    for (let n = this.parentNode || this.host; n && n !== document; n = n.parentNode || n.host) {
      if (n.nodeType === 1 && n !== document.documentElement && n !== document.body) top += n.scrollTop || 0;
    }
    return Math.max(0, top);
  }

  // A text field is focused, so the on-screen keyboard is likely up.
  _editing() {
    const a = this.shadowRoot.activeElement;
    return !!a && (a.tagName === "TEXTAREA" || a.tagName === "SELECT" ||
      (a.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range|color|file)$/.test(a.type)));
  }

  _fitHeight() {
    const vv = window.visualViewport, editing = this._editing();
    // While typing, iOS shrinks the visible area and scrolls the page to keep the field in view:
    // reach from where the panel is now to the top of the keyboard, so the bottom bar sits on it.
    const h = editing && vv
      ? Math.round(vv.offsetTop + vv.height - this.getBoundingClientRect().top)
      : Math.round(innerHeight - this._layoutTop());
    if (h > 200) { const v = `${h}px`; if (this.style.height !== v) this.style.height = v; }
    if (editing) this._reveal(this.shadowRoot.activeElement);
  }

  // Scroll the field being typed in into view within its own list, never the page.
  _reveal(el) {
    const sc = el?.closest(".scroll"); if (!sc) return;
    const r = el.getBoundingClientRect(), c = sc.getBoundingClientRect(), m = 12;
    let d = 0;
    if (r.bottom > c.bottom - m) d = Math.min(r.bottom - c.bottom + m, r.top - c.top - m);
    else if (r.top < c.top + m) d = r.top - c.top - m;
    if (d) sc.scrollTop += d;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._started) { this._started = true; this._init(); return; }
    this._wrap.toggleAttribute("data-dark", !!hass?.themes?.darkMode);
    this._queueLive();
  }
  get hass() { return this._hass; }
  set narrow(v) { this._narrow = !!v; if (this._wrap) this._render(); }
  set panel(_p) {}
  set route(_r) {}

  // ----- setup -----

  _init() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${PANEL_CSS}</style><div id="wrap"><div class="app">
      <aside class="rail" id="rail"></aside><main class="detail" id="detail"></main></div></div>`;
    this._wrap = root.getElementById("wrap");
    this._wrap.toggleAttribute("data-dark", !!this._hass?.themes?.darkMode);
    root.addEventListener("click", e => this._onClick(e));
    root.addEventListener("input", e => this._onInput(e));
    root.addEventListener("change", e => this._onChange(e));
    root.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target.matches?.("#f-name,#f-oid,#f-days")) { e.preventDefault(); this._saveMeter(); }
    });
    let lastWidth = 0;
    this._resize = new ResizeObserver(entries => {
      const w = Math.round(entries[0]?.contentRect?.width || 0);
      if (w && w !== lastWidth) { lastWidth = w; this._drawChart(); }
    });
    this._render();
    this._load({ quiet:!!this.S.data });
  }

  // The accent color picked in the settings, over the theme's.
  _applyAccent() {
    const c = this._settings.accent_color;
    if (c) { this._wrap.style.setProperty("--accent", c); this._wrap.style.setProperty("--me-on-accent", onColor(c)); }
    else { this._wrap.style.removeProperty("--accent"); this._wrap.style.removeProperty("--me-on-accent"); }
  }

  _layout() {
    const narrow = this._narrow || (this.clientWidth > 0 && this.clientWidth < 720);
    this._wrap.toggleAttribute("data-narrow", !!narrow);
    this._wrap.dataset.screen = this.S.view.screen;
  }

  // quiet: a refresh behind what is already shown, redrawn only if something changed.
  async _load({ quiet = false } = {}) {
    try {
      const data = await this._api("GET", "magnolia_energy/state");
      if (quiet && JSON.stringify(data) === JSON.stringify(this.S.data)) return;
      this.S.data = CACHE.data = data;
      this.S.loadErr = null;
    } catch (e) {
      if (quiet) return;
      this.S.loadErr = errMsg(e);
    }
    this.S.loading = false;
    // A page whose device or meter is gone goes back to the list.
    const v = this.S.view;
    if (v.screen === "source" && !this._source(v.id)) this.S.view = { screen:"home" };
    if (v.screen === "meter" && !this._meter(v.id)) this.S.view = { screen:"home" };
    this._render();
  }

  _api(method, path, body) { return this._hass.callApi(method, path, body); }

  // Runs an API call; a refused field is shown at the field, anything else in a banner.
  async _run(fn) {
    this.S.error = null;
    try { return await fn(); }
    catch (e) {
      const field = e && e.body && e.body.field;
      if (this.S.form && field) this.S.form.errors = { [field]: errMsg(e) };
      else this.S.error = errMsg(e);
      this._renderDetail();
      return undefined;
    }
  }

  // ----- data helpers -----

  get _tz() { return this.S.data?.time_zone || this._hass?.config?.time_zone || undefined; }
  get _lang() { return this._hass?.locale?.language || this._hass?.language || "en"; }
  _sources() { return this.S.data?.sources || []; }
  get _settings() { return this.S.data?.settings || { accent_color:null, reading_day:null, weekend_bars:true }; }
  _source(id) { return this._sources().find(s => s.id === id); }
  _meter(id) {
    for (const s of this._sources()) { const m = s.meters.find(x => x.id === id); if (m) return { meter:m, source:s }; }
    return null;
  }
  _areaName(id) {
    if (!id) return "No area";
    return this.S.data?.areas.find(a => a.area_id === id)?.name || "No area";
  }
  _sortAreas(keys) {
    return keys.sort((a, b) => a === NO_AREA ? 1 : b === NO_AREA ? -1 : this._areaName(a).localeCompare(this._areaName(b)));
  }
  _energy(entityId) { return this.S.data?.energy_entities.find(e => e.entity_id === entityId); }
  _state(entityId) { return entityId ? this._hass?.states?.[entityId] : undefined; }
  _num(v, unit) {
    const n = Number(v);
    if (!Number.isFinite(n)) return "—";
    const a = Math.abs(n);
    const digits = a >= 1000 ? 0 : a >= 100 ? 1 : 2;
    const txt = new Intl.NumberFormat(this._lang, { minimumFractionDigits:digits, maximumFractionDigits:digits }).format(n);
    return unit ? `${txt} ${unit}` : txt;
  }
  _reading(entityId) {
    const st = this._state(entityId);
    if (!st) return "missing";
    if (st.state === "unavailable" || st.state === "unknown") return st.state;
    return this._num(st.state, st.attributes.unit_of_measurement);
  }
  // The calendar day a time falls on where Home Assistant is, as a number that goes up by
  // one a day, also when the clocks change and a day has 23 or 25 hours.
  _day(t) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", { timeZone:this._tz, year:"numeric", month:"numeric", day:"numeric" })
      .formatToParts(new Date(t)).map(x => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day) / DAY;
  }
  _date(d, opts) { return new Intl.DateTimeFormat(this._lang, { timeZone:this._tz, ...opts }).format(d); }
  // Whether times show in 12-hour form, from the time format in the user's Home Assistant
  // profile: 12, 24, as the language does, or as the system does. 24-hour when unknown.
  get _hour12() {
    const tf = this._hass?.locale?.time_format;
    if (tf === "12") return true;
    if (tf === "language" || tf === "system") {
      try {
        const opts = new Intl.DateTimeFormat(tf === "language" ? this._lang : undefined, { hour:"numeric" }).resolvedOptions();
        return opts.hourCycle ? opts.hourCycle === "h12" || opts.hourCycle === "h11" : !!opts.hour12;
      } catch { return false; }
    }
    return false;
  }
  // A clock time in the user's time format, such as 00:00 or 12:00 AM
  // (h23 so midnight never shows as 24:00).
  _clockOpts() { return this._hour12 ? { hour:"numeric", minute:"2-digit", hourCycle:"h12" } : { hour:"2-digit", minute:"2-digit", hourCycle:"h23" }; }
  _time(d) { return this._date(d, this._clockOpts()); }
  // Midnight, written as a clock time, for text about when meters reset.
  get _midnight() { return new Intl.DateTimeFormat(this._lang, { timeZone:"UTC", ...this._clockOpts() }).format(new Date(Date.UTC(2020, 0, 1))); }
  _periodText(m) {
    if (m.period === "daily") return `Daily, resets at ${this._midnight}`;
    if (m.period === "monthly") return `Monthly, resets on the ${ordinal(m.reset_day)}`;
    const from = new Intl.DateTimeFormat(this._lang, { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" })
      .format(new Date(`${m.start_date}T12:00:00Z`));
    return `Every ${m.every_months ? plural(m.every_months, "month") : plural(m.every_days, "day")}, counted from ${from}`;
  }
  _noState(m) { return m.disabled ? "Disabled" : "Starting…"; }
  _cycle(m) {
    const st = this._state(m.entity_id);
    const start = st && Date.parse(st.attributes.cycle_start);
    const end = st && Date.parse(st.attributes.next_reset);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    const now = Date.now();
    const frac = Math.min(1, Math.max(0, (now - start) / (end - start)));
    return { start, end, now, frac };
  }

  _go(view) {
    this.S.view = view;
    this.S.confirm = null; this.S.picker = null; this.S.error = null; this.S.resetIds = null;
    if (view.screen !== "add") this.S.add = null;
    // The meter form is kept while its reset day is set on the settings page.
    if (view.screen !== "form" && !(view.screen === "settings" && view.from === "form")) this.S.form = null;
    this._render();
  }

  // ----- live updates -----

  _queueLive() {
    if (this._liveQueued || !this.S.data) return;
    this._liveQueued = true;
    setTimeout(() => { this._liveQueued = false; this._live(); }, 500);
  }

  _watched() {
    const ids = [];
    for (const s of this._sources()) { ids.push(s.entity_id); for (const m of s.meters) ids.push(m.entity_id); }
    return ids;
  }

  _snapshot() {
    const states = this._hass?.states || {};
    this._prevStates = Object.fromEntries(this._watched().map(id => [id, states[id]]));
  }

  _live() {
    const states = this._hass?.states || {};
    const ids = this._watched();
    if (this._prevStates && !ids.some(id => this._prevStates[id] !== states[id])) return;
    // An entity is gone, perhaps renamed in Home Assistant: ask which ones there are now.
    if (this._prevStates && ids.some(id => this._prevStates[id] && !states[id])) this._load({ quiet:true });
    this._snapshot();
    this._renderRail(true);
    // Pages with fields are not redrawn while the user is typing in them.
    const scr = this.S.view.screen;
    const active = this.shadowRoot.activeElement;
    if ((scr === "source" || scr === "meter") && !(active && active.matches("input,select"))) this._renderDetail(true, true);
  }

  // ----- rendering -----

  _render() {
    // On a phone the sidebar is hidden while a page is open, and some browsers then forget
    // where its list was scrolled: note it while it shows, put it back when it returns.
    let list = this.shadowRoot.getElementById("railList");
    if (list?.clientHeight) this._railTop = list.scrollTop;
    this._layout();
    this._applyAccent();
    this._renderRail();
    list = this.shadowRoot.getElementById("railList");
    if (list.clientHeight && list.scrollTop !== this._railTop) list.scrollTop = this._railTop || 0;
    this._renderDetail();
    this._snapshot();
  }

  // Changes only what differs, so the list stays where it was scrolled.
  _renderRail(listOnly = false) {
    const rail = this.shadowRoot.getElementById("rail");
    if (!listOnly || !rail.querySelector("#railList")) {
      const n = this._sources().length, m = this._sources().reduce((a, s) => a + s.meters.length, 0);
      patchHtml(rail, `
        <div class="rhead">
          <div class="brand">
            ${this._wrap.hasAttribute("data-narrow") ? `<button class="iconbtn" data-act="menu" aria-label="Open the sidebar">${icon("menu")}</button>` : ""}
            <div class="mark">${icon("flash")}</div>
            <div class="grow"><h1>Magnolia Energy</h1><small>${plural(n, "device")} · ${plural(m, "meter")}</small></div>
            <button class="iconbtn cog" data-act="settings" aria-label="Settings" title="Settings" aria-current="${this.S.view.screen === "settings"}">${icon("cog")}</button>
          </div>
          <div class="search">${icon("search")}<input id="q" class="in" type="search" placeholder="Search devices and meters" aria-label="Search devices and meters" value="${esc(this.S.q)}" autocomplete="off"></div>
        </div>
        <nav class="scroll" id="railList" aria-label="Devices and meters">${this._railList()}</nav>
        <div class="rfoot"><button class="btn primary" data-act="add">${icon("plus")}Add device</button></div>`);
    } else patchHtml(rail.querySelector("#railList"), this._railList());
  }

  _railList() {
    if (this.S.loading) return `<p class="none">Loading…</p>`;
    if (this.S.loadErr) return `<p class="none">${esc(this.S.loadErr)}</p>`;
    const q = this.S.q.trim().toLowerCase();
    const v = this.S.view;
    const groups = new Map();
    for (const s of this._sources()) {
      const nameHit = !q || s.name.toLowerCase().includes(q);
      const meters = nameHit ? s.meters
        : s.meters.filter(m => m.name.toLowerCase().includes(q) || (m.entity_id || "").includes(q));
      if (!nameHit && !meters.length) continue;
      const key = s.area_id || NO_AREA;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ s, meters });
    }
    if (!groups.size) {
      return q ? `<p class="none">Nothing matches “${esc(this.S.q)}”.</p>`
        : `<p class="none">No devices yet. Add a device to give it energy meters.</p>`;
    }
    const meterOpen = v.screen === "meter" ? v.id : v.screen === "form" ? this.S.form?.meterId : null;
    // While searching, everything that matches shows, folded or not.
    const open = key => !!q || !folded.has(key);
    const fold = (key, label) => `data-act="fold" data-key="${esc(key)}" aria-expanded="${open(key)}"${label ? ` aria-label="${open(key) ? "Collapse" : "Expand"} ${esc(label)}"` : ""}`;
    return this._sortAreas([...groups.keys()]).map(key => {
      const area = key === NO_AREA ? "No area" : this._areaName(key);
      const fk = `a:${key === NO_AREA ? "" : key}`;
      return `
      <button class="sect fold" ${fold(fk)}>${icon("chev")}<span>${esc(area)}</span></button>
      ${open(fk) ? `<ul class="devlist">${groups.get(key).sort((a, b) => a.s.name.localeCompare(b.s.name)).map(({ s, meters }) => {
        const showMeters = meters.length && open(`d:${s.id}`);
        return `
        <li><div class="drow">${meters.length ? `<button class="fold" ${fold(`d:${s.id}`, s.name)}>${icon("chev")}</button>`
          : `<button class="fold" disabled aria-label="${esc(s.name)} has no meters to collapse" title="No meters yet">${icon("chev")}</button>`}<button class="dev" data-act="source" data-id="${esc(s.id)}" aria-current="${v.screen === "source" && v.id === s.id}">
          ${icon("plug", "i di")}
          <span class="dtxt"><span class="dname">${esc(s.name)}</span>
          <span class="dsub">${s.meters.length ? plural(s.meters.length, "meter") : "No meters yet"} · ${esc(this._reading(s.entity_id))}</span></span>
        </button></div>
        ${showMeters ? `<ul class="mlist">${meters.map(m => {
          const st = this._state(m.entity_id);
          return `<li><button class="dev mtr" data-act="meter" data-id="${esc(m.id)}" aria-current="${meterOpen === m.id}">
            <span class="md"></span>
            <span class="dtxt"><span class="dname">${esc(m.name)}</span>
            <span class="dsub">${st ? esc(this._num(st.state, st.attributes.unit_of_measurement)) : this._noState(m)} · ${PERIOD_LABEL[m.period]}</span></span>
          </button></li>`;
        }).join("")}</ul>` : ""}</li>`;
      }).join("")}
      </ul>` : ""}`;
    }).join("");
  }

  // live: the same page again, where it was scrolled. inPlace: only its readings changed.
  _renderDetail(live = false, inPlace = false) {
    const el = this.shadowRoot.getElementById("detail");
    const scrollTop = el.querySelector(".scroll")?.scrollTop || 0;
    const v = this.S.view;
    let html;
    if (this.S.loading) html = `<div class="loading">Loading…</div>`;
    else if (this.S.loadErr) html = this._page("Energy meters", "", "", `<div class="banner"><div>${esc(this.S.loadErr)}</div><button class="btn" data-act="reload">Try again</button></div>`, false);
    else if (v.screen === "source") html = this._sourcePage(this._source(v.id));
    else if (v.screen === "meter") html = this._meterPage(this._meter(v.id));
    else if (v.screen === "add" && this.S.add) html = this._addPage();
    else if (v.screen === "form" && this.S.form) html = this._formPage();
    else if (v.screen === "settings") html = this._settingsPage();
    else html = this._homePage();
    if (inPlace) patchHtml(el, html); else el.innerHTML = html;
    const scroll = el.querySelector(".scroll");
    if (live && scroll) scroll.scrollTop = scrollTop;
    if (v.screen === "meter") this._setupChart();
    if (!live) el.querySelector("[autofocus]")?.focus();
  }

  // foot: buttons in a bar pinned under the page, which stays put while the page scrolls.
  _page(title, sub, actions, body, back = true, foot = "") {
    const showBack = back && this._wrap.hasAttribute("data-narrow");
    return `
      <div class="dhead">
        ${showBack ? `<button class="iconbtn" data-act="back" aria-label="Back">${icon("back")}</button>` : ""}
        <div class="dtitle"><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ""}</div>
        ${actions ? `<div class="dact">${actions}</div>` : ""}
      </div>
      <div class="scroll"><div class="dwrap">
        ${this.S.error ? `<div class="banner" role="alert"><div>${esc(this.S.error)}</div><button class="iconbtn" data-act="dismiss" aria-label="Dismiss">${icon("close")}</button></div>` : ""}
        ${body}
      </div></div>
      ${foot ? `<div class="dfoot"><div class="actions">${foot}</div></div>` : ""}`;
  }

  _homePage() {
    const has = this._sources().length > 0;
    return this._page("Energy meters", "", "", `
      <div class="empty">
        <div class="ico">${icon("gauge")}</div>
        <h3>${has ? "Pick a device or a meter" : "Count energy per day, month or cycle"}</h3>
        <p>${has ? "Choose a device in the list to see its meters, or add another device."
          : "Pick a device or an energy sensor, then add meters to it: daily, monthly from the day your bill starts, or every few days or months."}</p>
        <button class="btn primary" data-act="add">${icon("plus")}Add device</button>
      </div>`, false);
  }

  // ----- device page -----

  _sourcePage(s) {
    if (!s) return this._homePage();
    const e = this._energy(s.entity_id);
    const st = this._state(s.entity_id);
    const conf = this.S.confirm === "source";
    const body = `
      ${conf ? `<div class="confirm" role="alert"><div>Remove <b>${esc(s.name)}</b>${s.meters.length ? ` and its ${plural(s.meters.length, "meter")}` : ""}? Their recorded history stays in Home Assistant.</div>
        <button class="btn" data-act="cancel-confirm">Cancel</button><button class="btn danger solid" data-act="remove-source">Remove</button></div>` : ""}
      ${s.device_missing ? `<div class="info warn">${icon("info")}<div>This device was removed from Home Assistant. Its meters keep counting the energy sensor.</div></div>` : ""}
      <div class="sechead"><h3>Energy sensor</h3></div>
      <ul class="rows"><li><div class="row">
        <div class="ico">${icon("flash")}</div>
        <div class="rtxt"><span class="rname">${esc(e?.name || st?.attributes?.friendly_name || s.entity_id)}</span><span class="rsub">${entityId(s.entity_id)}</span></div>
        <div class="rval">${esc(this._reading(s.entity_id))}</div>
        ${this.S.picker ? "" : `<button class="btn" data-act="change-sensor">Change</button>`}
      </div></li></ul>
      ${this.S.picker ? this._sensorPicker(s) : ""}
      <div class="sechead"><h3>Meters</h3></div>
      ${s.meters.length ? `<ul class="rows">${s.meters.map(m => this._meterRow(m)).join("")}</ul>` : `
        <div class="card empty" style="padding:28px 16px">
          <p style="margin-bottom:14px">No meters yet. Add one to count this device's energy per day, per month, or per cycle of your choice.</p>
          <button class="btn primary" data-act="add-meter">${icon("plus")}Add meter</button>
        </div>`}`;
    const sub = `${esc(this._areaName(s.area_id))} · ${entityId(s.entity_id)}`;
    const actions = `<button class="btn primary" data-act="add-meter">${icon("plus")}Add meter</button>
      <button class="btn danger" data-act="ask-remove-source">Remove</button>`;
    return this._page(s.name, sub, actions, body);
  }

  _meterRow(m) {
    const st = this._state(m.entity_id);
    const c = this._cycle(m);
    return `<li><button class="row" data-act="meter" data-id="${esc(m.id)}">
      <div class="ico">${icon("gauge")}</div>
      <div class="rtxt"><span class="rname">${esc(m.name)}</span>
        <span class="rsub"><span class="mono">${esc(m.entity_id || "")}</span> · ${esc(this._periodText(m))}</span>
        ${c ? `<span class="pbar thin" role="progressbar" aria-label="How far the cycle is" aria-valuenow="${Math.round(c.frac * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${(c.frac * 100).toFixed(1)}%"></i></span>` : ""}
      </div>
      <div class="rval">${st ? esc(this._num(st.state, st.attributes.unit_of_measurement)) : this._noState(m)}<small>this cycle</small></div>
      ${icon("chev", "chev")}
    </button></li>`;
  }

  _sensorPicker(s) {
    const own = new Set((this.S.data.devices.find(d => d.id === s.device_id)?.energy) || []);
    return `<div class="card">
      <div class="field" style="margin-bottom:10px"><label class="fl" for="pq">Pick the energy sensor to count</label>
        <input id="pq" class="in" type="search" placeholder="Search energy sensors" value="${esc(this.S.picker.q)}" autocomplete="off" autofocus></div>
      <div id="pickList">${this._entityList(this.S.picker.q, s.entity_id, "pick-sensor", own)}</div>
      <p class="hint">The meters keep their totals and count the new sensor from now on.</p>
      <div class="actions"><span class="spacer"></span><button class="btn" data-act="cancel-picker">Cancel</button></div>
    </div>`;
  }

  // A list of energy sensors to pick from: those in `first` (the device's own) on top.
  _entityList(q, selected, act, first = new Set(), disabled = new Set()) {
    q = (q || "").trim().toLowerCase();
    const all = (this.S.data?.energy_entities || []).filter(e => !q || e.name.toLowerCase().includes(q) || e.entity_id.includes(q));
    if (!all.length) return `<p class="none">${q ? "No energy sensor matches." : "Home Assistant has no energy sensors (kWh, Wh, …)."}</p>`;
    const mine = all.filter(e => first.has(e.entity_id)), rest = all.filter(e => !first.has(e.entity_id));
    const item = e => `<li><button class="row" data-act="${act}" data-id="${esc(e.entity_id)}" aria-pressed="${e.entity_id === selected}" ${disabled.has(e.entity_id) ? "disabled" : ""}>
      <span class="radio"></span>
      <span class="rtxt"><span class="rname">${esc(e.name)}</span><span class="rsub mono">${esc(e.entity_id)}</span></span>
      <span class="rval">${disabled.has(e.entity_id) ? "Added" : esc(this._reading(e.entity_id))}<small>${esc(this._areaName(e.area_id))}</small></span>
    </button></li>`;
    return `<ul class="rows picklist">
      ${mine.length ? `<li class="pickgroup">This device</li>${mine.map(item).join("")}${rest.length ? `<li class="pickgroup">Other energy sensors</li>` : ""}` : ""}
      ${rest.slice(0, MAX_LIST).map(item).join("")}
      ${rest.length > MAX_LIST ? `<li class="none">${rest.length - MAX_LIST} more: keep typing to narrow the list.</li>` : ""}
    </ul>`;
  }

  // ----- add a device -----

  _addPage() {
    const a = this.S.add;
    const tabs = `<div class="seg" role="group" aria-label="What to add" style="margin-bottom:16px">
      <button data-act="add-mode" data-mode="device" aria-pressed="${a.mode === "device"}">Device</button>
      <button data-act="add-mode" data-mode="entity" aria-pressed="${a.mode === "entity"}">Energy sensor</button></div>`;
    let body;
    if (a.mode === "entity") {
      body = `<p class="hint" style="margin:0 0 12px">Pick an energy sensor to count on its own, without a device.</p>
        <div class="field" style="margin-bottom:10px"><input id="aq" class="in" type="search" placeholder="Search energy sensors" value="${esc(a.q)}" autocomplete="off" autofocus aria-label="Search energy sensors"></div>
        <div id="addList">${this._addEntityList()}</div>`;
    } else if (!a.deviceId) {
      body = `<p class="hint" style="margin:0 0 12px">Pick the device whose energy to count. Devices without an energy sensor are listed too: you then pick the sensor to use for it.</p>
        <div class="field" style="margin-bottom:10px"><input id="aq" class="in" type="search" placeholder="Search devices" value="${esc(a.q)}" autocomplete="off" autofocus aria-label="Search devices"></div>
        <div id="addList">${this._deviceList(a.q)}</div>`;
    } else {
      body = this._devicePicked(a);
    }
    const can = !!a.entityId && (a.mode === "entity" || !!a.deviceId);
    return this._page("Add device", "", "", `${tabs}${body}`, true, `<span class="spacer"></span>
        <button class="btn" data-act="cancel-add">Cancel</button>
        <button class="btn primary" data-act="save-source" ${can ? "" : "disabled"}>Add device</button>`);
  }

  _addEntityList() {
    const added = new Set(this._sources().filter(s => !s.device_id).map(s => s.entity_id));
    return this._entityList(this.S.add.q, this.S.add.entityId, "add-entity", new Set(), added);
  }

  _deviceList(q) {
    q = (q || "").trim().toLowerCase();
    const added = new Set(this._sources().map(s => s.device_id).filter(Boolean));
    const devs = (this.S.data?.devices || []).filter(d => !q || d.name.toLowerCase().includes(q)
      || (d.model || "").toLowerCase().includes(q) || this._areaName(d.area_id).toLowerCase().includes(q));
    if (!devs.length) return `<p class="none">${q ? "No device matches." : "Home Assistant has no devices."}</p>`;
    const groups = new Map();
    for (const d of devs) { const k = d.area_id || NO_AREA; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
    let shown = 0;
    const out = [];
    for (const k of this._sortAreas([...groups.keys()])) {
      if (shown >= MAX_LIST) break;
      out.push(`<li class="pickgroup">${esc(this._areaName(k === NO_AREA ? null : k))}</li>`);
      for (const d of groups.get(k)) {
        if (shown >= MAX_LIST) break;
        shown++;
        const n = d.energy.length;
        const sub = added.has(d.id) ? "Already added" : n === 1 ? `<span class="mono">${esc(d.energy[0])}</span>` : n ? `${n} energy sensors` : "No energy sensor";
        out.push(`<li><button class="row" data-act="add-device" data-id="${esc(d.id)}" ${added.has(d.id) ? "disabled" : ""}>
          <div class="ico">${icon("plug")}</div>
          <span class="rtxt"><span class="rname">${esc(d.name)}</span><span class="rsub">${sub}</span></span>
          ${icon("chev", "chev")}</button></li>`);
      }
    }
    if (devs.length > shown) out.push(`<li class="none">${devs.length - shown} more: keep typing to narrow the list.</li>`);
    return `<ul class="rows picklist">${out.join("")}</ul>`;
  }

  _devicePicked(a) {
    const d = this.S.data.devices.find(x => x.id === a.deviceId);
    if (!d) return `<p class="none">This device no longer exists.</p>`;
    const head = `<ul class="rows"><li><div class="row">
      <div class="ico">${icon("plug")}</div>
      <span class="rtxt"><span class="rname">${esc(d.name)}</span><span class="rsub">${esc(this._areaName(d.area_id))}${d.model ? ` · ${esc(d.model)}` : ""}</span></span>
      <button class="btn" data-act="change-device">Change</button></div></li></ul>
      <div class="sechead"><h3>Energy sensor</h3></div>`;
    const own = d.energy.map(id => this._energy(id)).filter(Boolean);
    if (own.length === 1) {
      return `${head}<div class="info">${icon("info")}<div>This device has one energy sensor, <b>${esc(own[0].name)}</b> <span class="mono">(${esc(own[0].entity_id)})</span>, now ${esc(this._reading(own[0].entity_id))}. Its meters count it.</div></div>`;
    }
    if (own.length > 1) {
      return `${head}<p class="hint" style="margin:0 0 10px">This device has ${own.length} energy sensors. Pick the one its meters count:</p>
        <ul class="rows">${own.map(e => `<li><button class="row" data-act="add-entity" data-id="${esc(e.entity_id)}" aria-pressed="${e.entity_id === a.entityId}">
          <span class="radio"></span><span class="rtxt"><span class="rname">${esc(e.name)}</span><span class="rsub mono">${esc(e.entity_id)}</span></span>
          <span class="rval">${esc(this._reading(e.entity_id))}</span></button></li>`).join("")}</ul>`;
    }
    return `${head}<div class="info warn">${icon("info")}<div><b>${esc(d.name)}</b> has no energy sensor. Which one should its meters count? Pick it below, for example the sensor of the smart plug or circuit that powers it.</div></div>
      <div class="field" style="margin-bottom:10px"><input id="eq" class="in" type="search" placeholder="Search energy sensors" value="${esc(a.q2)}" autocomplete="off" autofocus aria-label="Search energy sensors"></div>
      <div id="addList2">${this._entityList(a.q2, a.entityId, "add-entity")}</div>`;
  }

  async _saveSource() {
    const a = this.S.add;
    if (!a?.entityId) return;
    const res = await this._run(() => this._api("POST", "magnolia_energy/sources",
      { entity_id:a.entityId, device_id:a.mode === "device" ? a.deviceId : null }));
    if (!res) return;
    await this._load();
    this._go({ screen:"source", id:res.source.id });
  }

  // ----- the meter form -----

  _openForm(sourceId, meterId = null) {
    const m = meterId ? this._meter(meterId)?.meter : null;
    // Today where Home Assistant is.
    const iso = new Date(this._day(Date.now()) * DAY).toISOString().slice(0, 10);
    this._go({ screen:"form", id:meterId || sourceId });
    this.S.form = {
      sourceId, meterId,
      name: m?.name || "",
      objectId: m?.entity_id ? m.entity_id.replace(/^sensor\./, "") : "",
      // A new meter's entity ID is the default one until the user types one.
      objectTouched: !!m,
      period: m?.period || "monthly",
      // A new meter resets on the provider's meter reading day; none until it is set.
      reset_day: m?.reset_day || this._settings.reading_day || null,
      every_unit: m?.every_months ? "months" : "days",
      every_days: m?.every_days || 7,
      every_months: m?.every_months || 3,
      start_date: m?.start_date || iso,
      backfill: true,
      // Whether the energy sensor can start again from zero; on unless turned off.
      source_resets: m?.source_resets !== false,
      source_net: m?.source_net === true,
      source_delta: m?.source_delta === true,
      errors: {}, preview:null, saving:false,
    };
    this._render();
    this._preview();
    if (!m) this._defaultOid(false);
  }

  // Asks for the default entity ID (sensor.me_{type}_{room}_{device}, numbered if
  // taken) and puts it in the field. `reset`: the user asked for it with the button.
  async _defaultOid(reset) {
    const f = this.S.form;
    if (!f) return;
    const token = f.oidToken = (f.oidToken || 0) + 1;
    const q = new URLSearchParams({ source_id:f.sourceId, period:f.period });
    if (f.meterId) q.set("meter_id", f.meterId);
    let res;
    try { res = await this._api("GET", `magnolia_energy/default_object_id?${q}`); }
    catch (e) { if (reset && this.S.form === f) { this.S.error = errMsg(e); this._renderDetail(); } return; }
    // The form was closed, asked again, or typed in while the request ran.
    if (this.S.form !== f || f.oidToken !== token || (!reset && f.objectTouched)) return;
    f.objectId = res.object_id;
    f.objectTouched = reset;
    delete f.errors.object_id;
    const input = this.shadowRoot.getElementById("f-oid");
    if (input) input.value = f.objectId;
    this._refreshOid();
  }

  _formPage() {
    const f = this.S.form;
    const s = this._source(f.sourceId);
    if (!s) return this._homePage();
    const err = k => f.errors[k] ? `<p class="err" id="e-${k}">${esc(f.errors[k])}</p>` : "";
    const inv = k => f.errors[k] ? `aria-invalid="true" aria-describedby="e-${k}"` : "";
    const days = Array.from({ length:MAX_RESET_DAY }, (_, i) => i + 1);
    const conf = this.S.confirm === "meter";
    const check = (id, on, label, hint) => `<label class="cb" style="margin-bottom:14px"><input id="${id}" type="checkbox" ${on ? "checked" : ""}>
          <span><b>${label}</b><span class="hint" style="display:block;margin:2px 0 0">${hint}</span></span></label>`;
    const body = `
      ${conf ? `<div class="confirm" role="alert"><div>Delete the meter <b>${esc(f.name)}</b>? Its entity is removed; its recorded history stays in Home Assistant.</div>
        <button class="btn" data-act="cancel-confirm">Cancel</button><button class="btn danger solid" data-act="delete-meter">Delete</button></div>` : ""}
      <div class="card">
        <div class="field"><label class="fl" for="f-name">Name</label>
          <input id="f-name" class="in" value="${esc(f.name)}" placeholder="For example: This month" maxlength="100" autocomplete="off" ${inv("name")} ${f.meterId ? "" : "autofocus"}>
          ${err("name")}<p class="hint" id="nameHint">Shown as “${esc(s.name)} ${esc(f.name || "…")}” in Home Assistant.</p></div>
        <div class="field"><label class="fl" for="f-oid">Entity ID</label>
          <div class="eid" ${f.errors.object_id || this._checkOid(f.objectId) ? 'aria-invalid="true"' : ""}><label class="pre" for="f-oid">sensor.</label><input id="f-oid" value="${esc(f.objectId)}" placeholder="me_energy_monthly_kitchen_fridge" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="e-object_id">
            <button class="iconbtn" data-act="oid-default" title="Reset to the default entity ID" aria-label="Reset to the default entity ID">${lineIcon("revert")}</button>
            <button class="iconbtn" data-act="oid-copy" title="Copy entity ID" aria-label="Copy entity ID">${lineIcon("copy")}</button></div>
          <div id="oidErr">${this._oidErr()}</div></div>
        <div class="field"><span class="fl" id="pl">Resets</span>
          <div class="seg" role="group" aria-labelledby="pl">
            ${["daily", "monthly", "custom"].map(p => `<button data-act="period" data-period="${p}" aria-pressed="${f.period === p}">${PERIOD_LABEL[p]}</button>`).join("")}
          </div>${err("period")}</div>
        ${f.period === "monthly" ? `<div class="field"><label class="fl" for="f-day">Day of the month it resets</label>
          <select id="f-day" class="in" ${inv("reset_day")} style="max-width:320px">
            ${f.reset_day ? "" : `<option value="" selected disabled hidden>Choose a day</option>`}
            ${this._settings.reading_day ? "" : `<option value="settings">Set provider meter reading day…</option>`}
            ${days.map(d => `<option value="${d}" ${d === Number(f.reset_day) ? "selected" : ""}>${ordinal(d)}${d === this._settings.reading_day ? " (meter reading day)" : ""}</option>`).join("")}</select>
          ${err("reset_day")}<p class="hint">At ${esc(this._midnight)}. Up to the 28th, so every month has the day, February too.</p></div>` : ""}
        ${f.period === "custom" ? `<div class="grid2">
          <div class="field"><label class="fl" for="f-days">Every</label>
            <div class="every"><input id="f-days" class="in" type="number" inputmode="numeric" min="1" max="${EVERY_MAX[f.every_unit]}" step="1" value="${esc(f[everyKey(f)])}" ${inv(everyKey(f))}>
              <select id="f-unit" class="in" aria-label="Days or months">${["days", "months"].map(u => `<option value="${u}" ${f.every_unit === u ? "selected" : ""}>${u}</option>`).join("")}</select></div>${err(everyKey(f))}</div>
          <div class="field"><label class="fl" for="f-start">Counting from</label>
            <input id="f-start" class="in" type="date" value="${esc(f.start_date)}" ${inv("start_date")}>${err("start_date")}</div>
        </div>` : ""}
        ${f.period === "daily" ? `<p class="hint" style="margin:-6px 0 18px">Resets every day at ${esc(this._midnight)}.</p>` : ""}
        <div id="preview" class="info" aria-live="polite" style="margin-bottom:18px">${this._previewText()}</div>
        ${check("f-net", f.source_net, "Net consumption", "For a sensor that goes down as well as up, such as grid use minus solar export: a drop is taken off the total.")}
        ${check("f-delta", f.source_delta, "Delta values", "For a sensor that gives the energy since its last reading instead of a running total: each reading is added.")}
        ${f.source_net || f.source_delta ? "" : `<label class="cb"><input id="f-resets" type="checkbox" ${f.source_resets ? "checked" : ""}>
          <span><b>The energy sensor can reset</b><span class="hint" style="display:block;margin:2px 0 0">For a sensor that starts again from 0, after a reboot or each day: a drop counts as a new start. Off: drops are ignored, which protects against a sensor that briefly reports a low value.</span></span></label>`}
        ${f.meterId ? "" : f.source_delta && !this._hasLastReset(s) ? `<p class="hint" style="margin:14px 0 0">The meter starts at 0 now: Home Assistant's statistics can't add up this sensor's earlier readings.</p>` : `<label class="cb" style="margin-top:14px"><input id="f-backfill" type="checkbox" ${f.backfill ? "checked" : ""}>
          <span><b>Count from the start of the current cycle</b><span class="hint" style="display:block;margin:2px 0 0">Adds what the energy sensor recorded since then. Off: the meter starts at 0 now.</span></span></label>`}
      </div>`;
    const foot = `${f.meterId ? `<button class="btn danger" data-act="ask-delete-meter">Delete meter</button>` : ""}
        <span class="spacer"></span>
        <button class="btn" data-act="cancel-form">Cancel</button>
        <button class="btn primary" data-act="save-meter" ${f.saving ? "disabled" : ""}>${f.meterId ? "Save" : "Add meter"}</button>`;
    return this._page(f.meterId ? "Edit meter" : "Add meter", esc(s.name), "", body, true, foot);
  }

  _oidErr() {
    const f = this.S.form;
    const msg = f.errors.object_id || this._checkOid(f.objectId);
    if (msg) return `<p class="err" id="e-object_id">${esc(msg)}</p>`;
    const own = f.meterId ? this._meter(f.meterId)?.meter.entity_id : null;
    if (own && f.objectId && `sensor.${f.objectId}` !== own) {
      return `<p class="hint" id="e-object_id">Saving renames <span class="mono">${esc(own)}</span>. Its history moves with it; update dashboards and automations that use the old ID.</p>`;
    }
    if (!f.meterId && !f.objectId) return `<p class="hint" id="e-object_id">Left empty, the meter gets the default entity ID.</p>`;
    return `<p class="hint" id="e-object_id">The meter's entity: <span class="mono">sensor.${esc(f.objectId || "…")}</span></p>`;
  }

  _checkOid(oid) {
    if (!oid) return "";
    if (!OBJECT_ID_RE.test(oid)) return "Use lowercase letters, digits and single underscores, not at the start or end.";
    const f = this.S.form;
    const own = f.meterId ? this._meter(f.meterId)?.meter.entity_id : null;
    const id = `sensor.${oid}`;
    if (id !== own && this._hass?.states?.[id]) return `${id} is already used by another entity.`;
    return "";
  }

  _previewText() {
    const p = this.S.form?.preview;
    if (!p) return `${icon("info")}<div>Working out the current cycle…</div>`;
    if (p.error) return `${icon("info")}<div>${esc(p.error)}</div>`;
    const start = Date.parse(p.start), end = Date.parse(p.end);
    const d = t => this._date(new Date(t), { weekday:"short", day:"numeric", month:"short" });
    const lastDay = end - DAY / 2;
    const one = this.S.form.period === "daily" || end - start <= DAY * 1.1;
    return `${icon("info")}<div>Current cycle: <b>${one ? d(start) : `${d(start)} – ${d(lastDay)}`}</b>. Next reset: <b>${esc(this._date(new Date(end), { weekday:"short", day:"numeric", month:"short", year:"numeric" }))}</b> at ${esc(this._time(new Date(end)))}.</div>`;
  }

  async _preview() {
    const f = this.S.form;
    if (!f) return;
    if (f.period === "monthly" && !f.reset_day) {
      this._previewKey = null;
      f.preview = { error:"Choose the day of the month it resets to see the current cycle." };
      const el = this.shadowRoot.getElementById("preview");
      if (el) el.innerHTML = this._previewText();
      return;
    }
    const q = new URLSearchParams({ period:f.period });
    if (f.period === "monthly") q.set("reset_day", f.reset_day);
    if (f.period === "custom") { q.set("every_unit", f.every_unit); q.set(everyKey(f), f[everyKey(f)]); q.set("start_date", f.start_date); }
    const key = q.toString();
    this._previewKey = key;
    let p;
    try { p = await this._api("GET", `magnolia_energy/cycle?${key}`); }
    catch (e) { p = { error:errMsg(e) }; }
    if (this.S.form !== f || this._previewKey !== key) return;
    f.preview = p;
    const el = this.shadowRoot.getElementById("preview");
    if (el) el.innerHTML = this._previewText();
  }

  async _saveMeter() {
    const f = this.S.form;
    if (!f || f.saving) return;
    f.errors = {};
    if (!f.name.trim()) f.errors.name = "Enter a name.";
    if (!f.objectId) { if (f.meterId) f.errors.object_id = "Enter an entity ID."; }
    else if (this._checkOid(f.objectId)) f.errors.object_id = this._checkOid(f.objectId);
    if (f.period === "monthly" && !f.reset_day) f.errors.reset_day = "Choose the day of the month it resets.";
    if (f.period === "custom") {
      const n = Number(f[everyKey(f)]), max = EVERY_MAX[f.every_unit];
      if (!Number.isInteger(n) || n < 1 || n > max) f.errors[everyKey(f)] = `Enter a whole number of ${f.every_unit} from 1 to ${max}.`;
      if (!f.start_date) f.errors.start_date = "Enter a date.";
    }
    if (Object.keys(f.errors).length) {
      this._renderDetail();
      const first = Object.keys(f.errors)[0];
      this.shadowRoot.getElementById({ name:"f-name", object_id:"f-oid", reset_day:"f-day", every_days:"f-days", every_months:"f-days", start_date:"f-start" }[first])?.focus();
      return;
    }
    const body = { name:f.name.trim(), period:f.period, source_resets:f.source_resets, source_net:f.source_net, source_delta:f.source_delta };
    if (f.objectId) body.object_id = f.objectId;
    if (f.period === "monthly") body.reset_day = Number(f.reset_day);
    if (f.period === "custom") { body.every_unit = f.every_unit; body[everyKey(f)] = Number(f[everyKey(f)]); body.start_date = f.start_date; }
    f.saving = true; this._renderDetail();
    const res = f.meterId
      ? await this._run(() => this._api("PATCH", `magnolia_energy/meters/${f.meterId}`, body))
      : await this._run(() => this._api("POST", "magnolia_energy/meters", { ...body, source_id:f.sourceId, backfill:f.backfill }));
    f.saving = false;
    if (!res) { this._renderDetail(); return; }
    // The saved meter goes in the list at once and its page opens; the full
    // state is refreshed behind it instead of holding the form open.
    this._putMeter(f.sourceId, res.meter);
    this._go({ screen:"meter", id:res.meter.id });
    this._load({ quiet:true });
  }

  _putMeter(sourceId, meter) {
    const s = this._source(sourceId);
    if (!s) return;
    const i = s.meters.findIndex(m => m.id === meter.id);
    if (i >= 0) s.meters[i] = meter; else s.meters.push(meter);
  }

  // ----- settings -----

  _settingsPage() {
    const st = this._settings, from = this.S.view.from === "form" && this.S.form;
    const cur = st.accent_color;
    const custom = cur && !ACCENTS.some(([c]) => c === cur);
    const theme = getComputedStyle(this).getPropertyValue("--accent").trim() || "#03a9f4";
    const sw = (c, label) => `<button class="sw" data-act="accent" data-color="${c}" aria-pressed="${cur === c}" aria-label="${label}" title="${label}" style="--c:${c};--on:${onColor(c)}">${icon("check")}</button>`;
    const days = Array.from({ length:MAX_RESET_DAY }, (_, i) => i + 1);
    const body = `
      ${from ? `<div class="info">${icon("info")}<div>Set the day your provider reads the meter, then go back to the meter <b>${esc(from.name || "you are adding")}</b>: it resets on that day.</div></div>` : ""}
      <div class="sechead"><h3>Accent color</h3></div>
      <div class="card">
        <div class="swatches" role="group" aria-label="Accent color">
          <button class="sw theme" data-act="accent" data-color="" aria-pressed="${!cur}" aria-label="Theme color" title="Theme color" style="--theme-accent:${esc(theme)};--c:${esc(theme)};--on:${onColor(/^#[0-9a-f]{6}$/i.test(theme) ? theme : "#03a9f4")}">${icon("check")}</button>
          ${ACCENTS.map(([c, label]) => sw(c, label)).join("")}
          <label class="sw custom" ${custom ? "data-on" : ""} title="Custom color" style="${custom ? `--c:${cur};--on:${onColor(cur)}` : ""}">${icon("check")}<input id="s-color" type="color" value="${esc(cur || "#03a9f4")}" aria-label="Custom color"></label>
        </div>
        <p class="hint">Buttons, bars and the graph use it. ${cur ? `Now <span class="mono">${esc(cur)}</span>.` : "Now the color of your Home Assistant theme."}</p>
      </div>
      <div class="sechead"><h3>Provider meter reading day</h3></div>
      <div class="card">
        <div class="field" style="margin:0">
          <label class="fl" for="s-day">Day of the month your provider reads the meter</label>
          <div class="setrow">
            <select id="s-day" class="in" style="max-width:220px">
              <option value="" ${st.reading_day ? "" : "selected"}>Not set</option>
              ${days.map(d => `<option value="${d}" ${d === st.reading_day ? "selected" : ""}>${ordinal(d)}</option>`).join("")}
            </select>
          </div>
          <p class="hint">New monthly meters reset on this day, so they follow your bill. Meters you already have keep their own day. Up to the 28th, so every month has the day.</p>
        </div>
      </div>
      <div class="sechead"><h3>Graph</h3></div>
      <div class="card">
        <label class="cb"><input id="s-weekend" type="checkbox" ${st.weekend_bars !== false ? "checked" : ""}>
          <span><b>Color weekend bars differently</b><span class="hint" style="display:block;margin:2px 0 0">In a graph of energy per day, Saturdays and Sundays get a lighter shade of the accent color.</span></span></label>
      </div>
      <div class="sechead"><h3>Entity IDs</h3></div>
      <div class="card">${this._resetIdsCard()}</div>`;
    const foot = from ? `<span class="spacer"></span><button class="btn primary" data-act="settings-back">${icon("back")}Back to the meter</button>` : "";
    return this._page("Settings", "", "", body, true, foot);
  }

  // Reset all entity IDs: the renames are listed and confirmed before anything changes.
  _resetIdsCard() {
    const r = this.S.resetIds;
    const intro = `<p class="hint" style="margin-top:0">New meters get <span class="mono">sensor.me_{type}_{room}_{device}</span>. Reset all renames every meter that has another ID to its default one.</p>`;
    const button = `<button class="btn" data-act="reset-ids-ask" ${r?.busy ? "disabled" : ""}>${lineIcon("revert")}Reset all entity IDs…</button>`;
    if (!r) return intro + button;
    if (r.busy) return intro + `<div class="info" aria-live="polite">${icon("info")}<div>${r.apply ? "Renaming…" : "Checking the meters…"}</div></div>`;
    if (r.done !== undefined) return intro + `<div class="info" role="status">${icon("check")}<div>${r.done ? `Renamed ${plural(r.done, "meter")} to ${r.done === 1 ? "its default entity ID" : "their default entity IDs"}.` : "Nothing was renamed."}</div></div>` + button;
    if (!r.changes.length) return intro + `<div class="info" role="status">${icon("info")}<div>Every meter already has its default entity ID.</div></div>` + button;
    const rows = r.changes.map(c => `<li><span>${esc(c.source_name)} ${esc(c.name)}</span>
      <span class="mono old">${esc(c.old)}</span><span class="mono">→ ${esc(c.new)}</span></li>`).join("");
    return intro + `<div class="confirm" role="alert"><div>${r.changes.length === 1 ? "Rename 1 meter to its default entity ID? Home Assistant moves its history to the new ID." : `Rename ${r.changes.length} meters to their default entity IDs? Home Assistant moves their history to the new IDs.`} Dashboards, automations and scripts that use the old IDs need updating. Meters that already have their default ID are left as they are.</div>
      <ul class="renames">${rows}</ul>
      <span class="spacer" style="flex:1"></span><button class="btn" data-act="reset-ids-cancel">Cancel</button><button class="btn danger solid" data-act="reset-ids-apply">Rename ${plural(r.changes.length, "meter")}</button></div>`;
  }

  async _resetIds(apply) {
    const S = this.S;
    S.resetIds = { busy:true, apply };
    this._renderDetail();
    const res = await this._run(() => this._api(apply ? "POST" : "GET", "magnolia_energy/reset_entity_ids"));
    if (S.view.screen !== "settings") return;
    if (!res) { S.resetIds = null; this._renderDetail(); return; }
    S.resetIds = apply ? { done:res.changes.length } : { changes:res.changes };
    if (apply) await this._load(); else this._renderDetail();
  }

  async _saveSettings(patch) {
    const res = await this._run(() => this._api("PATCH", "magnolia_energy/settings", patch));
    if (!res) return false;
    this.S.data = CACHE.data = { ...this.S.data, settings:res.settings };
    this._applyAccent();
    this._renderDetail();
    return true;
  }

  // ----- the meter page -----

  _meterPage(found) {
    if (!found) return this._homePage();
    const { meter:m, source:s } = found;
    const st = this._state(m.entity_id);
    const unit = st?.attributes?.unit_of_measurement || "";
    const c = this._cycle(m);
    const actions = `<button class="btn" data-act="edit-meter" data-id="${esc(m.id)}">${icon("pencil")}Edit</button>`;
    const sub = `${entityId(m.entity_id)}${m.entity_id ? " · " : ""}${esc(s.name)}`;
    if (!st || !c) {
      return this._page(m.name, sub, actions, `<div class="info">${icon("info")}<div>${m.disabled ? "This meter is disabled in Home Assistant, so it does not count. Enable its entity there to use it again."
        : "The meter is starting. Its total shows here in a moment."}</div></div>`);
    }
    const value = Number(st.state);
    const total = c.end - c.start;
    const daily = m.period === "daily";
    let progress;
    if (daily) {
      const h = Math.floor((c.now - c.start) / HOUR), all = Math.round(total / HOUR);
      progress = `<span><b>${h} h</b> of ${all} h · ${Math.round(c.frac * 100)}% of the day</span>`;
    } else {
      const first = this._day(c.start), all = this._day(c.end) - first, day = Math.min(this._day(c.now) - first + 1, all);
      progress = `<span>Day <b>${day}</b> of ${all} · ${Math.round(c.frac * 100)}% of the cycle</span>`;
    }
    const left = c.end - c.now;
    const inTxt = left < DAY ? `in ${plural(Math.max(1, Math.round(left / HOUR)), "hour")}` : `in ${plural(Math.ceil(left / DAY), "day")}`;
    const resets = `<span>Resets <b>${esc(this._date(new Date(c.end), { weekday:"short", day:"numeric", month:"short" }))}</b> at ${esc(this._time(new Date(c.end)))} · ${inTxt}</span>`;
    // A meter that started at zero partway through the cycle has counted for less time.
    const from = Math.min(Math.max(Date.parse(st.attributes.counted_from) || c.start, c.start), c.now);
    const since = daily ? `Since ${this._time(new Date(from))}` : `Since ${this._date(new Date(from), { weekday:"long", day:"numeric", month:"long" })}`;
    const counted = c.now - from, elapsed = counted / (daily ? HOUR : DAY);
    const avg = Number.isFinite(value) && elapsed >= 1 ? value / elapsed : null;
    const pace = Number.isFinite(value) && counted / total >= 0.05 ? value + value / counted * (c.end - c.now) : null;
    const last = st.attributes.last_cycle;
    const tile = (label, v) => `<div class="tile"><div class="cap">${label}</div><div class="v">${v == null ? "—" : `${esc(this._num(v))}<small>${esc(unit)}</small>`}</div></div>`;
    const body = `
      <div class="card">
        <div class="cap">Total this ${daily ? "day" : "cycle"}</div>
        <div class="big">${esc(Number.isFinite(value) ? this._num(value) : st.state)}<small>${esc(unit)}</small></div>
        <p class="since">${esc(since)} · ${esc(this._periodText(m))}</p>
        <div class="pbar" role="progressbar" aria-label="How far the cycle is" aria-valuenow="${Math.round(c.frac * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${(c.frac * 100).toFixed(1)}%"></i></div>
        <div class="pline">${progress}${resets}</div>
      </div>
      <div class="tiles">
        ${tile(daily ? "Average per hour" : "Average per day", avg)}
        ${tile(`On pace for the ${daily ? "day" : "cycle"}`, pace)}
        ${tile(daily ? "Yesterday" : "Last cycle", last)}
      </div>
      <div class="card">
        <div class="chead"><h3>${this._chartTitle(c)}</h3>
          <div class="seg sm" role="group" aria-label="Show as">
            ${CHART_VIEWS.map(([v, label]) => `<button data-act="chart-view" data-view="${v}" aria-pressed="${this.S.chart === v}">${label}</button>`).join("")}
          </div></div>
        <div class="chart" id="chart"><p class="none">Loading the graph…</p></div>
        <p class="cnote">From the recorded statistics of ${entityId(this._chartEntity(s, m))}. Each hour shows once Home Assistant has recorded it.</p>
      </div>`;
    return this._page(m.name, sub, actions, body);
  }

  _chartPeriod(c) {
    const days = this._day(c.end) - this._day(c.start);
    return days <= 1 ? "hour" : days <= 62 ? "day" : "week";
  }
  // The statistics to ask for. Home Assistant's weeks start on Monday, the cycle's on its
  // first day: a graph per week adds up days.
  _statPeriod(c) { return this._chartPeriod(c) === "hour" ? "hour" : "day"; }
  _chartTitle(c) {
    const p = this._chartPeriod(c);
    return p === "hour" ? "Energy per hour, today" : p === "day" ? "Energy per day, this cycle" : "Energy per week, this cycle";
  }
  _hasLastReset(s) { return this._state(s.entity_id)?.attributes?.last_reset != null; }
  // Whose statistics the graph shows: the energy sensor's. Home Assistant can't add up a delta
  // sensor without a last_reset, so then it is the meter's own.
  _chartEntity(s, m) { return m.source_delta && m.entity_id && !this._hasLastReset(s) ? m.entity_id : s.entity_id; }
  _chartKey(s, m, c) { return `${this._chartEntity(s, m)}|${c.start}|${this._chartPeriod(c)}`; }

  async _setupChart() {
    const found = this._meter(this.S.view.id);
    const c = found && this._cycle(found.meter);
    if (!c) return;
    const s = found.source;
    const box = this.shadowRoot.getElementById("chart");
    if (box) { this._resize.disconnect(); this._resize.observe(box); }
    const stat = this._chartEntity(s, found.meter), key = this._chartKey(s, found.meter, c);
    const cached = this.S.stats[key];
    // What is cached shows at once, even while newer rows are fetched.
    this._drawChart();
    if (cached?.pending || (cached?.rows && !cached.error && Date.now() - cached.at < STATS_TTL)) return;
    this.S.stats[key] = { ...(cached || {}), pending:true };
    // Hours, days and weeks that are over do not change: only the last one
    // cached (it may still have been filling) and those after it are fetched.
    const old = cached?.rows && !cached.error ? cached.rows : [];
    const from = old.length ? rowStart(old[old.length - 1]) : c.start;
    let rows = old, error = null;
    try {
      const res = await this._hass.callWS({
        type:"recorder/statistics_during_period",
        start_time:new Date(from).toISOString(), end_time:new Date(c.end).toISOString(),
        statistic_ids:[stat], period:this._statPeriod(c), types:["change"],
      });
      rows = [...old.filter(r => rowStart(r) < from), ...((res && res[stat]) || [])];
    } catch (e) { error = errMsg(e); }
    this.S.stats[key] = error && old.length ? { rows:old, error:null, at:Date.now() } : { rows, error, at:Date.now() };
    this._drawChart();
  }

  // The cycle's hours, days or weeks, with the energy recorded in each.
  _slots(c, period, rows) {
    const hourly = period === "hour", days = period === "week" ? 7 : 1;
    const step = hourly ? HOUR : days * DAY, first = this._day(c.start), end = this._day(c.end);
    const n = Math.max(1, hourly ? Math.round((c.end - c.start) / HOUR) : Math.ceil((end - first) / days));
    // A day or week is named by its first day's noon: midnight moves an hour when the clocks change.
    const slots = Array.from({ length:n }, (_, i) => ({ i, start:c.start + i * step + (hourly ? 0 : DAY / 2), value:null }));
    const slotOf = t => hourly ? Math.min(Math.max(Math.round((t - c.start) / HOUR), 0), n - 1) : Math.floor((this._day(t) - first) / days);
    const current = slotOf(c.now);
    for (const r of rows) {
      const start = rowStart(r), i = slotOf(start);
      // Not a day of this cycle.
      if (!hourly && (i < 0 || this._day(start) >= end)) continue;
      if (r.change != null) slots[i].value = (slots[i].value || 0) + Number(r.change);
    }
    // Saturdays and Sundays where Home Assistant is.
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone:this._tz, weekday:"short" });
    for (const sl of slots) {
      sl.future = hourly ? sl.start > c.now : sl.i > current;
      sl.label = this._slotLabel(sl.start, period, step);
      sl.weekend = period === "day" && /^S(at|un)/.test(weekday.format(new Date(sl.start)));
    }
    return slots;
  }

  _slotLabel(t, period, step) {
    if (period === "hour") {
      const f = x => this._time(new Date(x));
      return `${f(t)}–${f(t + step)}`;
    }
    if (period === "day") return this._date(new Date(t), { weekday:"short", day:"numeric", month:"short" });
    return `Week of ${this._date(new Date(t), { day:"numeric", month:"short" })}`;
  }

  // Fills the chart's box; false when it already shows this, with its hover handlers and tip.
  _chartHtml(box, html) {
    if (box._html === html) return false;
    box._html = html; box.innerHTML = html; box.classList.remove("many");
    return true;
  }

  _drawChart() {
    const box = this.shadowRoot.getElementById("chart");
    if (!box || this.S.view.screen !== "meter") return;
    const found = this._meter(this.S.view.id);
    const c = found && this._cycle(found.meter);
    if (!c) return;
    const { meter:m, source:s } = found;
    // Another cycle began: its graph takes the place of the last one's.
    if (box._start !== c.start) { box._start = c.start; this._chartHtml(box, `<p class="none">Loading the graph…</p>`); }
    const cached = this.S.stats[this._chartKey(s, m, c)];
    if (!cached?.rows) return;
    if (cached.error) { this._chartHtml(box, `<p class="none">The graph could not load: ${esc(cached.error)}</p>`); return; }
    const period = this._chartPeriod(c);
    const unit = this._state(s.entity_id)?.attributes?.unit_of_measurement || this._state(m.entity_id)?.attributes?.unit_of_measurement || "";
    const slots = this._slots(c, period, cached.rows);
    if (!slots.some(sl => sl.value != null)) {
      this._chartHtml(box, `<p class="none">Nothing recorded in this cycle yet. Home Assistant records the energy sensor's statistics every hour, so the first bar shows within the hour.</p>`);
      return;
    }
    if (this.S.chart === "table") {
      this._chartHtml(box, `<table class="ctable"><thead><tr><th scope="col">${period === "hour" ? "Hour" : period === "day" ? "Day" : "Week"}</th><th scope="col">Energy</th></tr></thead><tbody>
        ${slots.filter(sl => !sl.future).map(sl => `<tr><td>${esc(sl.label)}</td><td>${sl.value == null ? "—" : esc(this._num(sl.value, unit))}</td></tr>`).join("")}</tbody></table>`);
      return;
    }
    const curve = this.S.chart === "curve";
    const weekend = !curve && this._settings.weekend_bars !== false && slots.some(sl => sl.weekend);
    if (!this._chartHtml(box, this._svg(slots, period, c, box.clientWidth || 640, unit, curve, weekend)
      + (weekend ? `<div class="clegend" aria-hidden="true"><span><i></i>Weekdays</span><span><i class="we"></i>Weekend</span></div>` : ""))) return;
    // With many points the dots would crowd the curve: only the hovered one shows.
    box.classList.toggle("many", curve && (box.clientWidth || 640) / slots.length < 14);
    const tip = document.createElement("div");
    tip.className = "tip"; tip.hidden = true;
    box.appendChild(tip);
    const svg = box.querySelector("svg");
    const clear = () => box.querySelectorAll(".hl").forEach(b => b.classList.remove("hl"));
    svg.addEventListener("pointerover", e => {
      const el = e.target;
      if (el.dataset?.i == null || !el.classList.contains("hit")) return;
      const sl = slots[Number(el.dataset.i)];
      clear();
      box.querySelector(`.bar[data-i="${sl.i}"],.dot[data-i="${sl.i}"]`)?.classList.add("hl");
      tip.innerHTML = `<b>${sl.future ? "Still to come" : sl.value == null ? "Nothing recorded" : esc(this._num(sl.value, unit))}</b><span>${esc(sl.label)}</span>`;
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      tip.style.left = `${Math.min(Math.max(r.left - b.left + r.width / 2, 80), b.width - 80)}px`;
      tip.style.top = `${Number(el.dataset.top) * (svg.getBoundingClientRect().height / 220)}px`;
      tip.hidden = false;
    });
    svg.addEventListener("pointerleave", () => { tip.hidden = true; clear(); });
  }

  _svg(slots, period, c, width, unit, curve = false, weekend = false) {
    const H = 220, ml = 50, mr = 6, mt = 10, mb = 24;
    const pw = Math.max(width - ml - mr, 50), ph = H - mt - mb;
    const max = Math.max(...slots.map(sl => sl.value || 0), 0);
    // A net sensor's hours or days can be below zero: the scale then goes on under the zero line.
    const min = Math.min(...slots.map(sl => sl.value || 0), 0);
    const top = max > 0 || min === 0 ? niceCeil(max > 0 ? max : 1) : 0;
    const low = min < 0 ? -niceCeil(-min) : 0;
    const y = v => mt + ph - ((v - low) / (top - low)) * ph;
    // The zero line, and the marks above and below it (halves only where they have room).
    const base = y(0);
    const marks = [top / 2, top, low / 2, low].filter((t, i) => t !== 0 && (i % 2 || Math.abs(y(t) - base) >= 18)
      && Math.abs(y(t) - base) >= 12);
    const sw = pw / slots.length;
    const gap = sw >= 6 ? 2 : sw >= 3 ? 1 : 0;
    const bw = Math.max(sw - gap, 1);
    const parts = [];
    // The part of the cycle still to come.
    const firstFuture = slots.findIndex(sl => sl.future);
    if (firstFuture >= 0) parts.push(`<rect class="rest" x="${ml + firstFuture * sw}" y="${mt}" width="${pw - firstFuture * sw}" height="${ph}" rx="4"/>`);
    for (const t of marks) parts.push(`<line class="grid" x1="${ml}" x2="${ml + pw}" y1="${y(t)}" y2="${y(t)}"/>`);
    for (const t of [0, ...marks]) parts.push(`<text x="${ml - 8}" y="${y(t) + 4}" text-anchor="end">${esc(this._num(t))}</text>`);
    if (curve) {
      // Through the middle of each hour, day or week up to the last one recorded
      // (the current one is often not recorded yet); a gap before it counts as zero.
      let last = slots.length - 1;
      while (last > 0 && (slots[last].future || slots[last].value == null)) last--;
      const pts = slots.slice(0, last + 1).map(sl => [ml + sl.i * sw + sw / 2, y(sl.value || 0), sl.i]);
      const line = smoothPath(pts);
      if (pts.length > 1) parts.push(`<path class="under" d="${line}L${pts[pts.length - 1][0]},${base}L${pts[0][0]},${base}Z"/>`);
      parts.push(`<path class="curve" d="${line}"/>`);
      for (const [x, yy, i] of pts) parts.push(`<circle class="dot" data-i="${i}" cx="${x}" cy="${yy}" r="3.5"/>`);
    }
    for (const sl of slots) {
      if (curve || !sl.value) continue;
      const x = ml + sl.i * sw + gap / 2, yy = y(sl.value);
      // Rounded away from the zero line: at the top, or at the bottom below zero.
      const r = Math.min(4, bw / 2, Math.abs(base - yy)) * (yy < base ? 1 : -1), rx = Math.abs(r);
      parts.push(`<path class="bar${weekend && sl.weekend ? " we" : ""}" data-i="${sl.i}" d="M${x},${base}V${yy + r}Q${x},${yy} ${x + rx},${yy}H${x + bw - rx}Q${x + bw},${yy} ${x + bw},${yy + r}V${base}Z"/>`);
    }
    parts.push(`<line class="base" x1="${ml}" x2="${ml + pw}" y1="${base}" y2="${base}"/>`);
    // A few labels along the bottom.
    const every = period === "hour" ? (slots.length > 12 ? 6 : 3) : Math.max(1, Math.ceil(slots.length / 7));
    for (const sl of slots) {
      if (sl.i % every) continue;
      const label = period === "hour" ? this._time(new Date(sl.start))
        : this._date(new Date(sl.start), { day:"numeric", month:"short" });
      parts.push(`<text x="${ml + sl.i * sw + sw / 2}" y="${H - 6}" text-anchor="middle">${esc(label)}</text>`);
    }
    // Hover targets: the whole column, wider than the bar.
    for (const sl of slots) {
      parts.push(`<rect class="hit" data-i="${sl.i}" data-top="${sl.value > 0 ? y(sl.value) - (curve ? 4 : 0) : base}" x="${ml + sl.i * sw}" y="${mt}" width="${sw}" height="${ph}"/>`);
    }
    const sum = slots.reduce((a, sl) => a + (sl.value || 0), 0);
    return `<svg viewBox="0 0 ${width} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(this._chartTitle(c))}: ${esc(this._num(sum, unit))} recorded so far">${parts.join("")}</svg>`;
  }

  // ----- events -----

  // Copies to the clipboard, with a fallback for Home Assistant opened over plain http,
  // where navigator.clipboard is missing. Shows "Copied" on the button for a moment.
  async _copy(btn, text) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (_) {}
      ta.remove();
    }
    if (!btn.isConnected) return;
    clearTimeout(btn._t);
    btn.classList.toggle("done", ok);
    btn.innerHTML = ok ? `${icon("check")}<span>Copied</span>` : `<span>Couldn't copy</span>`;
    btn._t = setTimeout(() => { btn.classList.remove("done"); btn.innerHTML = icon("copy"); }, 1500);
  }

  // Copies from an icon button: a check mark for a moment, and the field's border, as in Magnolia Proxy.
  async _copyIcon(btn, text) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (_) {}
      ta.remove();
    }
    if (!btn.isConnected || !ok) return;
    const box = btn.closest(".eid");
    clearTimeout(btn._t);
    btn.innerHTML = lineIcon("check"); btn.setAttribute("aria-label", "Copied"); box?.classList.add("copied");
    btn._t = setTimeout(() => { btn.innerHTML = lineIcon("copy"); btn.setAttribute("aria-label", "Copy entity ID"); box?.classList.remove("copied"); }, 1500);
  }

  _onClick(e) {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const act = el.dataset.act, id = el.dataset.id;
    const S = this.S;
    switch (act) {
      case "menu": this.dispatchEvent(new Event("hass-toggle-menu", { bubbles:true, composed:true })); break;
      case "reload": S.loading = true; this._render(); this._load(); break;
      case "copy": this._copy(el, id); break;
      case "fold": {
        // Folding never opens anything; keep the focus on the same button.
        const key = el.dataset.key;
        toggleFolded(key);
        this._renderRail(true);
        [...this.shadowRoot.querySelectorAll('#railList [data-act="fold"]')].find(b => b.dataset.key === key)?.focus();
        break;
      }
      case "dismiss": S.error = null; this._renderDetail(); break;
      case "settings": this._go({ screen:"settings" }); break;
      case "accent": this._saveSettings({ accent_color:el.dataset.color || null }); break;
      case "settings-back": {
        const f = S.form;
        if (!f) { this._go({ screen:"home" }); break; }
        if (!f.reset_day && this._settings.reading_day) f.reset_day = this._settings.reading_day;
        f.preview = null;
        this._go({ screen:"form", id:f.meterId || f.sourceId });
        this._preview();
        break;
      }
      case "back": this._go({ screen:"home" }); break;
      case "source": this._go({ screen:"source", id }); break;
      case "meter": this._go({ screen:"meter", id }); break;
      case "add":
        S.add = { mode:"device", q:"", q2:"", deviceId:null, entityId:null };
        this._go({ screen:"add" }); break;
      case "add-mode": S.add = { mode:el.dataset.mode, q:"", q2:"", deviceId:null, entityId:null }; this._renderDetail(); break;
      case "add-device": {
        const d = S.data.devices.find(x => x.id === id);
        S.add.deviceId = id; S.add.q2 = "";
        // One energy sensor: it is the one. Several or none: the user picks.
        S.add.entityId = d && d.energy.length === 1 ? d.energy[0] : null;
        this._renderDetail(); break;
      }
      case "change-device": S.add.deviceId = null; S.add.entityId = null; this._renderDetail(); break;
      case "add-entity": S.add.entityId = id; this._renderDetail(); break;
      case "cancel-add": this._go({ screen:"home" }); break;
      case "save-source": this._saveSource(); break;
      case "change-sensor": S.picker = { q:"" }; this._renderDetail(); break;
      case "cancel-picker": S.picker = null; this._renderDetail(); break;
      case "pick-sensor": this._changeSensor(id); break;
      case "ask-remove-source": S.confirm = "source"; this._renderDetail(); break;
      case "cancel-confirm": S.confirm = null; this._renderDetail(); break;
      case "reset-ids-ask": this._resetIds(false); break;
      case "reset-ids-apply": this._resetIds(true); break;
      case "reset-ids-cancel": S.resetIds = null; this._renderDetail(); break;
      case "remove-source": this._removeSource(); break;
      case "add-meter": this._openForm(S.view.id); break;
      case "edit-meter": { const f = this._meter(id); if (f) this._openForm(f.source.id, id); break; }
      case "period":
        S.form.period = el.dataset.period; S.form.errors = {}; S.form.preview = null; this._renderDetail(); this._preview();
        if (!S.form.meterId && !S.form.objectTouched) this._defaultOid(false);
        break;
      case "oid-default": this._defaultOid(true); break;
      case "oid-copy": {
        const input = this.shadowRoot.getElementById("f-oid");
        const value = (input?.value || "").trim();
        if (value) this._copyIcon(el, `sensor.${value.replace(/^sensor\./, "")}`);
        break;
      }
      case "cancel-form": { const f = S.form; this._go(f.meterId ? { screen:"meter", id:f.meterId } : { screen:"source", id:f.sourceId }); break; }
      case "save-meter": this._saveMeter(); break;
      case "ask-delete-meter": S.confirm = "meter"; this._renderDetail(); break;
      case "delete-meter": this._deleteMeter(); break;
      case "chart-view":
        S.chart = el.dataset.view;
        saveChartView(S.chart);
        el.parentElement.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
        this._drawChart(); break;
    }
  }

  _onInput(e) {
    const t = e.target, S = this.S, root = this.shadowRoot;
    switch (t.id) {
      case "q": S.q = t.value; root.getElementById("railList").innerHTML = this._railList(); break;
      case "aq":
        S.add.q = t.value;
        root.getElementById("addList").innerHTML = S.add.mode === "entity" ? this._addEntityList() : this._deviceList(t.value);
        break;
      case "eq": S.add.q2 = t.value; root.getElementById("addList2").innerHTML = this._entityList(t.value, S.add.entityId, "add-entity"); break;
      case "pq": {
        S.picker.q = t.value;
        const s = this._source(S.view.id);
        const own = new Set((S.data.devices.find(d => d.id === s?.device_id)?.energy) || []);
        root.getElementById("pickList").innerHTML = this._entityList(t.value, s?.entity_id, "pick-sensor", own);
        break;
      }
      case "f-name": {
        const f = S.form, s = this._source(f.sourceId);
        f.name = t.value; delete f.errors.name;
        t.removeAttribute("aria-invalid"); root.getElementById("e-name")?.remove();
        root.getElementById("nameHint").textContent = `Shown as “${s?.name || ""} ${f.name || "…"}” in Home Assistant.`;
        break;
      }
      case "f-oid": {
        const f = S.form;
        const pos = t.selectionStart;
        const clean = t.value.toLowerCase().replace(/^sensor\./, "").replace(/[\s-]+/g, "_");
        if (clean !== t.value) { t.value = clean; t.setSelectionRange(pos, pos); }
        f.objectId = clean; f.objectTouched = clean !== ""; delete f.errors.object_id;
        this._refreshOid();
        break;
      }
      case "f-days": S.form[everyKey(S.form)] = t.value; delete S.form.errors[everyKey(S.form)]; this._debouncePreview(); break;
    }
  }

  _onChange(e) {
    const t = e.target, f = this.S.form;
    if (t.id === "s-color") { this._saveSettings({ accent_color:t.value }); return; }
    if (t.id === "s-weekend") { this._saveSettings({ weekend_bars:t.checked }); return; }
    if (t.id === "s-day") { this._saveSettings({ reading_day:t.value ? Number(t.value) : null }); return; }
    if (!f) return;
    if (t.id === "f-day") {
      // The first option opens the settings to set the provider's meter reading day.
      if (t.value === "settings") { this._go({ screen:"settings", from:"form" }); return; }
      f.reset_day = Number(t.value); delete f.errors.reset_day; this._preview();
    }
    if (t.id === "f-start") { f.start_date = t.value; this._preview(); }
    if (t.id === "f-backfill") f.backfill = t.checked;
    if (t.id === "f-resets") f.source_resets = t.checked;
    // These change which fields show: the page is drawn again, with the focus kept.
    if (t.id === "f-net" || t.id === "f-delta" || t.id === "f-unit") {
      if (t.id === "f-net") f.source_net = t.checked;
      else if (t.id === "f-delta") f.source_delta = t.checked;
      else { delete f.errors[everyKey(f)]; f.every_unit = t.value; this._preview(); }
      this._renderDetail(true);
      this.shadowRoot.getElementById(t.id)?.focus({ preventScroll:true });
    }
  }

  _refreshOid() {
    const f = this.S.form;
    const box = this.shadowRoot.getElementById("oidErr");
    if (box) box.innerHTML = this._oidErr();
    const bad = !!(f.errors.object_id || this._checkOid(f.objectId));
    const eid = this.shadowRoot.querySelector(".eid");
    if (eid) bad ? eid.setAttribute("aria-invalid", "true") : eid.removeAttribute("aria-invalid");
  }

  _debouncePreview() {
    clearTimeout(this._pt);
    this._pt = setTimeout(() => this._preview(), 350);
  }

  async _changeSensor(entityId) {
    const s = this._source(this.S.view.id);
    if (!s || entityId === s.entity_id) { this.S.picker = null; this._renderDetail(); return; }
    const res = await this._run(() => this._api("PATCH", `magnolia_energy/sources/${s.id}`, { entity_id:entityId }));
    if (!res) return;
    this.S.picker = null;
    await this._load();
  }

  async _removeSource() {
    const id = this.S.view.id;
    const res = await this._run(() => this._api("DELETE", `magnolia_energy/sources/${id}`));
    if (!res) return;
    await this._load();
    this._go({ screen:"home" });
  }

  async _deleteMeter() {
    const f = this.S.form;
    const res = await this._run(() => this._api("DELETE", `magnolia_energy/meters/${f.meterId}`));
    if (!res) return;
    await this._load();
    this._go({ screen:"source", id:f.sourceId });
  }
}

customElements.define("magnolia-energy-panel", MagnoliaEnergyPanel);
