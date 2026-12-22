import '../../styles/reading.css';
import DetailPage, { detailMetadata } from '../../../components/DetailPage';
import { detailsFor } from '../../../lib/article.mjs';

export const dynamicParams = false;
export function generateStaticParams() {
  return detailsFor('writing').map((slug) => ({ slug }));
}
export async function generateMetadata({ params }) {
  return detailMetadata((await params).slug, 'writing');
}
export default async function Page({ params }) {
  return <DetailPage group="writing" id={(await params).slug} />;
}
