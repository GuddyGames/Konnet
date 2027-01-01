import { useEffect, useState } from 'react';
import Loader from './Loader';

export default function Splash({ onFinish }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const fade = setTimeout(() => setOut(true), 1300);
    const done = setTimeout(onFinish, 1650);
    return () => { clearTimeout(fade); clearTimeout(done); };
  }, [onFinish]);
  return <div className={out ? 'kx-splash is-out' : 'kx-splash'}><Loader isLoading tagline /></div>;
}
