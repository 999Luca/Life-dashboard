import { RefreshCw, Wind } from 'lucide-react'
import { CardHeader, GlassCard, SourceBadge } from '@/components/ui/Glass'
import { Icon } from '@/components/ui/Icon'
import { useWeather } from '@/hooks/useWeather'
import { HOME, weatherLabel } from '@/lib/weather'
import { fmtWeekday, relTime } from '@/lib/format'

export function WeatherCard({ delay = 0, days = 5 }: { delay?: number; days?: number }) {
  const { data, error, loading, reload } = useWeather()
  const c = data?.current
  const now = new Date()
  const nextHours = data?.hourly.filter((h) => new Date(h.time) >= new Date(now.getTime() - 3600e3)).slice(0, 8) ?? []
  return (
    <GlassCard delay={delay}>
      <CardHeader
        title={HOME.name}
        subtitle={<SourceBadge source="Open-Meteo" at={data ? relTime(data.fetchedAt) : undefined} error={error} live={!!data && !error} />}
        right={
          <button onClick={() => void reload()} className="text-muted grid size-8 place-items-center rounded-full hover:bg-white/10" title="Aktualisieren">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        }
      />
      {!data ? (
        <div className="text-muted py-4 text-sm">{error ?? 'Wetter wird geladen …'}</div>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <Icon name={c!.isDay ? weatherLabel(c!.code).icon : c!.code <= 2 ? 'Moon' : weatherLabel(c!.code).icon} size={44} className="text-amber-300 drop-shadow-[0_0_12px_rgb(251_191_36/0.6)]" />
            <div>
              <div className="font-display text-4xl font-semibold tabular">{Math.round(c!.temp)}°</div>
              <div className="text-muted text-xs">
                {weatherLabel(c!.code).label} · gefühlt {Math.round(c!.feels)}° · <Wind size={11} className="inline" /> {Math.round(c!.wind)} km/h
              </div>
            </div>
          </div>
          <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto">
            {nextHours.map((h) => (
              <div key={h.time} className="flex min-w-10 flex-col items-center gap-1 text-xs">
                <span className="text-muted">{h.time.slice(11, 13)}h</span>
                <Icon name={weatherLabel(h.code).icon} size={16} />
                <span className="tabular font-medium">{Math.round(h.temp)}°</span>
                {h.pop >= 30 && <span className="text-[10px] text-sky-400">{h.pop}%</span>}
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-1.5 border-t border-hairline pt-3">
            {data.daily.slice(0, days).map((d, i) => (
              <div key={d.date} className="flex items-center gap-3 text-sm">
                <span className="w-10 text-xs font-medium">{i === 0 ? 'Heute' : fmtWeekday(d.date)}</span>
                <Icon name={weatherLabel(d.code).icon} size={16} className="text-muted" />
                <span className="w-9 text-[11px] text-sky-400">{d.pop >= 20 ? `${d.pop}%` : ''}</span>
                <span className="text-muted tabular ml-auto text-xs">{Math.round(d.min)}°</span>
                <div className="h-1.5 w-16 rounded-full bg-gradient-to-r from-sky-400 to-amber-300 opacity-70" />
                <span className="tabular w-7 text-right text-xs font-medium">{Math.round(d.max)}°</span>
              </div>
            ))}
          </div>
        </>
      )}
    </GlassCard>
  )
}
