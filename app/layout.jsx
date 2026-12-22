import './styles/index.css';
import Shell from '../components/Shell';
import { compatScript } from '../lib/compat.mjs';
import { origin } from '../lib/site.mjs';
export const metadata = {
  title: { default: '谢松伦 · 产品设计师', template: '%s · 谢松伦' },
  description: '产品设计师。10 年 B 端复杂系统设计，长处在体验与应用。',
  authors: [{ name: '谢松伦 Xie Songlun' }],
  openGraph: { type: 'website', images: ['/assets/og-v2.png'] },
  twitter: { card: 'summary_large_image', images: ['/assets/og-v2.png'] },
  metadataBase: new URL(origin),
  icons: { icon: '/assets/favicon-v2.png' },
};
export default function Layout({ children }) {
  return (
    <html lang="zh-CN">
      <head>
        <script dangerouslySetInnerHTML={{ __html: compatScript }} />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
