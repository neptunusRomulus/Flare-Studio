/** Replace one comma-separated token while keeping the rest of a composite item value. */
export function setPowerToken(value: string, index: number, token: string): string {
  const parts = value.split(',');
  while (parts.length <= index) parts.push('');
  parts[index] = token;
  return parts.join(',');
}
