import '../styles/reading.css';
import DetailPage, { detailMetadata } from '../../components/DetailPage';
export const metadata = detailMetadata('colophon', 'about');
export default function Page() {
  return <DetailPage group="about" id="colophon" />;
}
