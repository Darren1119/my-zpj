import { pageMeta } from '../lib/site.mjs';
import { pageUrl } from '../lib/routes.mjs';
import { notFound } from 'next/navigation';
import Article from './Article';
import { readArticle, detailsFor } from '../lib/article.mjs';
import catalog from '../content/catalog.json';

export function detailMetadata(id, group) {
  if (!detailsFor(group).includes(id)) notFound();
  const item = catalog[id];
  return pageMeta(pageUrl(id), {
    title: item.title.zh,
    description: item.subtitles?.zh || item.tag.zh + ' · ' + item.title.zh,
  });
}

export default function DetailPage({ id, group }) {
  if (!detailsFor(group).includes(id)) notFound();
  return <Article id={id} copy={readArticle(id)} />;
}
