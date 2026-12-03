export interface GwacheonWeather {
  temperature: number; // 섭씨 기온
  apparentTemperature: number; // 체감온도
  precipitation: number; // 강수량 (mm)
  weatherCode: number;
  windSpeed: number; // 풍속 (km/h)
  isRaining: boolean;
  isSnowing: boolean;
  isExtremeCold: boolean; // 체감 영하 1도 이하 또는 강한 칼바람
  isCold: boolean; // 체감 8도 이하 쌀쌀함
  weatherLabel: string;
  weatherIcon: string;
  fetchedAt: number;
}

const CACHE_KEY = 'lunch_cup_weather_cache';
const CACHE_EXPIRY_MS = 30 * 60 * 1000; // 30분 캐시

// 37.4292° N, 126.9876° E (과천 지식정보타운 좌표)
const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=37.4292&longitude=126.9876&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=Asia%2FTokyo';

function getFallbackWinterWeather(): GwacheonWeather {
  const month = new Date().getMonth() + 1; // 1 ~ 12
  const isWinter = month === 12 || month === 1 || month === 2;
  const isSummer = month >= 6 && month <= 8;

  const temp = isWinter ? -2.0 : isSummer ? 28.0 : 14.0;
  const apparent = isWinter ? -5.0 : isSummer ? 30.0 : 12.0;

  return {
    temperature: temp,
    apparentTemperature: apparent,
    precipitation: 0,
    weatherCode: isWinter ? 1 : 0,
    windSpeed: isWinter ? 14 : 7,
    isRaining: false,
    isSnowing: false,
    isExtremeCold: isWinter,
    isCold: isWinter || month === 11 || month === 3,
    weatherLabel: isWinter ? '겨울 쌀쌀함' : isSummer ? '맑고 더움' : '온화한 날씨',
    weatherIcon: isWinter ? '❄️' : isSummer ? '☀️' : '🌤️',
    fetchedAt: Date.now(),
  };
}

function parseWeatherCode(code: number): { label: string; icon: string; isRain: boolean; isSnow: boolean } {
  if (code === 0) return { label: '맑음', icon: '☀️', isRain: false, isSnow: false };
  if (code === 1 || code === 2) return { label: '구름 조금', icon: '🌤️', isRain: false, isSnow: false };
  if (code === 3) return { label: '흐림', icon: '☁️', isRain: false, isSnow: false };
  if (code >= 51 && code <= 67) return { label: '비 내림', icon: '🌧️', isRain: true, isSnow: false };
  if (code >= 71 && code <= 77) return { label: '눈 내림', icon: '❄️', isRain: false, isSnow: true };
  if (code >= 80 && code <= 82) return { label: '소나기', icon: '🌦️', isRain: true, isSnow: false };
  if (code >= 85 && code <= 86) return { label: '눈발', icon: '🌨️', isRain: false, isSnow: true };
  if (code >= 95) return { label: '천둥번개', icon: '⛈️', isRain: true, isSnow: false };
  return { label: '구름 많음', icon: '⛅', isRain: false, isSnow: false };
}

export async function getGwacheonWeather(): Promise<GwacheonWeather> {
  // 1. Check local storage cache
  if (typeof window !== 'undefined') {
    try {
      const cachedStr = localStorage.getItem(CACHE_KEY);
      if (cachedStr) {
        const cached = JSON.parse(cachedStr) as GwacheonWeather;
        if (Date.now() - cached.fetchedAt < CACHE_EXPIRY_MS) {
          return cached;
        }
      }
    } catch {
      // ignore
    }
  }

  // 2. Fetch from Open-Meteo
  try {
    const res = await fetch(OPEN_METEO_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('Weather API error');
    const data = await res.json();

    const current = data.current;
    const temp = Math.round((current.temperature_2m ?? 0) * 10) / 10;
    const apparent = Math.round((current.apparent_temperature ?? temp) * 10) / 10;
    const precip = current.precipitation ?? 0;
    const code = current.weather_code ?? 0;
    const wind = current.wind_speed_10m ?? 0;

    const parsed = parseWeatherCode(code);
    const isRaining = parsed.isRain || precip > 0.2;
    const isSnowing = parsed.isSnow;
    const isExtremeCold = apparent <= -1.0 || (apparent <= 1.5 && wind >= 15);
    const isCold = apparent <= 8.0;

    const result: GwacheonWeather = {
      temperature: temp,
      apparentTemperature: apparent,
      precipitation: precip,
      weatherCode: code,
      windSpeed: wind,
      isRaining,
      isSnowing,
      isExtremeCold,
      isCold,
      weatherLabel: isSnowing ? '눈 내림' : isRaining ? '비 내림' : isExtremeCold ? '칼바람 한파' : parsed.label,
      weatherIcon: isSnowing ? '❄️' : isRaining ? '🌧️' : isExtremeCold ? '🥶' : parsed.icon,
      fetchedAt: Date.now(),
    };

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(result));
      } catch {
        // ignore
      }
    }

    return result;
  } catch (error) {
    console.warn('[Weather] Open-Meteo fetch failed, using fallback:', error);
    return getFallbackWinterWeather();
  }
}
