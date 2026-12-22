'use client';
import { useLocale } from '../components/Shell';
export default function Missing() {
  const { en } = useLocale();
  return (
    <div className="page active missing">
      <div className="empty-folder" aria-hidden="true" />
      <h1>{en ? 'Page not found' : '这页不存在'}</h1>
      <p>
        {en
          ? 'The link may be out of date. Everything lives in the folders at home.'
          : '可能是链接旧了，或者拼写差了一个字母。东西都还在首页的文件夹里。'}
      </p>
      <a href="/">{en ? 'Back home →' : '回首页 →'}</a>
    </div>
  );
}
