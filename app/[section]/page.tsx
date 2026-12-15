import School from '../School';
export const dynamicParams = false;
export function generateStaticParams(){
  return ['programs','subjects','practice','account','admin','privacy','test'].map(section=>({section}));
}
export default function Page(){return <School/>;}
