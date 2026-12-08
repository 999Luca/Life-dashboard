export const HOME = { name: 'Unterwilflingen', lat: 48.94, lon: 10.34 }

export interface Weather {
  fetchedAt: string
  current: { temp: number; feels: number; code: number; wind: number; isDay: boolean }
  hourly: { time: string; temp: number; pop: number; code: number }[]
  daily: { date: string; code: number; max: number; min: number; pop: number; sunrise: string; sunset: string }[]
}

export async function fetchWeather(): Promise<Weather> {
  const p = new URLSearchParams({
    latitude: String(HOME.lat),
    longitude: String(HOME.lon),
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
    hourly: 'temperature_2m,precipitation_probability,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
    timezone: 'Europe/Berlin',
    forecast_days: '7',
  })
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${p}`)
  if (!res.ok) throw new Error(`Open-Meteo antwortet mit ${res.status}`)
  const j = await res.json()
  return {
    fetchedAt: new Date().toISOString(),
    current: { temp: j.current.temperature_2m, feels: j.current.apparent_temperature, code: j.current.weather_code, wind: j.current.wind_speed_10m, isDay: !!j.current.is_day },
    hourly: j.hourly.time.map((t: string, i: number) => ({ time: t, temp: j.hourly.temperature_2m[i], pop: j.hourly.precipitation_probability[i] ?? 0, code: j.hourly.weather_code[i] })),
    daily: j.daily.time.map((t: string, i: number) => ({
      date: t,
      code: j.daily.weather_code[i],
      max: j.daily.temperature_2m_max[i],
      min: j.daily.temperature_2m_min[i],
      pop: j.daily.precipitation_probability_max[i] ?? 0,
      sunrise: j.daily.sunrise[i],
      sunset: j.daily.sunset[i],
    })),
  }
}

export function weatherLabel(code: number): { label: string; icon: string } {
  if (code === 0) return { label: 'Klar', icon: 'Sun' }
  if (code <= 2) return { label: 'Leicht bewölkt', icon: 'CloudSun' }
  if (code === 3) return { label: 'Bedeckt', icon: 'Cloud' }
  if (code <= 48) return { label: 'Nebel', icon: 'CloudFog' }
  if (code <= 57) return { label: 'Nieselregen', icon: 'CloudDrizzle' }
  if (code <= 67) return { label: 'Regen', icon: 'CloudRain' }
  if (code <= 77) return { label: 'Schnee', icon: 'CloudSnow' }
  if (code <= 82) return { label: 'Schauer', icon: 'CloudRainWind' }
  if (code <= 86) return { label: 'Schneeschauer', icon: 'CloudSnow' }
  return { label: 'Gewitter', icon: 'CloudLightning' }
}
