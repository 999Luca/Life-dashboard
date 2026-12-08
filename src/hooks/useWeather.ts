import { useEffect, useState } from 'react'
import { fetchWeather, type Weather } from '@/lib/weather'

const KEY = 'glassy-weather'
const TTL = 30 * 60 * 1000

export function useWeather() {
  const [data, setData] = useState<Weather | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null')
    } catch {
      return null
    }
  })
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const w = await fetchWeather()
      setData(w)
      setError(null)
      localStorage.setItem(KEY, JSON.stringify(w))
    } catch (e) {
      setError((e as Error).message || 'Wetter nicht erreichbar')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const stale = !data || Date.now() - new Date(data.fetchedAt).getTime() > TTL
    if (stale) void load()
    const t = setInterval(() => void load(), TTL)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { data, error, loading, reload: load }
}
