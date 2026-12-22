import '../../styles/reading.css';
import '../../styles/island.css';
import Island from '../../../components/Island';
import { pageMeta } from '../../../lib/site.mjs';
export const metadata = pageMeta('/work/island/', { title: '造物岛', description: '一张可以逛的组织架构图。设计手记与互动漫游。' });
export default function Page() {
  return <Island />;
}
