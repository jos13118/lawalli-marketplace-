export interface CountryDef {
  code: string;
  name: string;
  dial: string;
  currency?: string;
  region: 'West Africa' | 'East Africa' | 'Southern Africa' | 'North America' | 'Europe' | 'South America' | 'Asia' | 'Oceania' | 'Middle East';
}

/** Countries offered in the signup / checkout selectors (ISO-3166-1). */
export const COUNTRIES: CountryDef[] = [
  { code: 'SL', name: 'Sierra Leone', dial: '+232', currency: 'SLE', region: 'West Africa' },
  { code: 'NG', name: 'Nigeria', dial: '+234', currency: 'NGN', region: 'West Africa' },
  { code: 'GH', name: 'Ghana', dial: '+233', currency: 'GHS', region: 'West Africa' },
  { code: 'CI', name: "Côte d'Ivoire", dial: '+225', currency: 'XOF', region: 'West Africa' },
  { code: 'SN', name: 'Senegal', dial: '+221', currency: 'XOF', region: 'West Africa' },
  { code: 'LR', name: 'Liberia', dial: '+231', currency: 'USD', region: 'West Africa' },
  { code: 'GM', name: 'Gambia', dial: '+220', currency: 'GMD', region: 'West Africa' },
  { code: 'ML', name: 'Mali', dial: '+223', currency: 'XOF', region: 'West Africa' },
  { code: 'BF', name: 'Burkina Faso', dial: '+226', currency: 'XOF', region: 'West Africa' },
  { code: 'TG', name: 'Togo', dial: '+228', currency: 'XOF', region: 'West Africa' },
  { code: 'BJ', name: 'Benin', dial: '+229', currency: 'XOF', region: 'West Africa' },
  { code: 'GW', name: 'Guinea-Bissau', dial: '+245', currency: 'XOF', region: 'West Africa' },
  { code: 'GN', name: 'Guinea', dial: '+224', currency: 'GNF', region: 'West Africa' },
  { code: 'MR', name: 'Mauritania', dial: '+222', currency: 'MRU', region: 'West Africa' },
  { code: 'KE', name: 'Kenya', dial: '+254', currency: 'KES', region: 'East Africa' },
  { code: 'UG', name: 'Uganda', dial: '+256', currency: 'UGX', region: 'East Africa' },
  { code: 'TZ', name: 'Tanzania', dial: '+255', currency: 'TZS', region: 'East Africa' },
  { code: 'RW', name: 'Rwanda', dial: '+250', currency: 'RWF', region: 'East Africa' },
  { code: 'ET', name: 'Ethiopia', dial: '+251', currency: 'ETB', region: 'East Africa' },
  { code: 'ZA', name: 'South Africa', dial: '+27', currency: 'ZAR', region: 'Southern Africa' },
  { code: 'ZM', name: 'Zambia', dial: '+260', currency: 'ZMW', region: 'Southern Africa' },
  { code: 'ZW', name: 'Zimbabwe', dial: '+263', currency: 'ZWG', region: 'Southern Africa' },
  { code: 'BW', name: 'Botswana', dial: '+267', currency: 'BWP', region: 'Southern Africa' },
  { code: 'MW', name: 'Malawi', dial: '+265', currency: 'MWK', region: 'Southern Africa' },
  { code: 'US', name: 'United States', dial: '+1', currency: 'USD', region: 'North America' },
  { code: 'CA', name: 'Canada', dial: '+1', currency: 'CAD', region: 'North America' },
  { code: 'MX', name: 'Mexico', dial: '+52', currency: 'MXN', region: 'North America' },
  { code: 'GB', name: 'United Kingdom', dial: '+44', currency: 'GBP', region: 'Europe' },
  { code: 'IE', name: 'Ireland', dial: '+353', currency: 'EUR', region: 'Europe' },
  { code: 'FR', name: 'France', dial: '+33', currency: 'EUR', region: 'Europe' },
  { code: 'DE', name: 'Germany', dial: '+49', currency: 'EUR', region: 'Europe' },
  { code: 'ES', name: 'Spain', dial: '+34', currency: 'EUR', region: 'Europe' },
  { code: 'IT', name: 'Italy', dial: '+39', currency: 'EUR', region: 'Europe' },
  { code: 'PT', name: 'Portugal', dial: '+351', currency: 'EUR', region: 'Europe' },
  { code: 'NL', name: 'Netherlands', dial: '+31', currency: 'EUR', region: 'Europe' },
  { code: 'BE', name: 'Belgium', dial: '+32', currency: 'EUR', region: 'Europe' },
  { code: 'SE', name: 'Sweden', dial: '+46', currency: 'SEK', region: 'Europe' },
  { code: 'PL', name: 'Poland', dial: '+48', currency: 'PLN', region: 'Europe' },
  { code: 'BR', name: 'Brazil', dial: '+55', currency: 'BRL', region: 'South America' },
  { code: 'AR', name: 'Argentina', dial: '+54', currency: 'ARS', region: 'South America' },
  { code: 'CO', name: 'Colombia', dial: '+57', currency: 'COP', region: 'South America' },
  { code: 'IN', name: 'India', dial: '+91', currency: 'INR', region: 'Asia' },
  { code: 'PK', name: 'Pakistan', dial: '+92', currency: 'PKR', region: 'Asia' },
  { code: 'PH', name: 'Philippines', dial: '+63', currency: 'PHP', region: 'Asia' },
  { code: 'ID', name: 'Indonesia', dial: '+62', currency: 'IDR', region: 'Asia' },
  { code: 'JP', name: 'Japan', dial: '+81', currency: 'JPY', region: 'Asia' },
  { code: 'SG', name: 'Singapore', dial: '+65', currency: 'SGD', region: 'Asia' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', currency: 'AED', region: 'Middle East' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966', currency: 'SAR', region: 'Middle East' },
  { code: 'AU', name: 'Australia', dial: '+61', currency: 'AUD', region: 'Oceania' },
  { code: 'NZ', name: 'New Zealand', dial: '+64', currency: 'NZD', region: 'Oceania' },
];

export function countryName(code?: string | null): string {
  if (!code) return '';
  return COUNTRIES.find((c) => c.code === code.toUpperCase())?.name ?? code.toUpperCase();
}

export function countryFlag(code?: string | null): string {
  if (!code || code.length !== 2) return '🌍';
  return code
    .toUpperCase()
    .split('')
    .map((ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)))
    .join('');
}

export function detectCountry(): string | null {
  try {
    return new Intl.Locale(navigator.language).region ?? null;
  } catch {
    return null;
  }
}
