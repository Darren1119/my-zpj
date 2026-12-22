import '../styles/indexes.css';
import IndexPage from '../../components/IndexPage';
import { pageMeta } from '../../lib/site.mjs';
export const metadata = pageMeta('/archive/', { title: 'Archive' });
export default function Page() {
  return <IndexPage name="archive" />;
}
