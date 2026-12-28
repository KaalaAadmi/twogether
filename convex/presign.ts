// AWS SigV4 query-string signing, enough for Cloudflare R2 (S3 API). Pure: no env, no clock. Checked by scripts/presign.check.ts.
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const hmac = async (key: ArrayBuffer | string, msg: string) =>
  crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(msg));
const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export async function presign(a: {
  method: 'GET' | 'PUT' | 'DELETE'; host: string; path: string; accessKey: string; secret: string; region: string; at: Date; expires: number;
}): Promise<string> {
  const stamp = a.at.toISOString().replace(/[-:]|\.\d{3}/g, ''); // 20130524T000000Z
  const day = stamp.slice(0, 8);
  const scope = `${day}/${a.region}/s3/aws4_request`;
  const q: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${a.accessKey}/${scope}`,
    'X-Amz-Date': stamp, 'X-Amz-Expires': String(a.expires), 'X-Amz-SignedHeaders': 'host',
  };
  const query = Object.keys(q).sort().map((k) => `${rfc3986(k)}=${rfc3986(q[k])}`).join('&');
  const path = a.path.split('/').map(rfc3986).join('/');
  const canonical = [a.method, path, query, `host:${a.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, hex(await crypto.subtle.digest('SHA-256', enc.encode(canonical)))].join('\n');
  let k = await hmac(`AWS4${a.secret}`, day);
  for (const part of [a.region, 's3', 'aws4_request']) k = await hmac(k, part);
  return `https://${a.host}${path}?${query}&X-Amz-Signature=${hex(await hmac(k, toSign))}`;
}
