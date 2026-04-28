const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

export function formatBytes(bytes: number): string {
  if (bytes < 0) {
    throw new Error('formatBytes: input must be non-negative');
  }
  if (bytes === 0) return '0 B';
  let unitIndex = 0;
  let value = bytes;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) {
    return `${Math.round(value)} ${UNITS[unitIndex]}`;
  }
  let decimals: number;
  if (value >= 100) decimals = 0;
  else if (value >= 10) decimals = 1;
  else decimals = 2;
  return `${value.toFixed(decimals)} ${UNITS[unitIndex]}`;
}
