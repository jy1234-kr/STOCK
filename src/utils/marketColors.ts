import { ColorScheme } from '../types';

export function getMarketPalette(scheme: ColorScheme, dark: boolean) {
  if (scheme === 'kr') {
    return {
      upHex: dark ? '#F87171' : '#DC2626',
      upFill: dark ? '#EF4444' : '#DC2626',
      upBg: dark ? 'rgba(239,68,68,0.16)' : 'rgba(220,38,38,0.09)',
      upTextClass: 'text-red-600 dark:text-red-400',
      upBgClass: 'bg-red-600 hover:bg-red-700 text-white',
      upTintClass: 'bg-red-500/10 text-red-700 dark:text-red-300',
      downHex: dark ? '#60A5FA' : '#2563EB',
      downFill: dark ? '#3B82F6' : '#2563EB',
      downBg: dark ? 'rgba(59,130,246,0.16)' : 'rgba(37,99,235,0.09)',
      downTextClass: 'text-blue-600 dark:text-blue-400',
      downBgClass: 'bg-blue-600 hover:bg-blue-700 text-white',
      downTintClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
      flatTextClass: 'text-slate-600 dark:text-slate-400',
    };
  }
  return {
    upHex: dark ? '#34D399' : '#059669',
    upFill: dark ? '#10B981' : '#059669',
    upBg: dark ? 'rgba(16,185,129,0.16)' : 'rgba(5,150,105,0.09)',
    upTextClass: 'text-emerald-600 dark:text-emerald-400',
    upBgClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    upTintClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    downHex: dark ? '#F87171' : '#DC2626',
    downFill: dark ? '#EF4444' : '#DC2626',
    downBg: dark ? 'rgba(239,68,68,0.16)' : 'rgba(220,38,38,0.09)',
    downTextClass: 'text-red-600 dark:text-red-400',
    downBgClass: 'bg-red-600 hover:bg-red-700 text-white',
    downTintClass: 'bg-red-500/10 text-red-700 dark:text-red-300',
    flatTextClass: 'text-slate-600 dark:text-slate-400',
  };
}
