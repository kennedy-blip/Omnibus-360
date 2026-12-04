import { NextResponse } from 'next/server';
export const revalidate = 3600;
export async function GET() {
  const headers: HeadersInit = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const response = await fetch('https://api.github.com/repos/kennedy-blip/Omnibus-360/releases/latest', { headers, next: { revalidate } });
    if (response.status === 404) return NextResponse.json({ available: false }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
    if (!response.ok) return NextResponse.json({ error: 'Could not check GitHub releases.' }, { status: response.status });
    const release = await response.json();
    const apk = (release.assets || []).find((asset: { name: string; browser_download_url: string }) => asset.name.toLowerCase().endsWith('.apk'));
    return NextResponse.json(apk ? { available: true, tag: release.tag_name, name: apk.name, url: apk.browser_download_url } : { available: false, tag: release.tag_name }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
  } catch {
    return NextResponse.json({ error: 'GitHub could not be reached.' }, { status: 502 });
  }
}
