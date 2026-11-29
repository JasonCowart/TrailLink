// NWS gridpoint data: which fields exist, units, interval format, and size.
const p = await fetch('https://api.weather.gov/points/30.3328,-95.4809', { headers: { 'user-agent': 'TrailLink check' } }).then(r => r.json());
const url = p.properties.forecastGridData;
const r = await fetch(url, { headers: { 'user-agent': 'TrailLink check', accept: 'application/geo+json' } });
const txt = await r.text(); const g = JSON.parse(txt).properties;
console.log('size', txt.length, 'gzip?', r.headers.get('content-encoding'));
for (const k of ['temperature', 'dewpoint', 'apparentTemperature', 'relativeHumidity', 'skyCover', 'probabilityOfPrecipitation', 'quantitativePrecipitation', 'snowfallAmount', 'windSpeed', 'windGust', 'windDirection', 'pressure', 'probabilityOfThunder'])
  console.log(k, g[k] ? `${g[k].uom} n=${g[k].values.length} first=${JSON.stringify(g[k].values[0])} last=${g[k].values.at(-1)?.validTime}` : 'MISSING');
