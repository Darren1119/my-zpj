import './styles/home.css';
import './styles/collections.css';
import Home from '../components/Home';
import { pageMeta } from '../lib/site.mjs';
export const metadata = pageMeta('/');
export default function Page() {
  return <Home />;
}
