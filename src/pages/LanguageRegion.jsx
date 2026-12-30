import { useMemo, useState } from 'react';

const STORAGE_KEY = 'konnet_language_region';
const regions = [
  { code: 'NG', name: 'Nigeria', locale: 'en-NG', currency: 'NGN', currencyName: 'Nigerian naira' },
  { code: 'GB', name: 'United Kingdom', locale: 'en-GB', currency: 'GBP', currencyName: 'British pound' },
  { code: 'US', name: 'United States', locale: 'en-US', currency: 'USD', currencyName: 'US dollar' },
  { code: 'GH', name: 'Ghana', locale: 'en-GH', currency: 'GHS', currencyName: 'Ghanaian cedi' },
  { code: 'CA', name: 'Canada', locale: 'en-CA', currency: 'CAD', currencyName: 'Canadian dollar' },
];

const readSettings = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      region: regions.some((item) => item.code === saved.region) ? saved.region : 'NG',
      dateFormat: ['regional', 'dmy', 'mdy', 'ymd'].includes(saved.dateFormat) ? saved.dateFormat : 'regional',
      timeFormat: ['12', '24'].includes(saved.timeFormat) ? saved.timeFormat : '12',
    };
  } catch {
    return { region: 'NG', dateFormat: 'regional', timeFormat: '12' };
  }
};

export default function LanguageRegion({ goBack, navigate }) {
  const [settings, setSettings] = useState(readSettings);
  const region = regions.find((item) => item.code === settings.region) || regions[0];

  const update = (key, value) => {
    setSettings((previous) => {
      const next = { ...previous, [key]: value };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const examples = useMemo(() => {
    const sample = new Date(2026, 11, 25, 9, 18);
    const dateOptions = settings.dateFormat === 'dmy'
      ? { day: '2-digit', month: '2-digit', year: 'numeric' }
      : settings.dateFormat === 'mdy'
        ? { month: '2-digit', day: '2-digit', year: 'numeric' }
        : settings.dateFormat === 'ymd'
          ? { year: 'numeric', month: '2-digit', day: '2-digit' }
          : { dateStyle: 'long' };
    const date = settings.dateFormat === 'regional'
      ? new Intl.DateTimeFormat(region.locale, dateOptions).format(sample)
      : new Intl.DateTimeFormat('en-GB', dateOptions).format(sample);
    const time = new Intl.DateTimeFormat(region.locale, {
      hour: 'numeric', minute: '2-digit', hour12: settings.timeFormat === '12',
    }).format(sample);
    const currency = new Intl.NumberFormat(region.locale, {
      style: 'currency', currency: region.currency, maximumFractionDigits: 2,
    }).format(12500);
    return { date, time, currency };
  }, [region, settings.dateFormat, settings.timeFormat]);

  const selectClass = 'mt-2 w-full rounded-xl border border-[#E7DED7] bg-white px-3 py-3 text-sm text-[#292524] outline-none focus:border-[#F97316] dark:border-white/10 dark:bg-[#191919] dark:text-white';
  const cardClass = 'rounded-2xl border border-[#F1E7DF] bg-white p-4 dark:border-white/10 dark:bg-[#111111]';

  return (
    <div className="min-h-[100dvh] bg-white pb-10 dark:bg-black">
      <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#F1E7DF] bg-white/95 px-4 py-4 pt-[calc(1rem+env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-[#111111]/95">
        <button type="button" onClick={goBack || (() => navigate('settings'))} aria-label="Go back" className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1E6] text-[#F97316] dark:bg-[#292524] dark:text-white"><span className="text-xl">‹</span></button>
        <div><h1 className="font-poppins text-lg font-bold text-[#1C1917] dark:text-white">Language and region</h1><p className="text-xs text-slate-500 dark:text-slate-400">Set your regional preferences</p></div>
      </header>

      <div className="mx-auto max-w-xl space-y-5 px-4 pt-6">
        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Language</h2>
          <div className={cardClass}>
            <label className="block text-sm font-semibold text-slate-800 dark:text-white" htmlFor="konnet-language">App language</label>
            <select id="konnet-language" value="en" disabled className={selectClass}>
              <option value="en">English</option>
            </select>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">English is currently the available interface language. More languages will be added when full translations are ready.</p>
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Region</h2>
          <div className={cardClass}>
            <label className="block text-sm font-semibold text-slate-800 dark:text-white" htmlFor="konnet-region">Your region</label>
            <select id="konnet-region" value={settings.region} onChange={(event) => update('region', event.target.value)} className={selectClass}>
              {regions.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Currency: {region.currency} · {region.currencyName}</p>
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Date and time</h2>
          <div className={cardClass + ' space-y-4'}>
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-white" htmlFor="konnet-date-format">Date format</label>
              <select id="konnet-date-format" value={settings.dateFormat} onChange={(event) => update('dateFormat', event.target.value)} className={selectClass}>
                <option value="regional">Regional default</option>
                <option value="dmy">DD/MM/YYYY</option>
                <option value="mdy">MM/DD/YYYY</option>
                <option value="ymd">YYYY-MM-DD</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-white" htmlFor="konnet-time-format">Time format</label>
              <select id="konnet-time-format" value={settings.timeFormat} onChange={(event) => update('timeFormat', event.target.value)} className={selectClass}>
                <option value="12">12-hour (9:18 AM)</option>
                <option value="24">24-hour (09:18)</option>
              </select>
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[.12em] text-[#78716C]">Preview</h2>
          <div className={cardClass}>
            <p className="text-xs text-slate-500 dark:text-slate-400">Your selected regional formats</p>
            <div className="mt-3 grid grid-cols-1 gap-3">
              <div><p className="text-xs text-slate-500 dark:text-slate-400">Date</p><p className="mt-1 text-sm font-semibold text-slate-800 dark:text-white">{examples.date}</p></div>
              <div><p className="text-xs text-slate-500 dark:text-slate-400">Time</p><p className="mt-1 text-sm font-semibold text-slate-800 dark:text-white">{examples.time}</p></div>
              <div><p className="text-xs text-slate-500 dark:text-slate-400">Currency example</p><p className="mt-1 text-sm font-semibold text-slate-800 dark:text-white">{examples.currency}</p></div>
            </div>
            <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">Your choices are saved on this device. They currently control these regional preferences and previews; they do not yet translate dates, prices, or text across every screen.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
