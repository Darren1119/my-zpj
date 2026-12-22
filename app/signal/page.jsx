import '../styles/indexes.css';
import IndexPage from '../../components/IndexPage';
import { pageMeta } from '../../lib/site.mjs';
export const metadata = pageMeta('/signal/', { title: 'Signal' });
export default function Page() {
  return <IndexPage name="signal" />;
}
