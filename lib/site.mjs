export const release = process.env.XSL_BUILD === 'candidate';
export const origin = release ? 'https://xsl-design.com' : 'http://127.0.0.1:48736';
export function pageMeta(route, extra = {}) {
  const canonical = new URL(route, origin).href;
  return {
    ...extra,
    robots: { index: release, follow: release },
    alternates: { canonical },
    openGraph: {
      type: 'website',
      url: canonical,
      title: extra.title || '谢松伦 · 产品设计师',
      images: [origin + '/assets/og-v2.png'],
    },
  };
}
