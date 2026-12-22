import Human from '../../components/Human';
import '../styles/human.css';

import { pageMeta } from '../../lib/site.mjs';
export const metadata = pageMeta('/human/', { title: 'Human' });

export default function HumanPage() {
  return <Human />;
}
