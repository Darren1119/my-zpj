import '../../styles/reading.css';
import DetailPage, { detailMetadata } from '../../../components/DetailPage';
import { detailsFor } from '../../../lib/article.mjs';

export const dynamicParams = false;
export function generateStaticParams() {
  return detailsFor('work').map((slug) => ({ slug }));
}
export async function generateMetadata({ params }) {
  return detailMetadata((await params).slug, 'work');
}
export default async function Page({ params }) {
  return <DetailPage group="work" id={(await params).slug} />;
}
