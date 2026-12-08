import {
  ArrowLeftRight, Briefcase, CircleDashed, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudRainWind, CloudSnow, CloudSun,
  Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HeartPulse, Home, PartyPopper, PiggyBank, ShieldCheck, ShoppingBag, ShoppingBasket,
  Smartphone, Sun, TrendingUp, Tv, UtensilsCrossed, Moon, type LucideIcon, type LucideProps,
} from 'lucide-react'

const MAP: Record<string, LucideIcon> = {
  ArrowLeftRight, Briefcase, CircleDashed, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudRainWind, CloudSnow, CloudSun,
  Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HeartPulse, Home, PartyPopper, PiggyBank, ShieldCheck, ShoppingBag, ShoppingBasket,
  Smartphone, Sun, TrendingUp, Tv, UtensilsCrossed, Moon,
}

export const ICON_NAMES = Object.keys(MAP)

export function Icon({ name, ...p }: { name: string } & LucideProps) {
  const C = MAP[name] ?? CircleDashed
  return <C {...p} />
}
