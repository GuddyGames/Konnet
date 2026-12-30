export default function Loader({ isLoading }) {
  if (!isLoading) return null;

  return (
    <div className="konnet-loading-screen" role="status" aria-label="Loading Konnet">
      <div className="konnet-loading-brand">
        <img src="/konnet-network-mark.svg" alt="Konnet Connected K" />
        <span>KONNET</span>
      </div>
      <span className="konnet-loading-caption">Closer, through connection.</span>
      <div className="konnet-loading-track" aria-hidden="true"><span /></div>
      <style>{`
        .konnet-loading-screen{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:radial-gradient(ellipse at 50% 42%,rgba(255,77,85,.12),transparent 44%),#101014;color:white}
        .konnet-loading-brand{display:flex;align-items:center;gap:12px;animation:konnetLoaderIn .7s ease both}
        .konnet-loading-brand img{width:66px;height:66px;filter:drop-shadow(0 0 18px rgba(255,77,85,.25))}
        .konnet-loading-brand span{font:800 27px/1 system-ui,sans-serif;letter-spacing:.15em;background:linear-gradient(100deg,#FF9A4D,#FF555D 58%,#E94482);-webkit-background-clip:text;background-clip:text;color:transparent}
        .konnet-loading-caption{font:500 11px system-ui,sans-serif;letter-spacing:.08em;color:rgba(255,255,255,.5)}
        .konnet-loading-track{width:82px;height:3px;margin-top:22px;border-radius:99px;overflow:hidden;background:rgba(255,255,255,.13)}
        .konnet-loading-track span{display:block;width:38%;height:100%;background:linear-gradient(90deg,#FF9A4D,#E94482);animation:konnetLoaderProgress 1.2s ease-in-out infinite}
        @keyframes konnetLoaderIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        @keyframes konnetLoaderProgress{from{transform:translateX(-110%)}to{transform:translateX(280%)}}
        @media(prefers-reduced-motion:reduce){.konnet-loading-brand,.konnet-loading-track span{animation:none}}
      `}</style>
    </div>
  );
}
