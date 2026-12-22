import '../../../styles/reading.css';
import '../../../styles/island.css';
import Scene from '../../../../components/Scene';
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ mode: 'explore' }, { mode: 'tour' }];
}
import { pageMeta } from '../../../../lib/site.mjs';
export async function generateMetadata({params}) {
  const {mode} = await params;
  return pageMeta('/work/island/'+mode+'/', { title: '造物岛 · 3D 漫游' });
}
export default async function Page({ params }) {
  return <Scene tour={(await params).mode === 'tour'} />;
}
