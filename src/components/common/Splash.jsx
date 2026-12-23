import { useEffect, useState } from 'react';

export default function Splash({ onFinish }) {
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFadeOut(true);
      window.setTimeout(onFinish, 420);
    }, 1900);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <div className={`konnet-splash${fadeOut ? ' konnet-splash--out' : ''}`} role="status" aria-label="Loading Konnet">
      <div className="konnet-splash__brand">
        <img className="konnet-splash__mark" src="/konnet-network-mark.svg" alt="Konnet Connected K" />
        <span className="konnet-splash__wordmark">KONNET</span>
      </div>
      <span className="konnet-splash__tagline">Closer, through connection.</span>
      <div className="konnet-splash__loader" aria-hidden="true"><span /></div>
      <style>{`
        .konnet-splash{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;overflow:hidden;background:radial-gradient(ellipse at 50% 43%,rgba(255,77,85,.13),transparent 42%),#101014;color:#fff;opacity:1;transition:opacity .42s ease}
        .konnet-splash:before{content:"";position:absolute;width:280px;height:280px;border-radius:50%;background:rgba(255,77,85,.12);filter:blur(80px);animation:konnetGlow 2.8s ease-in-out infinite}
        .konnet-splash--out{opacity:0;pointer-events:none}
        .konnet-splash__brand{position:relative;display:flex;align-items:center;gap:13px;animation:konnetReveal .8s cubic-bezier(.2,.8,.2,1) both}
        .konnet-splash__mark{width:76px;height:76px;object-fit:contain;filter:drop-shadow(0 0 22px rgba(255,77,85,.25))}
        .konnet-splash__wordmark{font:800 30px/1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:.16em;background:linear-gradient(100deg,#FF9A4D,#FF555D 58%,#E94482);-webkit-background-clip:text;background-clip:text;color:transparent}
        .konnet-splash__tagline{position:relative;color:rgba(255,255,255,.56);font:500 12px/1.4 system-ui,sans-serif;letter-spacing:.09em;animation:konnetReveal .8s .16s both}
        .konnet-splash__loader{position:relative;width:88px;height:3px;margin-top:25px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
        .konnet-splash__loader span{display:block;width:38%;height:100%;border-radius:99px;background:linear-gradient(90deg,#FF9A4D,#E94482);animation:konnetProgress 1.25s ease-in-out infinite}
        @keyframes konnetReveal{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}
        @keyframes konnetGlow{0%,100%{opacity:.55;transform:scale(.88)}50%{opacity:1;transform:scale(1.08)}}
        @keyframes konnetProgress{from{transform:translateX(-110%)}to{transform:translateX(280%)}}
        @media(prefers-reduced-motion:reduce){.konnet-splash:before,.konnet-splash__brand,.konnet-splash__tagline,.konnet-splash__loader span{animation:none}}
      `}</style>
    </div>
  );
}
